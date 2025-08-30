import { Injectable } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { 
  InventoryTransactionType, 
  ReservationPurpose,
  CreateReservationDto,
  InventoryTransactionDto 
} from './dto/inventory.dto';

// 订单项接口
interface OrderItem {
  productId: string;
  variantId?: string;
  quantity: number;
}

// 库存检查结果
interface InventoryCheckResult {
  available: boolean;
  insufficientItems: Array<{
    productId: string;
    variantId?: string | undefined;
    requested: number;
    available: number;
  }>;
}

// 预占结果
interface ReservationResult {
  success: boolean;
  reservationIds: string[];
  errors: Array<{
    productId: string;
    variantId?: string | undefined;
    error: string;
  }>;
}

@Injectable()
export class InventoryIntegrationService {
  constructor(private readonly inventoryService: InventoryService) {}

  /**
   * 检查订单商品库存是否充足
   */
  async checkOrderInventory(orderItems: OrderItem[]): Promise<InventoryCheckResult> {
    const insufficientItems: InventoryCheckResult['insufficientItems'] = [];

    for (const item of orderItems) {
      const inventoryItem = await this.inventoryService.findInventoryByProduct(
        item.productId, 
        item.variantId
      );

      if (!inventoryItem || (inventoryItem.availableQuantity || 0) < item.quantity) {
        insufficientItems.push({
          productId: item.productId,
          variantId: item.variantId,
          requested: item.quantity,
          available: inventoryItem?.availableQuantity || 0,
        });
      }
    }

    return {
      available: insufficientItems.length === 0,
      insufficientItems,
    };
  }

  /**
   * 为订单预占库存
   */
  async reserveInventoryForOrder(
    orderId: string, 
    orderItems: OrderItem[], 
    expiresAt: Date,
    currentUserId?: string
  ): Promise<ReservationResult> {
    const reservationIds: string[] = [];
    const errors: ReservationResult['errors'] = [];

    // 首先检查所有商品库存是否充足
    const checkResult = await this.checkOrderInventory(orderItems);
    if (!checkResult.available) {
      for (const insufficient of checkResult.insufficientItems) {
        errors.push({
          productId: insufficient.productId,
          variantId: insufficient.variantId,
          error: `Insufficient inventory: requested ${insufficient.requested}, available ${insufficient.available}`,
        });
      }
      return { success: false, reservationIds, errors };
    }

    // 逐个创建预占
    for (const item of orderItems) {
      try {
        const reservationDto: CreateReservationDto = {
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          reservedFor: ReservationPurpose.ORDER,
          referenceId: orderId,
          expiresAt: expiresAt.toISOString(),
          reason: `Order ${orderId} inventory reservation`,
        };

        const reservation = await this.inventoryService.createReservation(
          reservationDto, 
          currentUserId
        );
        reservationIds.push(reservation.id);
      } catch (error) {
        errors.push({
          productId: item.productId,
          variantId: item.variantId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return {
      success: errors.length === 0,
      reservationIds,
      errors,
    };
  }

  /**
   * 确认订单时消费预占库存
   */
  async confirmOrderInventory(orderId: string, currentUserId?: string): Promise<boolean> {
    try {
      // 查找订单相关的预占记录
      const reservations = await this.inventoryService.findReservations({
        reservedFor: ReservationPurpose.ORDER,
        referenceId: orderId,
        status: 'active' as any,
      });

      // 消费所有预占
      for (const reservation of reservations.data) {
        await this.inventoryService.consumeReservation(reservation.id, currentUserId);
      }

      return true;
    } catch (error) {
      console.error(`Failed to confirm inventory for order ${orderId}:`, error);
      return false;
    }
  }

  /**
   * 取消订单时释放预占库存
   */
  async cancelOrderInventory(orderId: string, currentUserId?: string): Promise<boolean> {
    try {
      // 查找订单相关的预占记录
      const reservations = await this.inventoryService.findReservations({
        reservedFor: ReservationPurpose.ORDER,
        referenceId: orderId,
        status: 'active' as any,
      });

      // 释放所有预占
      for (const reservation of reservations.data) {
        await this.inventoryService.releaseReservation(
          reservation.id, 
          { reason: `Order ${orderId} cancelled` },
          currentUserId
        );
      }

      return true;
    } catch (error) {
      console.error(`Failed to cancel inventory for order ${orderId}:`, error);
      return false;
    }
  }

  /**
   * 为购物车预占库存
   */
  async reserveInventoryForCart(
    cartId: string, 
    cartItems: OrderItem[], 
    expiresAt: Date,
    currentUserId?: string
  ): Promise<ReservationResult> {
    const reservationIds: string[] = [];
    const errors: ReservationResult['errors'] = [];

    for (const item of cartItems) {
      try {
        const reservationDto: CreateReservationDto = {
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          reservedFor: ReservationPurpose.CART,
          referenceId: cartId,
          expiresAt: expiresAt.toISOString(),
          reason: `Cart ${cartId} inventory reservation`,
        };

        const reservation = await this.inventoryService.createReservation(
          reservationDto, 
          currentUserId
        );
        reservationIds.push(reservation.id);
      } catch (error) {
        errors.push({
          productId: item.productId,
          variantId: item.variantId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return {
      success: errors.length === 0,
      reservationIds,
      errors,
    };
  }

  /**
   * 清理购物车预占
   */
  async clearCartInventory(cartId: string, currentUserId?: string): Promise<boolean> {
    try {
      const reservations = await this.inventoryService.findReservations({
        reservedFor: ReservationPurpose.CART,
        referenceId: cartId,
        status: 'active' as any,
      });

      for (const reservation of reservations.data) {
        await this.inventoryService.releaseReservation(
          reservation.id, 
          { reason: `Cart ${cartId} cleared` },
          currentUserId
        );
      }

      return true;
    } catch (error) {
      console.error(`Failed to clear cart inventory for cart ${cartId}:`, error);
      return false;
    }
  }

  /**
   * 商品入库
   */
  async receiveInventory(
    productId: string,
    variantId: string | undefined,
    quantity: number,
    unitCost?: number,
    referenceId?: string,
    currentUserId?: string
  ): Promise<boolean> {
    try {
      const transactionDto: InventoryTransactionDto = {
        productId,
        variantId,
        type: InventoryTransactionType.IN,
        quantity,
        unitCost,
        reason: 'Inventory received',
        referenceType: 'purchase',
        referenceId,
      };

      await this.inventoryService.recordTransaction(transactionDto, currentUserId);
      return true;
    } catch (error) {
      console.error('Failed to receive inventory:', error);
      return false;
    }
  }

  /**
   * 库存调整
   */
  async adjustInventory(
    productId: string,
    variantId: string | undefined,
    newQuantity: number,
    reason: string,
    currentUserId?: string
  ): Promise<boolean> {
    try {
      const transactionDto: InventoryTransactionDto = {
        productId,
        variantId,
        type: InventoryTransactionType.ADJUST,
        quantity: newQuantity,
        reason,
        referenceType: 'adjustment',
      };

      await this.inventoryService.recordTransaction(transactionDto, currentUserId);
      return true;
    } catch (error) {
      console.error('Failed to adjust inventory:', error);
      return false;
    }
  }
}
