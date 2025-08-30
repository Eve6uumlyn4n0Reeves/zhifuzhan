import { IsString, IsUUID, IsNumber, IsOptional, IsEnum, IsArray, ValidateNested, Min, IsObject, IsDateString } from 'class-validator';
import { Type, Transform } from 'class-transformer';

// 库存变动类型枚举
export enum InventoryTransactionType {
  IN = 'in',           // 入库
  OUT = 'out',         // 出库
  RESERVE = 'reserve', // 预占
  RELEASE = 'release', // 释放
  ADJUST = 'adjust',   // 调整
  TRANSFER = 'transfer', // 转移
}

// 库存状态枚举
export enum InventoryStatus {
  IN_STOCK = 'in_stock',
  LOW_STOCK = 'low_stock',
  OUT_OF_STOCK = 'out_of_stock',
}

// 预占状态枚举
export enum ReservationStatus {
  ACTIVE = 'active',
  RELEASED = 'released',
  EXPIRED = 'expired',
  CONSUMED = 'consumed',
}

// 预占用途枚举
export enum ReservationPurpose {
  ORDER = 'order',
  CART = 'cart',
  PROMOTION = 'promotion',
}

// 创建库存项DTO
export class CreateInventoryItemDto {
  @IsUUID()
  productId: string;

  @IsOptional()
  @IsUUID()
  variantId?: string | undefined;

  @IsNumber()
  @Min(0)
  totalQuantity: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  availableQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reservedQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lowStockThreshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  outOfStockThreshold?: number;

  @IsOptional()
  @IsNumber()
  averageCost?: number;

  @IsOptional()
  @IsNumber()
  lastCost?: number;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// 更新库存项DTO
export class UpdateInventoryItemDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  availableQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reservedQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lowStockThreshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  outOfStockThreshold?: number;

  @IsOptional()
  @IsNumber()
  averageCost?: number;

  @IsOptional()
  @IsNumber()
  lastCost?: number;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// 库存变动DTO
export class InventoryTransactionDto {
  @IsUUID()
  productId: string;

  @IsOptional()
  @IsUUID()
  variantId?: string | undefined;

  @IsEnum(InventoryTransactionType)
  type: InventoryTransactionType;

  @IsNumber()
  quantity: number;

  @IsOptional()
  @IsString()
  referenceType?: string; // order, purchase, adjustment, transfer

  @IsOptional()
  @IsUUID()
  referenceId?: string | undefined;

  @IsOptional()
  @IsNumber()
  unitCost?: number | undefined;

  @IsString()
  reason: string;

  @IsOptional()
  @IsString()
  notes?: string | undefined;

  @IsOptional()
  @IsString()
  batchNumber?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// 库存预占DTO
export class CreateReservationDto {
  @IsUUID()
  productId: string;

  @IsOptional()
  @IsUUID()
  variantId?: string | undefined;

  @IsNumber()
  @Min(1)
  quantity: number;

  @IsEnum(ReservationPurpose)
  reservedFor: ReservationPurpose;

  @IsUUID()
  referenceId: string; // 订单ID、购物车ID等

  @IsDateString()
  expiresAt: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// 释放预占DTO
export class ReleaseReservationDto {
  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

// 批量库存操作DTO
export class BatchInventoryOperationDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InventoryTransactionDto)
  transactions: InventoryTransactionDto[];

  @IsOptional()
  @IsString()
  batchReason?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// 库存查询DTO
export class InventoryQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  page?: number = 1;

  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  limit?: number = 20;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  variantId?: string | undefined;

  @IsOptional()
  @IsEnum(InventoryStatus)
  status?: InventoryStatus;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  minQuantity?: number;

  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  maxQuantity?: number;

  @IsOptional()
  @IsString()
  sort?: string;
}

// 库存变动查询DTO
export class InventoryTransactionQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  page?: number = 1;

  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  limit?: number = 20;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  variantId?: string | undefined;

  @IsOptional()
  @IsEnum(InventoryTransactionType)
  type?: InventoryTransactionType;

  @IsOptional()
  @IsString()
  referenceType?: string;

  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @IsString()
  batchNumber?: string;
}

// 预占查询DTO
export class ReservationQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  page?: number = 1;

  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  limit?: number = 20;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  variantId?: string | undefined;

  @IsOptional()
  @IsEnum(ReservationStatus)
  status?: ReservationStatus;

  @IsOptional()
  @IsEnum(ReservationPurpose)
  reservedFor?: ReservationPurpose;

  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;
}

// 参数DTO
export class InventoryParamDto {
  @IsUUID()
  id: string;
}

export class ReservationParamDto {
  @IsUUID()
  id: string;
}
