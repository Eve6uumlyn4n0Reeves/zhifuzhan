import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, Post, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { RateLimit, RateLimitGuard, RateLimitPresets } from '@payment-platform/auth';
import { IdempotencyScope } from '@payment-platform/database';
import { FastifyRequest } from 'fastify';
import { IdempotencyKey, Idempotent } from '../common/decorators/idempotent.decorator';
import { IdempotencyInterceptor } from '../common/interceptors/idempotency.interceptor';
import {
  CreatePaymentDto,
  LtzfNotifyDto,
  PaymentParamDto,
  PaymentQueryDto,
  RefundPaymentDto
} from './dto/payment.dto';
import { PaymentIpWhitelistGuard } from './guards/payment-ip-whitelist.guard';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) { }

  // 获取支付列表
  @Get()
  async getPayments(@Query() query: PaymentQueryDto) {
    return this.paymentsService.findMany(query);
  }

  // 创建支付
  @Post('create')
  @UseGuards(RateLimitGuard)
  @UseInterceptors(IdempotencyInterceptor)
  @RateLimit(RateLimitPresets.PAYMENT)
  @Idempotent({ scope: IdempotencyScope.PAYMENT, expiresInMinutes: 30 })
  @HttpCode(HttpStatus.CREATED)
  async createPayment(
    @Body() createPaymentDto: CreatePaymentDto,
    @IdempotencyKey() idempotencyKey?: string
  ) {
    return this.paymentsService.create(createPaymentDto);
  }

  // 查询支付状态（占位）
  @Get(':id/status')
  async getPaymentStatus(@Param() params: PaymentParamDto) {
    return this.paymentsService.findById(params.id);
  }

  // 退款（占位）
  @Post(':id/refund')
  @HttpCode(HttpStatus.OK)
  async refundPayment(@Param() params: PaymentParamDto, @Body() refundDto: RefundPaymentDto) {
    return this.paymentsService.refund(params.id, refundDto);
  }

  // 蓝兔支付回调
  @Post('ltzf/notify')
  @UseGuards(PaymentIpWhitelistGuard)
  @HttpCode(HttpStatus.OK)
  async ltzfNotify(
    @Body() notifyDto: LtzfNotifyDto,
    @Req() req: FastifyRequest,
    @Headers('x-signature') signature?: string
  ) {
    const clientIP = this.getClientIP(req);
    const sign = signature || notifyDto.sign || '';

    // 原始报文用于验签（需在 main.ts 注册 raw-body）
    const rawBody = (req as any).rawBody as string | undefined;
    if (rawBody) {
      // 当网关要求原文签名时，可在 GatewayService 内扩展使用 rawBody 验签
      // 当前保留参数签名以兼容既有实现
    }

    return this.paymentsService.handleLtzfNotify(notifyDto, clientIP, sign, rawBody);
  }

  /**
   * 获取客户端真实IP
   */
  private getClientIP(req: FastifyRequest): string {
    const xff = req.headers['x-forwarded-for'] as string | undefined;
    return (
      xff?.split(',')[0]?.trim() ||
      (req.headers['x-real-ip'] as string | undefined) ||
      req.ip ||
      '127.0.0.1'
    );
  }
}

