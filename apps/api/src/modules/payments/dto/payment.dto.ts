import { IsString, IsNumber, IsOptional, IsEnum, IsUUID, IsDateString, IsBoolean, Min, Max } from 'class-validator';
import { Transform } from 'class-transformer';

// 支付状态枚举
export enum PaymentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
}

// 支付方式枚举
export enum PaymentMethod {
  LTZF_ALIPAY = 'ltzf_alipay',
  LTZF_WECHAT = 'ltzf_wechat',
  BANK_TRANSFER = 'bank_transfer',
}

// 支付网关枚举
export enum PaymentGateway {
  LTZF = 'ltzf',
  ALIPAY_DIRECT = 'alipay_direct',
  WECHAT_DIRECT = 'wechat_direct',
}

// 创建支付DTO
export class CreatePaymentDto {
  @IsUUID()
  orderId: string;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @IsOptional()
  @IsString()
  returnUrl?: string;

  @IsOptional()
  @IsString()
  notifyUrl?: string;

  @IsOptional()
  @IsString()
  customerNotes?: string;
}

// 查询支付状态DTO
export class PaymentStatusDto {
  @IsUUID()
  paymentId: string;
}

// 退款DTO
export class RefundPaymentDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  reason: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

// 支付回调DTO（蓝兔支付）
export class LtzfNotifyDto {
  @IsString()
  mch_id: string;

  @IsString()
  out_trade_no: string;

  @IsString()
  trade_no: string;

  @IsString()
  total_fee: string;

  @IsString()
  status: string;

  @IsString()
  sign: string;

  @IsOptional()
  @IsString()
  trade_status?: string;

  @IsOptional()
  @IsString()
  notify_time?: string;

  @IsOptional()
  @IsString()
  trade_time?: string;
}

// 支付查询参数DTO
export class PaymentQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsUUID()
  orderId?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsString()
  search?: string;
}

// 支付参数DTO
export class PaymentParamDto {
  @IsUUID()
  id: string;
}
