import { Injectable, Inject, BadRequestException, Logger } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { Database, inventoryItems, orderItems, orders } from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../../database/database.module';

export interface InventoryReservation {
  productId: string;
  variantId?: string;
  quantity: number;
  reservationId: string;
}

export interface InventoryLockResult {
  success: boolean;
  reservations: InventoryReservation[];
  failedItems: {
    productId: string;
    variantId?: string;
    requestedQuantity: number;
    availableQuantity: number;
    reason: string;
  }[];
}

@Injectable()
export class InventoryCoordinatorService {
  private readonly logger = new Logger(InventoryCoordinatorService.name);

  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database
  ) {}

  /**
   * 锁定订单所需的库存
   */
  async lockInventoryForOrder(orderId: string): Promise<InventoryLockResult> {
    this.logger.log(`Locking inventory for order: ${orderId}`);

    return await this.db.transaction(async (tx) => {
      // 获取订单项
      const items = await tx
        .select({
          productId: orderItems.productId,
          variantId: orderItems.variantId,
          quantity: orderItems.quantity,
        })
        .from(orderItems)
        .where(eq(orderItems.orderId, orderId));

      if (items.length === 0) {
        throw new BadRequestException('Order has no items');
      }

      const reservations: InventoryReservation[] = [];
      const failedItems: InventoryLockResult['failedItems'] = [];

      // 逐个锁定库存
      for (const item of items) {
        try {
          const reservation = await this.lockSingleItem(
            tx,
            item.productId,
            item.variantId || undefined,
            item.quantity,
            orderId
          );

          if (reservation) {
            reservations.push(reservation);
          } else {
            // 获取可用库存数量
            const availableQuantity = await this.getAvailableQuantity(
              tx,
              item.productId,
              item.variantId || undefined
            );

            failedItems.push({
              productId: item.productId,
              variantId: item.variantId || undefined,
              requestedQuantity: item.quantity,
              availableQuantity,
              reason: 'Insufficient inventory',
            });
          }
        } catch (error) {
          this.logger.error(`Failed to lock inventory for item ${item.productId}:`, error);
          failedItems.push({
            productId: item.productId,
            variantId: item.variantId || undefined,
            requestedQuantity: item.quantity,
            availableQuantity: 0,
            reason: error.message || 'Lock failed',
          });
        }
      }

      // 如果有任何项目锁定失败，回滚所有锁定
      if (failedItems.length > 0) {
        this.logger.warn(`Inventory lock failed for order ${orderId}, rolling back`);
        // 事务会自动回滚
        return {
          success: false,
          reservations: [],
          failedItems,
        };
      }

      return {
        success: true,
        reservations,
        failedItems: [],
      };
    });
  }

  /**
   * 释放订单的库存锁定
   */
  async releaseInventoryForOrder(orderId: string): Promise<void> {
    this.logger.log(`Releasing inventory for order: ${orderId}`);

    await this.db.transaction(async (tx) => {
      // 获取订单项
      const items = await tx
        .select({
          productId: orderItems.productId,
          variantId: orderItems.variantId,
          quantity: orderItems.quantity,
        })
        .from(orderItems)
        .where(eq(orderItems.orderId, orderId));

      // 释放每个项目的库存
      for (const item of items) {
        await this.releaseSingleItem(
          tx,
          item.productId,
          item.variantId || undefined,
          item.quantity
        );
      }
    });
  }

  /**
   * 扣减订单的库存（确认订单时）
   */
  async deductInventoryForOrder(orderId: string): Promise<void> {
    this.logger.log(`Deducting inventory for order: ${orderId}`);

    await this.db.transaction(async (tx) => {
      // 获取订单项
      const items = await tx
        .select({
          productId: orderItems.productId,
          variantId: orderItems.variantId,
          quantity: orderItems.quantity,
        })
        .from(orderItems)
        .where(eq(orderItems.orderId, orderId));

      // 扣减每个项目的库存
      for (const item of items) {
        await this.deductSingleItem(
          tx,
          item.productId,
          item.variantId || undefined,
          item.quantity
        );
      }
    });
  }

  /**
   * 恢复订单的库存（取消或退款时）
   */
  async restoreInventoryForOrder(orderId: string): Promise<void> {
    this.logger.log(`Restoring inventory for order: ${orderId}`);

    await this.db.transaction(async (tx) => {
      // 获取订单项
      const items = await tx
        .select({
          productId: orderItems.productId,
          variantId: orderItems.variantId,
          quantity: orderItems.quantity,
        })
        .from(orderItems)
        .where(eq(orderItems.orderId, orderId));

      // 恢复每个项目的库存
      for (const item of items) {
        await this.restoreSingleItem(
          tx,
          item.productId,
          item.variantId || undefined,
          item.quantity
        );
      }
    });
  }

  /**
   * 锁定单个商品的库存
   */
  private async lockSingleItem(
    tx: any,
    productId: string,
    variantId: string | undefined,
    quantity: number,
    orderId: string
  ): Promise<InventoryReservation | null> {
    // 使用行级锁查询库存
    const whereCondition = variantId
      ? and(eq(inventoryItems.productId, productId), eq(inventoryItems.variantId, variantId))
      : eq(inventoryItems.productId, productId);

    const [inventory] = await tx
      .select()
      .from(inventoryItems)
      .where(whereCondition)
      .for('update'); // 行级锁

    if (!inventory) {
      throw new BadRequestException('Inventory item not found');
    }

    // 检查可用库存
    if (inventory.available < quantity) {
      return null; // 库存不足
    }

    // 更新库存：减少可用量，增加预留量
    await tx
      .update(inventoryItems)
      .set({
        available: inventory.available - quantity,
        reserved: inventory.reserved + quantity,
      })
      .where(eq(inventoryItems.id, inventory.id));

    return {
      productId,
      variantId,
      quantity,
      reservationId: `${orderId}-${productId}-${variantId || 'default'}`,
    };
  }

  /**
   * 释放单个商品的库存锁定
   */
  private async releaseSingleItem(
    tx: any,
    productId: string,
    variantId: string | undefined,
    quantity: number
  ): Promise<void> {
    const whereCondition = variantId
      ? and(eq(inventoryItems.productId, productId), eq(inventoryItems.variantId, variantId))
      : eq(inventoryItems.productId, productId);

    const [inventory] = await tx
      .select()
      .from(inventoryItems)
      .where(whereCondition)
      .for('update');

    if (inventory) {
      await tx
        .update(inventoryItems)
        .set({
          available: inventory.available + quantity,
          reserved: Math.max(0, inventory.reserved - quantity),
        })
        .where(eq(inventoryItems.id, inventory.id));
    }
  }

  /**
   * 扣减单个商品的库存
   */
  private async deductSingleItem(
    tx: any,
    productId: string,
    variantId: string | undefined,
    quantity: number
  ): Promise<void> {
    const whereCondition = variantId
      ? and(eq(inventoryItems.productId, productId), eq(inventoryItems.variantId, variantId))
      : eq(inventoryItems.productId, productId);

    const [inventory] = await tx
      .select()
      .from(inventoryItems)
      .where(whereCondition)
      .for('update');

    if (inventory) {
      await tx
        .update(inventoryItems)
        .set({
          reserved: Math.max(0, inventory.reserved - quantity),
          allocated: inventory.allocated + quantity,
        })
        .where(eq(inventoryItems.id, inventory.id));
    }
  }

  /**
   * 恢复单个商品的库存
   */
  private async restoreSingleItem(
    tx: any,
    productId: string,
    variantId: string | undefined,
    quantity: number
  ): Promise<void> {
    const whereCondition = variantId
      ? and(eq(inventoryItems.productId, productId), eq(inventoryItems.variantId, variantId))
      : eq(inventoryItems.productId, productId);

    const [inventory] = await tx
      .select()
      .from(inventoryItems)
      .where(whereCondition)
      .for('update');

    if (inventory) {
      await tx
        .update(inventoryItems)
        .set({
          available: inventory.available + quantity,
          allocated: Math.max(0, inventory.allocated - quantity),
        })
        .where(eq(inventoryItems.id, inventory.id));
    }
  }

  /**
   * 获取可用库存数量
   */
  private async getAvailableQuantity(
    tx: any,
    productId: string,
    variantId: string | undefined
  ): Promise<number> {
    const whereCondition = variantId
      ? and(eq(inventoryItems.productId, productId), eq(inventoryItems.variantId, variantId))
      : eq(inventoryItems.productId, productId);

    const [inventory] = await tx
      .select({ available: inventoryItems.availableQuantity })
      .from(inventoryItems)
      .where(whereCondition);

    return inventory?.available || 0;
  }
}
