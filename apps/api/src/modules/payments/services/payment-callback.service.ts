import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Database, orders, payments } from '@payment-platform/database';
import { eq } from 'drizzle-orm';
import { IdempotencyService } from '../../common/services/idempotency.service';
import { DATABASE_CONNECTION } from '../../database/database.module';
import { PaymentGatewayService } from './payment-gateway.service';

export interface PaymentNotifyData {
  orderNo: string;
  paymentId: string;
  amount: number;
  status: string;
  paidAt?: Date;
  gatewayData: Record<string, any>;
}

export interface PaymentCallbackResult {
  success: boolean;
  message: string;
  shouldRetry?: boolean;
}

@Injectable()
export class PaymentCallbackService {
  private readonly logger = new Logger(PaymentCallbackService.name);

  // 允许的回调IP白名单
  private readonly allowedIPs = new Set([
    '127.0.0.1',
    '::1',
    // 蓝兔支付IP（示例）
    '47.243.50.86',
    '47.243.50.87',
    // 支付宝IP（示例）
    '110.75.143.101',
    '110.75.143.102',
  ]);

  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly configService: ConfigService,
    private readonly paymentGateway: PaymentGatewayService,
    private readonly idempotencyService: IdempotencyService,
    private readonly eventEmitter: EventEmitter2
  ) {
    // 从配置中加载IP白名单
    const configIPs = this.configService.get<string>('PAYMENT_CALLBACK_IPS');
    if (configIPs) {
      configIPs.split(',').forEach(ip => this.allowedIPs.add(ip.trim()));
    }
  }

  /**
   * 处理支付回调
   */
  async handlePaymentCallback(
    clientIP: string,
    params: Record<string, any>,
    signature: string,
    rawBody?: string,
  ): Promise<PaymentCallbackResult> {
    try {
      // 1. 验证IP白名单
      if (!this.isIPAllowed(clientIP)) {
        this.logger.warn(`Payment callback from unauthorized IP: ${clientIP}`);
        return {
          success: false,
          message: 'Unauthorized IP address',
          shouldRetry: false,
        };
      }

      // 2. 验证签名
      const isSignatureValid = await this.paymentGateway.verifyNotifySignature(params, signature, rawBody);
      if (!isSignatureValid) {
        this.logger.warn('Payment callback signature verification failed', { params, signature });
        return {
          success: false,
          message: 'Invalid signature',
          shouldRetry: false,
        };
      }

      // 3. 解析回调数据
      const notifyData = this.parseNotifyData(params);

      // 4. 幂等性检查
      const idempotencyKey = `payment_callback_${notifyData.paymentId}_${notifyData.status}`;
      const { exists, record } = await this.idempotencyService.checkIdempotency(
        idempotencyKey,
        notifyData
      );

      if (exists && record) {
        if (record.status === 'completed') {
          this.logger.log(`Payment callback already processed: ${notifyData.paymentId}`);
          return {
            success: true,
            message: 'Already processed',
          };
        } else if (record.status === 'processing') {
          return {
            success: false,
            message: 'Processing in progress',
            shouldRetry: true,
          };
        }
      }

      // 5. 创建幂等性记录
      const recordKey = await this.idempotencyService.createIdempotencyRecord(
        idempotencyKey,
        notifyData
      );

      try {
        // 6. 处理支付回调
        const result = await this.processPaymentCallback(notifyData);

        // 7. 完成幂等性记录
        await this.idempotencyService.completeIdempotencyRecord(recordKey, result);

        return result;
      } catch (error) {
        // 8. 标记幂等性记录为失败
        await this.idempotencyService.failIdempotencyRecord(recordKey, error);
        throw error;
      }
    } catch (error) {
      this.logger.error('Payment callback processing failed:', error);
      return {
        success: false,
        message: 'Internal processing error',
        shouldRetry: true,
      };
    }
  }

  /**
   * 处理支付回调业务逻辑
   */
  private async processPaymentCallback(notifyData: PaymentNotifyData): Promise<PaymentCallbackResult> {
    return await this.db.transaction(async (tx) => {
      // 1. 查找支付记录
      const [payment] = await tx
        .select()
        .from(payments)
        .where(eq(payments.gatewayTransactionId, notifyData.paymentId))
        .for('update'); // 行级锁

      if (!payment) {
        this.logger.warn(`Payment not found: ${notifyData.paymentId}`);
        return {
          success: false,
          message: 'Payment not found',
          shouldRetry: false,
        };
      }

      // 2. 检查支付状态是否需要更新
      if (payment.status === 'completed' && notifyData.status === 'paid') {
        return {
          success: true,
          message: 'Payment already completed',
        };
      }

      // 3. 验证金额
      // 金额一致性校验：DB 和 notify 都是分
      if (payment.amountCents !== notifyData.amount) {
        this.logger.error(
          `Payment amount mismatch: expected ${payment.amountCents}, got ${notifyData.amount}`,
          { paymentId: notifyData.paymentId }
        );
        return {
          success: false,
          message: 'Amount mismatch',
          shouldRetry: false,
        };
      }

      // 4. 更新支付状态
      const newStatus = this.mapNotifyStatusToPaymentStatus(notifyData.status);
      await tx
        .update(payments)
        .set({
          status: newStatus,
          paidAt: notifyData.paidAt || (newStatus === 'completed' ? new Date() : null),
          gatewayResponse: notifyData.gatewayData,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, payment.id));

      // 5. 如果支付成功，更新订单状态
      if (newStatus === 'completed') {
        await tx
          .update(orders)
          .set({
            paymentStatus: 'paid',
            updatedAt: new Date(),
          })
          .where(eq(orders.id, payment.orderId));

        // 6. 发布支付成功事件
        await this.eventEmitter.emitAsync('payment.completed', {
          paymentId: payment.id,
          orderId: payment.orderId,
          amount: payment.amountCents,
          paidAt: notifyData.paidAt || new Date(),
          gatewayData: notifyData.gatewayData,
        });

        this.logger.log(`Payment completed successfully: ${payment.id}`);
      } else if (newStatus === 'failed') {
        // 7. 发布支付失败事件
        await this.eventEmitter.emitAsync('payment.failed', {
          paymentId: payment.id,
          orderId: payment.orderId,
          reason: notifyData.gatewayData.fail_reason || 'Payment failed',
        });

        this.logger.warn(`Payment failed: ${payment.id}`);
      }

      return {
        success: true,
        message: 'Payment callback processed successfully',
      };
    });
  }

  /**
   * 解析回调数据
   */
  private parseNotifyData(params: Record<string, any>): PaymentNotifyData {
    // 蓝兔支付回调数据格式
    if (params.trade_no && params.out_trade_no) {
      return {
        orderNo: params.out_trade_no,
        paymentId: params.trade_no,
        amount: Math.round(parseFloat(params.total_fee) * 100), // 转换为分
        status: params.trade_status || params.status,
        paidAt: params.pay_time ? new Date(params.pay_time * 1000) : undefined,
        gatewayData: params,
      };
    }

    // 支付宝回调数据格式
    if (params.trade_no && params.out_trade_no) {
      return {
        orderNo: params.out_trade_no,
        paymentId: params.trade_no,
        amount: Math.round(parseFloat(params.total_amount) * 100),
        status: params.trade_status,
        paidAt: params.gmt_payment ? new Date(params.gmt_payment) : undefined,
        gatewayData: params,
      };
    }

    throw new BadRequestException('Invalid callback data format');
  }

  /**
   * 映射回调状态到支付状态
   */
  private mapNotifyStatusToPaymentStatus(status: string): string {
    switch (status) {
      case '1':
      case 'TRADE_SUCCESS':
      case 'TRADE_FINISHED':
        return 'completed';
      case '0':
      case 'WAIT_BUYER_PAY':
        return 'pending';
      case '-1':
      case 'TRADE_CLOSED':
        return 'cancelled';
      case 'TRADE_FAILED':
        return 'failed';
      default:
        return 'failed';
    }
  }

  /**
   * 检查IP是否在白名单中
   */
  private isIPAllowed(clientIP: string): boolean {
    // 开发环境跳过IP检查
    if (this.configService.get<string>('NODE_ENV') === 'development') {
      return true;
    }

    // 处理IPv6映射的IPv4地址
    const normalizedIP = clientIP.replace(/^::ffff:/, '');

    return this.allowedIPs.has(normalizedIP) || this.allowedIPs.has(clientIP);
  }

  /**
   * 获取回调统计信息
   */
  async getCallbackStats(): Promise<{
    totalCallbacks: number;
    successfulCallbacks: number;
    failedCallbacks: number;
    duplicateCallbacks: number;
  }> {
    const stats = this.idempotencyService.getStats && this.idempotencyService.getStats();

    return {
      totalCallbacks: stats.totalRecords,
      successfulCallbacks: stats.completedRecords,
      failedCallbacks: stats.failedRecords,
      duplicateCallbacks: stats.totalRecords - stats.processingRecords - stats.completedRecords - stats.failedRecords,
    };
  }

  /**
   * 添加IP到白名单
   */
  addAllowedIP(ip: string): void {
    this.allowedIPs.add(ip);
    this.logger.log(`Added IP to whitelist: ${ip}`);
  }

  /**
   * 从白名单移除IP
   */
  removeAllowedIP(ip: string): void {
    this.allowedIPs.delete(ip);
    this.logger.log(`Removed IP from whitelist: ${ip}`);
  }

  /**
   * 获取当前IP白名单
   */
  getAllowedIPs(): string[] {
    return Array.from(this.allowedIPs);
  }
}
