import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QueueJobResult, JobProcessor } from '../services/queue.service';

export interface PaymentJobData {
  type: 'process_payment' | 'verify_payment' | 'process_refund' | 'sync_payment_status';
  paymentId: string;
  orderId?: string;
  amount?: number;
  gateway?: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class PaymentProcessor implements JobProcessor<PaymentJobData> {
  private readonly logger = new Logger(PaymentProcessor.name);

  async process(job: Job<PaymentJobData>): Promise<QueueJobResult> {
    const { data } = job;
    
    try {
      this.logger.log(`Processing payment job: ${data.type} for payment ${data.paymentId}`);

      switch (data.type) {
        case 'process_payment':
          return await this.processPayment(data);
        case 'verify_payment':
          return await this.verifyPayment(data);
        case 'process_refund':
          return await this.processRefund(data);
        case 'sync_payment_status':
          return await this.syncPaymentStatus(data);
        default:
          throw new Error(`Unknown payment job type: ${data.type}`);
      }
    } catch (error) {
      this.logger.error(`Payment job failed: ${error.message}`, error.stack);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * 处理支付
   */
  private async processPayment(data: PaymentJobData): Promise<QueueJobResult> {
    this.logger.log(`Processing payment: ${data.paymentId}`);

    // 模拟支付处理逻辑
    // 1. 验证支付参数
    if (!data.paymentId || !data.orderId || !data.amount) {
      throw new Error('Missing required payment parameters');
    }

    // 2. 调用支付网关
    const gatewayResult = await this.callPaymentGateway(data);
    
    // 3. 更新支付状态
    await this.updatePaymentStatus(data.paymentId, gatewayResult.status);
    
    // 4. 如果支付成功，触发后续流程
    if (gatewayResult.success) {
      await this.triggerPaymentSuccessFlow(data);
    }

    return {
      success: gatewayResult.success,
      result: {
        paymentId: data.paymentId,
        status: gatewayResult.status,
        gatewayResponse: gatewayResult.response,
        processedAt: new Date(),
      },
    };
  }

  /**
   * 验证支付状态
   */
  private async verifyPayment(data: PaymentJobData): Promise<QueueJobResult> {
    this.logger.log(`Verifying payment: ${data.paymentId}`);

    // 1. 从数据库获取支付信息
    const paymentInfo = await this.getPaymentInfo(data.paymentId);
    
    // 2. 向支付网关查询状态
    const gatewayStatus = await this.queryPaymentGateway(data.paymentId, data.gateway);
    
    // 3. 比较状态是否一致
    const isConsistent = paymentInfo.status === gatewayStatus.status;
    
    if (!isConsistent) {
      this.logger.warn(`Payment status inconsistency detected: ${data.paymentId}`);
      // 更新本地状态
      await this.updatePaymentStatus(data.paymentId, gatewayStatus.status);
    }

    return {
      success: true,
      result: {
        paymentId: data.paymentId,
        localStatus: paymentInfo.status,
        gatewayStatus: gatewayStatus.status,
        isConsistent,
        verifiedAt: new Date(),
      },
    };
  }

  /**
   * 处理退款
   */
  private async processRefund(data: PaymentJobData): Promise<QueueJobResult> {
    this.logger.log(`Processing refund for payment: ${data.paymentId}`);

    // 1. 验证退款条件
    const canRefund = await this.validateRefundConditions(data.paymentId);
    if (!canRefund) {
      throw new Error('Refund conditions not met');
    }

    // 2. 调用支付网关退款接口
    const refundResult = await this.callRefundGateway(data);
    
    // 3. 更新退款状态
    await this.updateRefundStatus(data.paymentId, refundResult);
    
    // 4. 如果退款成功，触发后续流程
    if (refundResult.success) {
      await this.triggerRefundSuccessFlow(data);
    }

    return {
      success: refundResult.success,
      result: {
        paymentId: data.paymentId,
        refundId: refundResult.refundId,
        status: refundResult.status,
        processedAt: new Date(),
      },
    };
  }

  /**
   * 同步支付状态
   */
  private async syncPaymentStatus(data: PaymentJobData): Promise<QueueJobResult> {
    this.logger.log(`Syncing payment status: ${data.paymentId}`);

    try {
      // 1. 查询支付网关状态
      const gatewayStatus = await this.queryPaymentGateway(data.paymentId, data.gateway);
      
      // 2. 更新本地状态
      await this.updatePaymentStatus(data.paymentId, gatewayStatus.status);
      
      // 3. 如果状态发生变化，触发相应事件
      if (gatewayStatus.statusChanged) {
        await this.triggerStatusChangeEvent(data.paymentId, gatewayStatus);
      }

      return {
        success: true,
        result: {
          paymentId: data.paymentId,
          newStatus: gatewayStatus.status,
          syncedAt: new Date(),
        },
      };
    } catch (error) {
      // 同步失败不应该导致任务失败，记录错误即可
      this.logger.error(`Payment status sync failed: ${error.message}`);
      return {
        success: true, // 标记为成功，避免重试
        result: {
          paymentId: data.paymentId,
          error: error.message,
          syncedAt: new Date(),
        },
      };
    }
  }

  /**
   * 调用支付网关
   */
  private async callPaymentGateway(data: PaymentJobData): Promise<{
    success: boolean;
    status: string;
    response: any;
  }> {
    // 模拟支付网关调用
    await this.simulateNetworkDelay();
    
    // 模拟90%成功率
    const success = Math.random() > 0.1;
    
    return {
      success,
      status: success ? 'paid' : 'failed',
      response: {
        gatewayTransactionId: `gw_${Date.now()}`,
        timestamp: new Date(),
        message: success ? 'Payment successful' : 'Payment failed',
      },
    };
  }

  /**
   * 查询支付网关状态
   */
  private async queryPaymentGateway(paymentId: string, gateway?: string): Promise<{
    status: string;
    statusChanged: boolean;
  }> {
    // 模拟网关查询
    await this.simulateNetworkDelay();
    
    const statuses = ['pending', 'paid', 'failed', 'cancelled'];
    const status = statuses[Math.floor(Math.random() * statuses.length)];
    
    return {
      status,
      statusChanged: Math.random() > 0.7, // 30%概率状态发生变化
    };
  }

  /**
   * 调用退款网关
   */
  private async callRefundGateway(data: PaymentJobData): Promise<{
    success: boolean;
    refundId: string;
    status: string;
  }> {
    // 模拟退款网关调用
    await this.simulateNetworkDelay();
    
    const success = Math.random() > 0.05; // 95%成功率
    
    return {
      success,
      refundId: `refund_${Date.now()}`,
      status: success ? 'refunded' : 'refund_failed',
    };
  }

  /**
   * 获取支付信息
   */
  private async getPaymentInfo(paymentId: string): Promise<{
    status: string;
    amount: number;
    orderId: string;
  }> {
    // 模拟数据库查询
    await this.simulateNetworkDelay(100);
    
    return {
      status: 'pending',
      amount: 10000, // 100元
      orderId: `order_${Date.now()}`,
    };
  }

  /**
   * 更新支付状态
   */
  private async updatePaymentStatus(paymentId: string, status: string): Promise<void> {
    // 模拟数据库更新
    await this.simulateNetworkDelay(100);
    this.logger.log(`Updated payment ${paymentId} status to ${status}`);
  }

  /**
   * 更新退款状态
   */
  private async updateRefundStatus(paymentId: string, refundResult: any): Promise<void> {
    // 模拟数据库更新
    await this.simulateNetworkDelay(100);
    this.logger.log(`Updated refund status for payment ${paymentId}`);
  }

  /**
   * 验证退款条件
   */
  private async validateRefundConditions(paymentId: string): Promise<boolean> {
    // 模拟退款条件验证
    await this.simulateNetworkDelay(100);
    return Math.random() > 0.1; // 90%概率可以退款
  }

  /**
   * 触发支付成功流程
   */
  private async triggerPaymentSuccessFlow(data: PaymentJobData): Promise<void> {
    this.logger.log(`Triggering payment success flow for ${data.paymentId}`);
    // 这里可以触发其他队列任务，如发送邮件、更新订单状态等
  }

  /**
   * 触发退款成功流程
   */
  private async triggerRefundSuccessFlow(data: PaymentJobData): Promise<void> {
    this.logger.log(`Triggering refund success flow for ${data.paymentId}`);
    // 这里可以触发其他队列任务，如发送退款通知、恢复库存等
  }

  /**
   * 触发状态变更事件
   */
  private async triggerStatusChangeEvent(paymentId: string, statusInfo: any): Promise<void> {
    this.logger.log(`Triggering status change event for payment ${paymentId}`);
    // 这里可以发布事件或触发其他队列任务
  }

  /**
   * 模拟网络延迟
   */
  private async simulateNetworkDelay(baseDelay: number = 500): Promise<void> {
    const delay = baseDelay + Math.random() * 1000;
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}
