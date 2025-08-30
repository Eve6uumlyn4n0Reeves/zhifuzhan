import { Injectable, Inject, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { eq, and, isNull, count, sum, lt } from 'drizzle-orm';
import { Database, inventoryItems, inventoryReservations } from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../../database/database.module';
import { CodePoolService } from './code-pool.service';

export interface LockRequest {
  productId: string;
  variantId?: string;
  quantity: number;
  purpose: 'order' | 'cart' | 'promotion';
  referenceId: string;
  expiresAt?: Date;
  userId?: string;
}

export interface LockResult {
  success: boolean;
  reservationId?: string;
  lockedQuantity: number;
  availableQuantity: number;
  reason?: string;
  allocatedCodes?: string[];
}

export interface UnlockRequest {
  reservationId?: string;
  referenceId?: string;
  productId?: string;
  variantId?: string;
}

@Injectable()
export class InventoryLockService {
  private readonly logger = new Logger(InventoryLockService.name);

  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly codePoolService: CodePoolService
  ) {}

  /**
   * 锁定库存
   */
  async lockInventory(request: LockRequest): Promise<LockResult> {
    const { productId, variantId, quantity, purpose, referenceId, expiresAt, userId } = request;

    this.logger.log(`Locking inventory: ${productId}${variantId ? `:${variantId}` : ''} x${quantity} for ${purpose}:${referenceId}`);

    return await this.db.transaction(async (tx) => {
      // 使用行级锁查询库存项
      const whereCondition = variantId
        ? and(eq(inventoryItems.productId, productId), eq(inventoryItems.variantId, variantId))
        : and(eq(inventoryItems.productId, productId), isNull(inventoryItems.variantId));

      const [inventoryItem] = await tx
        .select()
        .from(inventoryItems)
        .where(whereCondition)
        .for('update'); // 行级锁

      if (!inventoryItem) {
        return {
          success: false,
          lockedQuantity: 0,
          availableQuantity: 0,
          reason: 'Inventory item not found',
        };
      }

      const availableQuantity = inventoryItem.availableQuantity || 0;

      // 检查库存是否足够
      if (availableQuantity < quantity) {
        return {
          success: false,
          lockedQuantity: 0,
          availableQuantity,
          reason: `Insufficient inventory. Available: ${availableQuantity}, Requested: ${quantity}`,
        };
      }

      // 检查是否是兑换码类型的商品
      const isCodePool = await this.isCodePoolProduct(productId, variantId);
      let allocatedCodes: string[] = [];

      if (isCodePool) {
        // 分配兑换码
        const codeAllocation = await this.codePoolService.allocateCodes(
          productId,
          variantId,
          quantity,
          referenceId
        );

        if (!codeAllocation.success) {
          return {
            success: false,
            lockedQuantity: 0,
            availableQuantity,
            reason: codeAllocation.reason,
          };
        }

        allocatedCodes = codeAllocation.allocatedCodes;
      }

      // 创建预占记录
      const defaultExpiresAt = expiresAt || new Date(Date.now() + 30 * 60 * 1000); // 默认30分钟过期

      const [reservation] = await tx
        .insert(inventoryReservations)
        .values({
          inventoryItemId: inventoryItem.id,
          productId,
          variantId: variantId || null,
          quantity,
          purpose,
          referenceId,
          status: 'active',
          expiresAt: defaultExpiresAt,
          createdBy: userId || null,
          metadata: isCodePool ? { allocatedCodes } : {},
        })
        .returning();

      if (!reservation) {
        throw new BadRequestException('Failed to create reservation');
      }

      // 更新库存数量
      await tx
        .update(inventoryItems)
        .set({
          availableQuantity: availableQuantity - quantity,
          reservedQuantity: (inventoryItem.reservedQuantity || 0) + quantity,
          updatedAt: new Date(),
        })
        .where(eq(inventoryItems.id, inventoryItem.id));

      this.logger.log(`Successfully locked ${quantity} units for ${referenceId}`);

      return {
        success: true,
        reservationId: reservation.id,
        lockedQuantity: quantity,
        availableQuantity: availableQuantity - quantity,
        allocatedCodes: allocatedCodes.length > 0 ? allocatedCodes : undefined,
      };
    });
  }

  /**
   * 释放库存锁定
   */
  async unlockInventory(request: UnlockRequest): Promise<boolean> {
    const { reservationId, referenceId, productId, variantId } = request;

    this.logger.log(`Unlocking inventory: ${reservationId || referenceId}`);

    return await this.db.transaction(async (tx) => {
      // 查找预占记录
      let whereCondition;
      if (reservationId) {
        whereCondition = eq(inventoryReservations.id, reservationId);
      } else if (referenceId) {
        whereCondition = eq(inventoryReservations.referenceId, referenceId);
      } else if (productId) {
        whereCondition = variantId
          ? and(
              eq(inventoryReservations.productId, productId),
              eq(inventoryReservations.variantId, variantId),
              eq(inventoryReservations.status, 'active')
            )
          : and(
              eq(inventoryReservations.productId, productId),
              isNull(inventoryReservations.variantId),
              eq(inventoryReservations.status, 'active')
            );
      } else {
        throw new BadRequestException('Must provide reservationId, referenceId, or productId');
      }

      const reservations = await tx
        .select()
        .from(inventoryReservations)
        .where(whereCondition);

      if (reservations.length === 0) {
        this.logger.warn(`No active reservations found for unlock request`);
        return false;
      }

      let totalUnlocked = 0;

      for (const reservation of reservations) {
        if (reservation.status !== 'active') {
          continue;
        }

        // 获取库存项
        const [inventoryItem] = await tx
          .select()
          .from(inventoryItems)
          .where(eq(inventoryItems.id, reservation.inventoryItemId))
          .for('update');

        if (!inventoryItem) {
          continue;
        }

        // 释放兑换码（如果有）
        if (reservation.referenceId) {
          await this.codePoolService.releaseCodes(reservation.referenceId);
        }

        // 更新预占状态
        await tx
          .update(inventoryReservations)
          .set({
            status: 'released',
            releasedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(inventoryReservations.id, reservation.id));

        // 更新库存数量
        await tx
          .update(inventoryItems)
          .set({
            availableQuantity: (inventoryItem.availableQuantity || 0) + reservation.quantity,
            reservedQuantity: Math.max(0, (inventoryItem.reservedQuantity || 0) - reservation.quantity),
            updatedAt: new Date(),
          })
          .where(eq(inventoryItems.id, inventoryItem.id));

        totalUnlocked += reservation.quantity;
      }

      this.logger.log(`Successfully unlocked ${totalUnlocked} units`);
      return totalUnlocked > 0;
    });
  }

  /**
   * 确认库存锁定（将预占转为已分配）
   */
  async confirmLock(reservationId: string): Promise<boolean> {
    this.logger.log(`Confirming inventory lock: ${reservationId}`);

    return await this.db.transaction(async (tx) => {
      // 获取预占记录
      const [reservation] = await tx
        .select()
        .from(inventoryReservations)
        .where(eq(inventoryReservations.id, reservationId));

      if (!reservation || reservation.status !== 'active') {
        return false;
      }

      // 获取库存项
      const [inventoryItem] = await tx
        .select()
        .from(inventoryItems)
        .where(eq(inventoryItems.id, reservation.inventoryItemId))
        .for('update');

      if (!inventoryItem) {
        return false;
      }

      // 更新预占状态
      await tx
        .update(inventoryReservations)
        .set({
          status: 'consumed',
          consumedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(inventoryReservations.id, reservationId));

      // 更新库存数量：从预占转为已分配
      await tx
        .update(inventoryItems)
        .set({
          reservedQuantity: Math.max(0, (inventoryItem.reservedQuantity || 0) - reservation.quantity),
          allocatedQuantity: (inventoryItem.allocatedQuantity || 0) + reservation.quantity,
          updatedAt: new Date(),
        })
        .where(eq(inventoryItems.id, inventoryItem.id));

      this.logger.log(`Successfully confirmed lock for ${reservation.quantity} units`);
      return true;
    });
  }

  /**
   * 清理过期的库存锁定
   */
  async cleanupExpiredLocks(): Promise<number> {
    this.logger.log('Cleaning up expired inventory locks');

    const now = new Date();
    const expiredReservations = await this.db
      .select()
      .from(inventoryReservations)
      .where(
        and(
          eq(inventoryReservations.status, 'active'),
          lt(inventoryReservations.expiresAt, now)
        )
      );

    let cleanedCount = 0;

    for (const reservation of expiredReservations) {
      const unlocked = await this.unlockInventory({
        reservationId: reservation.id,
      });

      if (unlocked) {
        cleanedCount++;
      }
    }

    this.logger.log(`Cleaned up ${cleanedCount} expired locks`);
    return cleanedCount;
  }

  /**
   * 检查是否是兑换码类型的商品
   */
  private async isCodePoolProduct(productId: string, variantId?: string): Promise<boolean> {
    const codeCount = await this.codePoolService.getAvailableCodeCount(productId, variantId);
    return codeCount > 0;
  }

  /**
   * 获取库存锁定统计
   */
  async getLockStats(): Promise<{
    totalActiveReservations: number;
    totalReservedQuantity: number;
    expiredReservations: number;
  }> {
    const now = new Date();
    const [activeStats, expiredStats] = await Promise.all([
      this.db
        .select({
          count: count(),
          totalQuantity: sum(inventoryReservations.quantity),
        })
        .from(inventoryReservations)
        .where(eq(inventoryReservations.status, 'active')),
      
      this.db
        .select({ count: count() })
        .from(inventoryReservations)
        .where(
          and(
            eq(inventoryReservations.status, 'active'),
            lt(inventoryReservations.expiresAt, now)
          )
        ),
    ]);

    return {
      totalActiveReservations: activeStats[0]?.count || 0,
      totalReservedQuantity: Number(activeStats[0]?.totalQuantity || 0),
      expiredReservations: expiredStats[0]?.count || 0,
    };
  }
}
