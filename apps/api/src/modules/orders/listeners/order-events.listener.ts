import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InventoryCoordinatorService } from '../services/inventory-coordinator.service';
import { OrderStatusChangedEvent } from '../services/order-state-machine.service';

@Injectable()
export class OrderEventsListener {
  private readonly logger = new Logger(OrderEventsListener.name);

  constructor(
    private readonly inventoryCoordinator: InventoryCoordinatorService,
  ) {}

  /**
   * 处理订单状态变更事件
   */
  @OnEvent('order.status.changed')
  async handleOrderStatusChanged(event: OrderStatusChangedEvent) {
    this.logger.log(
      `Handling order status change: ${event.orderId} ${event.fromStatus} -> ${event.toStatus}`
    );

    try {
      // 根据状态变更执行相应的业务逻辑
      // 这里的逻辑会在状态机的副作用之后执行
      
      // 可以在这里添加额外的业务逻辑，比如：
      // - 发送通知
      // - 更新外部系统
      // - 记录审计日志
      // - 触发其他业务流程

      this.logger.log(`Successfully handled order status change for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(
        `Failed to handle order status change for order ${event.orderId}:`,
        error
      );
      // 这里不抛出异常，避免影响主流程
    }
  }

  /**
   * 处理库存锁定事件
   */
  @OnEvent('inventory.lock')
  async handleInventoryLock(event: { orderId: string; context: any }) {
    this.logger.log(`Locking inventory for order: ${event.orderId}`);

    try {
      const result = await this.inventoryCoordinator.lockInventoryForOrder(event.orderId);
      
      if (!result.success) {
        this.logger.error(
          `Failed to lock inventory for order ${event.orderId}:`,
          result.failedItems
        );
        // 这里可以触发库存不足的处理流程
        // 比如取消订单或通知用户
      } else {
        this.logger.log(`Successfully locked inventory for order: ${event.orderId}`);
      }
    } catch (error) {
      this.logger.error(`Error locking inventory for order ${event.orderId}:`, error);
    }
  }

  /**
   * 处理库存扣减事件
   */
  @OnEvent('inventory.deduct')
  async handleInventoryDeduct(event: { orderId: string; context: any }) {
    this.logger.log(`Deducting inventory for order: ${event.orderId}`);

    try {
      await this.inventoryCoordinator.deductInventoryForOrder(event.orderId);
      this.logger.log(`Successfully deducted inventory for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(`Error deducting inventory for order ${event.orderId}:`, error);
    }
  }

  /**
   * 处理库存释放事件
   */
  @OnEvent('inventory.release')
  async handleInventoryRelease(event: { orderId: string; context: any }) {
    this.logger.log(`Releasing inventory for order: ${event.orderId}`);

    try {
      await this.inventoryCoordinator.releaseInventoryForOrder(event.orderId);
      this.logger.log(`Successfully released inventory for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(`Error releasing inventory for order ${event.orderId}:`, error);
    }
  }

  /**
   * 处理库存恢复事件
   */
  @OnEvent('inventory.restore')
  async handleInventoryRestore(event: { orderId: string; context: any }) {
    this.logger.log(`Restoring inventory for order: ${event.orderId}`);

    try {
      await this.inventoryCoordinator.restoreInventoryForOrder(event.orderId);
      this.logger.log(`Successfully restored inventory for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(`Error restoring inventory for order ${event.orderId}:`, error);
    }
  }

  /**
   * 处理履约开始事件
   */
  @OnEvent('fulfillment.start')
  async handleFulfillmentStart(event: { orderId: string; context: any }) {
    this.logger.log(`Starting fulfillment for order: ${event.orderId}`);

    try {
      // 这里可以集成履约系统
      // 比如创建发货任务、分配仓库等
      
      this.logger.log(`Successfully started fulfillment for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(`Error starting fulfillment for order ${event.orderId}:`, error);
    }
  }

  /**
   * 处理履约完成事件
   */
  @OnEvent('fulfillment.complete')
  async handleFulfillmentComplete(event: { orderId: string; context: any }) {
    this.logger.log(`Completing fulfillment for order: ${event.orderId}`);

    try {
      // 这里可以处理履约完成后的逻辑
      // 比如生成发票、发送确认邮件等
      
      this.logger.log(`Successfully completed fulfillment for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(`Error completing fulfillment for order ${event.orderId}:`, error);
    }
  }

  /**
   * 处理履约取消事件
   */
  @OnEvent('fulfillment.cancel')
  async handleFulfillmentCancel(event: { orderId: string; context: any }) {
    this.logger.log(`Cancelling fulfillment for order: ${event.orderId}`);

    try {
      // 这里可以处理履约取消的逻辑
      // 比如取消发货任务、释放仓库资源等
      
      this.logger.log(`Successfully cancelled fulfillment for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(`Error cancelling fulfillment for order ${event.orderId}:`, error);
    }
  }

  /**
   * 处理支付退款事件
   */
  @OnEvent('payment.refund')
  async handlePaymentRefund(event: { orderId: string; context: any }) {
    this.logger.log(`Processing refund for order: ${event.orderId}`);

    try {
      // 这里可以集成支付系统处理退款
      // 比如调用支付网关的退款API
      
      this.logger.log(`Successfully processed refund for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(`Error processing refund for order ${event.orderId}:`, error);
    }
  }

  /**
   * 处理物流跟踪创建事件
   */
  @OnEvent('tracking.create')
  async handleTrackingCreate(event: { orderId: string; context: any }) {
    this.logger.log(`Creating tracking for order: ${event.orderId}`);

    try {
      // 这里可以集成物流系统创建跟踪信息
      // 比如获取快递单号、创建跟踪记录等
      
      this.logger.log(`Successfully created tracking for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(`Error creating tracking for order ${event.orderId}:`, error);
    }
  }

  /**
   * 处理通知发送事件
   */
  @OnEvent('notification.send')
  async handleNotificationSend(event: { orderId: string; type: string; context: any }) {
    this.logger.log(`Sending notification for order: ${event.orderId}, type: ${event.type}`);

    try {
      // 这里可以集成通知系统发送各种通知
      // 比如邮件、短信、推送通知等
      
      this.logger.log(`Successfully sent notification for order: ${event.orderId}`);
    } catch (error) {
      this.logger.error(`Error sending notification for order ${event.orderId}:`, error);
    }
  }
}
