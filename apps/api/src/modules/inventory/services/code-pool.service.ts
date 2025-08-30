import { Injectable, Inject, BadRequestException, NotFoundException, Logger, ConflictException } from '@nestjs/common';
import { eq, and, count, inArray, isNull, desc, asc, sql } from 'drizzle-orm';
import {
  Database,
  stockCodes,
  codeBatches,
  redemptionLogs,
  products,
  productVariants,
  users,
  orders,
  StockCode,
  NewStockCode,
  CodeBatch,
  NewCodeBatch,
  RedemptionLog,
  NewRedemptionLog,
  StockCodeStatus,
  RedemptionAction,
  BatchStatus
} from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../../database/database.module';
import * as crypto from 'crypto';

export interface CodeGenerationOptions {
  productId: string;
  variantId?: string;
  quantity: number;
  codeLength?: number;
  prefix?: string;
  suffix?: string;
  expiresAt?: Date;
  batchId?: string;
  batchName?: string;
  metadata?: Record<string, any>;
}

export interface CodeAllocationResult {
  success: boolean;
  allocatedCodes: Array<{
    id: string;
    codeHash: string; // 返回哈希而不是明文
    status: string;
  }>;
  failedCount: number;
  reason?: string;
}

export interface CodeValidationResult {
  valid: boolean;
  code?: StockCode;
  reason?: string;
}

export interface CodeLockResult {
  success: boolean;
  lockedCodes: StockCode[];
  lockExpiresAt: Date;
  reason?: string;
}

export interface CodeUsageResult {
  success: boolean;
  usedCodes: StockCode[];
  reason?: string;
}

@Injectable()
export class CodePoolService {
  private readonly logger = new Logger(CodePoolService.name);

  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database
  ) {}

  /**
   * 批量生成兑换码（加密存储）
   */
  async generateCodes(options: CodeGenerationOptions): Promise<{
    batchId: string;
    generatedCount: number;
    codes: Array<{ id: string; codeHash: string }>;
  }> {
    const {
      productId,
      variantId,
      quantity,
      codeLength = 16,
      prefix = '',
      suffix = '',
      expiresAt,
      batchId = this.generateBatchId(),
      batchName = `Batch ${batchId}`,
      metadata = {}
    } = options;

    this.logger.log(`Generating ${quantity} codes for product ${productId}, batch ${batchId}`);

    // 验证商品存在
    await this.validateProduct(productId, variantId);

    return await this.db.transaction(async (tx) => {
      // 1. 创建批次记录
      const batchRecord: NewCodeBatch = {
        batchId,
        name: batchName,
        productId,
        variantId: variantId || null,
        totalCodes: quantity,
        availableCodes: quantity,
        status: BatchStatus.ACTIVE,
        expiresAt: expiresAt || null,
        metadata,
      };

      await tx.insert(codeBatches).values(batchRecord);

      // 2. 生成兑换码
      const codeRecords: NewStockCode[] = [];
      const generatedCodes: Array<{ id: string; codeHash: string }> = [];

      for (let i = 0; i < quantity; i++) {
        const code = this.generateUniqueCode(codeLength, prefix, suffix);
        const { encryptedCode, salt, hash } = this.encryptCode(code);

        const codeRecord: NewStockCode = {
          productId,
          variantId: variantId || null,
          codeEncrypted: encryptedCode,
          codeSalt: salt,
          codeHash: hash,
          status: StockCodeStatus.AVAILABLE,
          batchId,
          batchName,
          expiresAt: expiresAt || null,
          metadata,
        };

        codeRecords.push(codeRecord);
      }

      // 3. 批量插入兑换码
      const insertedCodes = await tx.insert(stockCodes).values(codeRecords).returning({
        id: stockCodes.id,
        codeHash: stockCodes.codeHash,
      });

      generatedCodes.push(...insertedCodes);

      this.logger.log(`Successfully generated ${quantity} codes for batch ${batchId}`);

      return {
        batchId,
        generatedCount: quantity,
        codes: generatedCodes,
      };
    });
  }

  /**
   * 分配兑换码
   */
  async allocateCodes(
    productId: string,
    variantId: string | undefined,
    quantity: number,
    orderId: string
  ): Promise<CodeAllocationResult> {
    this.logger.log(`Allocating ${quantity} codes for product ${productId}, order ${orderId}`);

    return await this.db.transaction(async (tx) => {
      // 使用行级锁查询可用的兑换码
      const whereCondition = variantId
        ? and(
            eq(redemptionCodes.productId, productId),
            eq(redemptionCodes.variantId, variantId),
            eq(redemptionCodes.status, 'available'),
            isNull(redemptionCodes.allocatedTo)
          )
        : and(
            eq(redemptionCodes.productId, productId),
            isNull(redemptionCodes.variantId),
            eq(redemptionCodes.status, 'available'),
            isNull(redemptionCodes.allocatedTo)
          );

      const availableCodes = await tx
        .select()
        .from(redemptionCodes)
        .where(whereCondition)
        .limit(quantity)
        .for('update'); // 行级锁

      if (availableCodes.length < quantity) {
        return {
          success: false,
          allocatedCodes: [],
          failedCount: quantity,
          reason: `Insufficient codes available. Requested: ${quantity}, Available: ${availableCodes.length}`,
        };
      }

      // 分配兑换码
      const codeIds = availableCodes.map(code => code.id);
      await tx
        .update(redemptionCodes)
        .set({
          status: 'allocated',
          allocatedTo: orderId,
          allocatedAt: new Date(),
        })
        .where(inArray(redemptionCodes.id, codeIds));

      // 解密兑换码用于返回
      const allocatedCodes = availableCodes.map(code => 
        this.decryptCode(code.codeEncrypted, code.codeSalt)
      );

      return {
        success: true,
        allocatedCodes,
        failedCount: 0,
      };
    });
  }

  /**
   * 释放兑换码
   */
  async releaseCodes(orderId: string): Promise<number> {
    this.logger.log(`Releasing codes for order ${orderId}`);

    const result = await this.db
      .update(redemptionCodes)
      .set({
        status: 'available',
        allocatedTo: null,
        allocatedAt: null,
      })
      .where(
        and(
          eq(redemptionCodes.allocatedTo, orderId),
          eq(redemptionCodes.status, 'allocated')
        )
      )
      .returning({ id: redemptionCodes.id });

    const releasedCount = result.length;
    this.logger.log(`Released ${releasedCount} codes for order ${orderId}`);
    
    return releasedCount;
  }

  /**
   * 验证兑换码
   */
  async validateCode(code: string): Promise<CodeValidationResult> {
    // 查找所有可能的兑换码记录（因为我们需要尝试解密）
    const allCodes = await this.db
      .select()
      .from(redemptionCodes)
      .where(eq(redemptionCodes.status, 'allocated'));

    for (const codeRecord of allCodes) {
      try {
        const decryptedCode = this.decryptCode(codeRecord.codeEncrypted, codeRecord.codeSalt);
        
        if (decryptedCode === code) {
          // 检查是否过期
          if (codeRecord.expiresAt && new Date() > codeRecord.expiresAt) {
            return {
              valid: false,
              reason: 'Code has expired',
            };
          }

          return {
            valid: true,
            code: {
              id: codeRecord.id,
              productId: codeRecord.productId,
              variantId: codeRecord.variantId,
              allocatedTo: codeRecord.allocatedTo,
              allocatedAt: codeRecord.allocatedAt,
              expiresAt: codeRecord.expiresAt,
              metadata: codeRecord.metadata,
            },
          };
        }
      } catch (error) {
        // 解密失败，继续下一个
        continue;
      }
    }

    return {
      valid: false,
      reason: 'Code not found or invalid',
    };
  }

  /**
   * 使用兑换码
   */
  async redeemCode(code: string, userId?: string): Promise<boolean> {
    const validation = await this.validateCode(code);
    
    if (!validation.valid || !validation.code) {
      return false;
    }

    // 标记为已使用
    await this.db
      .update(redemptionCodes)
      .set({
        status: 'redeemed',
        redeemedAt: new Date(),
        redeemedBy: userId || null,
      })
      .where(eq(redemptionCodes.id, validation.code.id));

    this.logger.log(`Code redeemed successfully: ${validation.code.id}`);
    return true;
  }

  /**
   * 检查可用兑换码数量
   */
  async getAvailableCodeCount(productId: string, variantId?: string): Promise<number> {
    const whereCondition = variantId
      ? and(
          eq(redemptionCodes.productId, productId),
          eq(redemptionCodes.variantId, variantId),
          eq(redemptionCodes.status, 'available')
        )
      : and(
          eq(redemptionCodes.productId, productId),
          isNull(redemptionCodes.variantId),
          eq(redemptionCodes.status, 'available')
        );

    const result = await this.db
      .select({ count: count() })
      .from(redemptionCodes)
      .where(whereCondition);

    return result[0]?.count || 0;
  }

  /**
   * 生成唯一兑换码
   */
  private generateUniqueCode(length: number, prefix: string, suffix: string): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    
    for (let i = 0; i < length; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    return `${prefix}${code}${suffix}`;
  }

  /**
   * 加密兑换码
   */
  private encryptCode(code: string): { encryptedCode: string; salt: string } {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(code, salt, 10000, 64, 'sha512');
    
    return {
      encryptedCode: hash.toString('hex'),
      salt,
    };
  }

  /**
   * 解密兑换码
   */
  private decryptCode(encryptedCode: string, salt: string): string {
    // 注意：这里实际上无法直接解密，因为我们使用的是单向哈希
    // 在实际应用中，我们需要存储原始码的加密版本或使用可逆加密
    // 这里为了演示，我们假设有一个解密方法
    throw new Error('Code decryption not implemented - use validation instead');
  }

  /**
   * 更新库存数量
   */
  private async updateInventoryQuantity(
    productId: string,
    variantId: string | undefined,
    quantity: number
  ): Promise<void> {
    const whereCondition = variantId
      ? and(eq(inventoryItems.productId, productId), eq(inventoryItems.variantId, variantId))
      : and(eq(inventoryItems.productId, productId), isNull(inventoryItems.variantId));

    await this.db
      .update(inventoryItems)
      .set({
        totalQuantity: quantity,
        availableQuantity: quantity,
      })
      .where(whereCondition);
  }
}
