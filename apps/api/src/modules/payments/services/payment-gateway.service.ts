import { HttpService } from '@nestjs/axios';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { firstValueFrom } from 'rxjs';

export interface CreatePaymentRequest {
  orderNo: string;
  amount: number; // 金额，单位：分
  description: string;
  method: 'alipay' | 'wechat';
  notifyUrl?: string;
  returnUrl?: string;
  clientIp?: string;
}

export interface PaymentResponse {
  paymentId: string;
  paymentUrl?: string;
  qrCode?: string;
  expiresAt: Date;
  gatewayResponse?: any;
}

export interface PaymentQueryResponse {
  paymentId: string;
  status: 'pending' | 'paid' | 'failed' | 'cancelled';
  paidAt?: Date;
  amount: number;
  gatewayResponse?: any;
}

export interface RefundRequest {
  paymentId: string;
  refundNo: string;
  amount: number; // 退款金额，单位：分
  reason?: string;
}

export interface RefundResponse {
  refundId: string;
  status: 'pending' | 'success' | 'failed';
  refundedAt?: Date;
  gatewayResponse?: any;
}

@Injectable()
export class PaymentGatewayService {
  private readonly logger = new Logger(PaymentGatewayService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService
  ) { }

  /**
   * 创建支付订单
   */
  async createPayment(request: CreatePaymentRequest): Promise<PaymentResponse> {
    const gateway = this.configService.get<string>('PAYMENT_GATEWAY', 'ltzf');

    switch (gateway) {
      case 'ltzf':
        return this.createLtzfPayment(request);
      case 'alipay':
        return this.createAlipayPayment(request);
      default:
        throw new BadRequestException(`Unsupported payment gateway: ${gateway}`);
    }
  }

  /**
   * 查询支付状态
   */
  async queryPayment(paymentId: string): Promise<PaymentQueryResponse> {
    const gateway = this.configService.get<string>('PAYMENT_GATEWAY', 'ltzf');

    switch (gateway) {
      case 'ltzf':
        return this.queryLtzfPayment(paymentId);
      case 'alipay':
        return this.queryAlipayPayment(paymentId);
      default:
        throw new BadRequestException(`Unsupported payment gateway: ${gateway}`);
    }
  }

  /**
   * 申请退款
   */
  async refundPayment(request: RefundRequest): Promise<RefundResponse> {
    const gateway = this.configService.get<string>('PAYMENT_GATEWAY', 'ltzf');

    switch (gateway) {
      case 'ltzf':
        return this.refundLtzfPayment(request);
      case 'alipay':
        return this.refundAlipayPayment(request);
      default:
        throw new BadRequestException(`Unsupported payment gateway: ${gateway}`);
    }
  }

  /**
   * 验证回调签名
   */
  async verifyNotifySignature(params: Record<string, any>, signature: string, rawBody?: string): Promise<boolean> {
    const gateway = this.configService.get<string>('PAYMENT_GATEWAY', 'ltzf');

    switch (gateway) {
      case 'ltzf':
        // 若提供 rawBody，某些网关可能要求对原文进行 HMAC/MD5；此处保留参数签名以兼容
        return this.verifyLtzfSignature(params, signature);
      case 'alipay':
        return this.verifyAlipaySignature(params, signature);
      default:
        return false;
    }
  }

  /**
   * 蓝兔支付 - 创建支付
   */
  private async createLtzfPayment(request: CreatePaymentRequest): Promise<PaymentResponse> {
    const mchId = this.configService.get<string>('LTZF_MCH_ID');
    const key = this.configService.get<string>('LTZF_KEY');
    const gateway = this.configService.get<string>('LTZF_GATEWAY');

    if (!mchId || !key || !gateway) {
      throw new BadRequestException('LTZF configuration is incomplete');
    }

    const params = {
      mch_id: mchId,
      out_trade_no: request.orderNo,
      total_fee: (request.amount / 100).toFixed(2), // 转换为元
      body: request.description,
      notify_url: request.notifyUrl || this.configService.get<string>('LTZF_NOTIFY_URL'),
      return_url: request.returnUrl || this.configService.get<string>('LTZF_RETURN_URL'),
      type: request.method === 'alipay' ? 'alipay' : 'wxpay',
      timestamp: Math.floor(Date.now() / 1000).toString(),
    };

    const sign = this.generateLtzfSign(params, key);
    const requestData = { ...params, sign };

    try {
      const endpoint = request.method === 'alipay'
        ? `${gateway}/api/alipay/native`
        : `${gateway}/api/wxpay/native`;

      const response = await firstValueFrom(
        this.httpService.post(endpoint, requestData, {
          timeout: 30000,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PaymentPlatform/1.0',
          },
        })
      );

      if (response.data.code !== 1) {
        throw new BadRequestException(`LTZF payment creation failed: ${response.data.msg}`);
      }

      return {
        paymentId: response.data.trade_no,
        paymentUrl: response.data.payurl,
        qrCode: response.data.qrcode,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000), // 30分钟过期
        gatewayResponse: response.data,
      };
    } catch (error) {
      this.logger.error('LTZF payment creation failed:', error);
      throw new BadRequestException('Payment creation failed');
    }
  }

  /**
   * 蓝兔支付 - 查询支付
   */
  private async queryLtzfPayment(paymentId: string): Promise<PaymentQueryResponse> {
    const mchId = this.configService.get<string>('LTZF_MCH_ID');
    const key = this.configService.get<string>('LTZF_KEY');
    const gateway = this.configService.get<string>('LTZF_GATEWAY');

    const params = {
      mch_id: mchId,
      trade_no: paymentId,
      timestamp: Math.floor(Date.now() / 1000).toString(),
    };

    const sign = this.generateLtzfSign(params, key);
    const requestData = { ...params, sign };

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${gateway}/api/query`, requestData, {
          timeout: 10000,
        })
      );

      const status = this.mapLtzfStatus(response.data.status);

      return {
        paymentId,
        status,
        paidAt: response.data.pay_time ? new Date(response.data.pay_time * 1000) : undefined,
        amount: Math.round(parseFloat(response.data.total_fee) * 100),
        gatewayResponse: response.data,
      };
    } catch (error) {
      this.logger.error('LTZF payment query failed:', error);
      throw new BadRequestException('Payment query failed');
    }
  }

  /**
   * 蓝兔支付 - 退款
   */
  private async refundLtzfPayment(request: RefundRequest): Promise<RefundResponse> {
    const mchId = this.configService.get<string>('LTZF_MCH_ID');
    const key = this.configService.get<string>('LTZF_KEY');
    const gateway = this.configService.get<string>('LTZF_GATEWAY');

    const params = {
      mch_id: mchId,
      trade_no: request.paymentId,
      out_refund_no: request.refundNo,
      refund_fee: (request.amount / 100).toFixed(2),
      refund_desc: request.reason || 'Refund',
      timestamp: Math.floor(Date.now() / 1000).toString(),
    };

    const sign = this.generateLtzfSign(params, key);
    const requestData = { ...params, sign };

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${gateway}/api/refund`, requestData, {
          timeout: 30000,
        })
      );

      if (response.data.code !== 1) {
        throw new BadRequestException(`LTZF refund failed: ${response.data.msg}`);
      }

      return {
        refundId: response.data.refund_no,
        status: 'success',
        refundedAt: new Date(),
        gatewayResponse: response.data,
      };
    } catch (error) {
      this.logger.error('LTZF refund failed:', error);
      throw new BadRequestException('Refund failed');
    }
  }

  /**
   * 蓝兔支付 - 验证签名
   */
  private verifyLtzfSignature(params: Record<string, any>, signature: string, rawBody?: string): boolean {
    const key = this.configService.get<string>('LTZF_KEY');
    // 优先尝试基于参数的签名
    let expectedSign = this.generateLtzfSign(params, key);
    if (rawBody && signature !== expectedSign) {
      // 如果网关要求对原文签名（例如某些 HMAC 方案），可在此扩展；当前仅作为兜底比较
      // expectedSign = crypto.createHmac('md5', key).update(rawBody).digest('hex').toUpperCase(); // 示例
    }
    return expectedSign === signature;
  }

  /**
   * 生成蓝兔支付签名
   */
  private generateLtzfSign(params: Record<string, any>, key: string): string {
    // 移除sign参数
    const { sign, ...signParams } = params;

    // 按键名排序
    const sortedKeys = Object.keys(signParams).sort();

    // 构建签名字符串
    const signString = sortedKeys
      .map(k => `${k}=${signParams[k]}`)
      .join('&') + `&key=${key}`;

    // MD5签名并转大写
    return crypto.createHash('md5').update(signString).digest('hex').toUpperCase();
  }

  /**
   * 映射蓝兔支付状态
   */
  private mapLtzfStatus(status: string): 'pending' | 'paid' | 'failed' | 'cancelled' {
    switch (status) {
      case '1':
      case 'TRADE_SUCCESS':
        return 'paid';
      case '0':
      case 'WAIT_BUYER_PAY':
        return 'pending';
      case '-1':
      case 'TRADE_CLOSED':
        return 'cancelled';
      default:
        return 'failed';
    }
  }

  /**
   * 支付宝支付实现（占位）
   */
  private async createAlipayPayment(request: CreatePaymentRequest): Promise<PaymentResponse> {
    // TODO: 实现支付宝支付
    throw new BadRequestException('Alipay integration not implemented yet');
  }

  private async queryAlipayPayment(paymentId: string): Promise<PaymentQueryResponse> {
    // TODO: 实现支付宝查询
    throw new BadRequestException('Alipay query not implemented yet');
  }

  private async refundAlipayPayment(request: RefundRequest): Promise<RefundResponse> {
    // TODO: 实现支付宝退款
    throw new BadRequestException('Alipay refund not implemented yet');
  }

  private verifyAlipaySignature(params: Record<string, any>, signature: string): boolean {
    // TODO: 实现支付宝签名验证
    return false;
  }
}
