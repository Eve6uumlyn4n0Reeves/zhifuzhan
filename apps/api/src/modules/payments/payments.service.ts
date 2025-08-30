import { Injectable, Inject, NotFoundException, BadRequestException } from '@nestjs/common';
import { eq, and, count, desc, gte, lte, like } from 'drizzle-orm';
import {
  Database,
  payments,
  refunds,
  paymentCallbacks,
  orders,
  users,
  Payment,
  NewPayment,
  Refund,
  NewRefund,
  PaymentCallback,
  NewPaymentCallback
} from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../database/database.module';
import {
  CreatePaymentDto,
  RefundPaymentDto,
  LtzfNotifyDto,
  PaymentQueryDto,
  PaymentStatus,
  PaymentMethod,
  PaymentGateway
} from './dto/payment.dto';
import { PaginatedResponse, ApiResponse, CurrencyUtil } from '@payment-platform/shared';
import { PaymentGatewayService } from './services/payment-gateway.service';
import { PaymentCallbackService } from './services/payment-callback.service';

@Injectable()
export class PaymentsService {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly paymentGateway: PaymentGatewayService,
    private readonly paymentCallback: PaymentCallbackService,
  ) { }

  async findMany(query: PaymentQueryDto): Promise<PaginatedResponse<Payment>> {
    const {
      page = 1,
      limit = 20,
      orderId,
      userId,
      status,
      paymentMethod,
      startDate,
      endDate,
      search
    } = query;
    const offset = (page - 1) * limit;

    // 构建查询条件
    const conditions = [];

    if (orderId) {
      conditions.push(eq(payments.orderId, orderId));
    }

    if (userId) {
      conditions.push(eq(payments.userId, userId));
    }

    if (status) {
      conditions.push(eq(payments.status, status));
    }

    if (paymentMethod) {
      conditions.push(eq(payments.paymentMethod, paymentMethod));
    }

    if (startDate) {
      conditions.push(gte(payments.createdAt, new Date(startDate)));
    }

    if (endDate) {
      conditions.push(lte(payments.createdAt, new Date(endDate)));
    }

    if (search) {
      conditions.push(like(payments.paymentNumber, `%${search}%`));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 查询数据
    const [paymentList, totalResult] = await Promise.all([
      this.db
        .select()
        .from(payments)
        .where(whereClause)
        .orderBy(desc(payments.createdAt))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(payments)
        .where(whereClause),
    ]);

    const total = totalResult[0]?.count || 0;
    const totalPages = Math.ceil(total / limit);

    return {
      success: true,
      data: paymentList,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
      meta: {
        requestId: '',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
      },
    };
  }

  async findById(id: string): Promise<Payment> {
    const payment = await this.db
      .select()
      .from(payments)
      .where(eq(payments.id, id))
      .limit(1);

    if (!payment[0]) {
      throw new NotFoundException('Payment not found');
    }

    return payment[0];
  }

  async create(createPaymentDto: CreatePaymentDto): Promise<ApiResponse<any>> {
    return await this.db.transaction(async (tx) => {
      // 1. 验证订单存在且未支付
      const [order] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, createPaymentDto.orderId))
        .for('update');

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      if (order.paymentStatus === 'paid') {
        throw new BadRequestException('Order already paid');
      }

      // 2. 检查是否已有待支付的支付记录
      const existingPayment = await tx
        .select()
        .from(payments)
        .where(
          and(
            eq(payments.orderId, createPaymentDto.orderId),
            eq(payments.status, PaymentStatus.PENDING)
          )
        )
        .limit(1);

      if (existingPayment[0]) {
        throw new BadRequestException('Payment already exists for this order');
      }

      // 3. 生成支付记录（使用新的 cents 字段）
      const paymentNumber = generatePaymentNumber();
      const paymentData: NewPayment = {
        paymentNumber,
        orderId: createPaymentDto.orderId,
        userId: order.userId,
        amountCents: order.totalAmountCents, // 使用新的 cents 字段
        currency: 'CNY',
        paymentMethod: createPaymentDto.paymentMethod,
        paymentGateway: PaymentGateway.LTZF,
        status: PaymentStatus.PENDING,
        gatewayTransactionId: null,
        gatewayOrderId: null,
        paymentUrl: null,
        qrCodeUrl: null,
        gatewayResponse: null,
        feeAmountCents: 0, // 初始手续费为0
        metadata: {},
      } as any;

      const [payment] = await tx.insert(payments).values(paymentData).returning();

      if (!payment) {
        throw new BadRequestException('Failed to create payment');
      }

      // 4. 调用支付网关
      try {
        const gatewayResponse = await this.paymentGateway.createPayment({
          orderNo: order.orderNumber,
          amount: order.totalAmountCents, // 直接使用分值，无需转换
          description: `Order ${order.orderNumber}`,
          method: createPaymentDto.paymentMethod === PaymentMethod.LTZF_ALIPAY ? 'alipay' : 'wechat',
          clientIp: (createPaymentDto as any).clientIp,
        });

        // 5. 更新支付记录（对齐字段）
        await tx
          .update(payments)
          .set({
            gatewayTransactionId: gatewayResponse.paymentId,
            paymentUrl: gatewayResponse.paymentUrl || null,
            qrCodeUrl: gatewayResponse.qrCode || null,
            gatewayResponse: gatewayResponse.gatewayResponse,
            expiresAt: gatewayResponse.expiresAt,
            updatedAt: new Date(),
          })
          .where(eq(payments.id, payment.id));

        return {
          success: true,
          data: {
            paymentId: payment.id,
            gatewayPaymentId: gatewayResponse.paymentId,
            paymentUrl: gatewayResponse.paymentUrl,
            qrCode: gatewayResponse.qrCode,
            expiresAt: gatewayResponse.expiresAt,
            amountCents: order.totalAmountCents,
            amount: CurrencyUtil.centsToYuan(order.totalAmountCents), // 为前端提供元格式
            amountFormatted: CurrencyUtil.formatAmount(order.totalAmountCents), // 格式化显示
            currency: 'CNY',
          },
          meta: {
            requestId: payment.id,
            timestamp: new Date().toISOString(),
            version: '1.0.0'
          }
        };
      } catch (error) {
        // 支付网关调用失败，更新支付状态
        await tx
          .update(payments)
          .set({
            status: PaymentStatus.FAILED,
            failureReason: (error as any)?.message || 'Gateway error',
            updatedAt: new Date(),
          })
          .where(eq(payments.id, payment.id));

        throw new BadRequestException(`Payment gateway error: ${(error as any)?.message || 'unknown'}`);
      }
    });
  }

  async refund(id: string, refundDto: RefundPaymentDto): Promise<ApiResponse<any>> {
    // TODO: 实现具体的退款逻辑
    // 1. 验证支付记录存在且可退款
    // 2. 创建退款记录
    // 3. 调用支付网关退款接口
    // 4. 更新支付状态

    return {
      success: true,
      data: {
        placeholder: true,
        note: '退款功能占位：具体退款网关集成尚未完成',
        paymentId: id,
        input: refundDto,
      },
      meta: {
        requestId: 'placeholder',
        timestamp: new Date().toISOString(),
        version: '1.0.0'
      }
    };
  }

  async handleLtzfNotify(
    notifyDto: LtzfNotifyDto,
    clientIP: string,
    signature: string,
    rawBody?: string,
  ): Promise<ApiResponse<any>> {
    try {
      const result = await this.paymentCallback.handlePaymentCallback(
        clientIP,
        notifyDto as any,
        signature,
        rawBody,
      );

    if (result.success) {
      return {
        success: true,
        data: {
          result: 'SUCCESS',
          message: result.message,
        },
        meta: {
          requestId: `callback_${Date.now()}`,
          timestamp: new Date().toISOString(),
          version: '1.0.0'
        }
      };
    } else {
      return {
        success: false,
        data: {
          result: 'FAIL',
          message: result.message,
          shouldRetry: result.shouldRetry,
        },
        meta: {
          requestId: `callback_${Date.now()}`,
          timestamp: new Date().toISOString(),
          version: '1.0.0'
        }
      };
    }
  } catch (error) {
    return {
      success: false,
      data: {
        result: 'FAIL',
        message: 'Internal server error',
        shouldRetry: true,
      },
      meta: {
        requestId: `callback_${Date.now()}`,
        timestamp: new Date().toISOString(),
        version: '1.0.0'
      }
    };
  }

}


}
