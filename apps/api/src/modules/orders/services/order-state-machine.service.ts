import { Injectable, BadRequestException, Logger, Inject } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OrderStatus, PaymentStatus, FulfillmentStatus } from '../dto/order.dto';
import {
  Database,
  orders,
  orderStatusHistory,
  orderOperationLogs,
  NewOrderStatusHistory,
  NewOrderOperationLog,
  OrderOperationType,
  OperationCategory,
  OperatorType
} from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../../database/database.module';
import { eq } from 'drizzle-orm';

export interface OrderStateContext {
  orderId: string;
  userId?: string;
  reason?: string;
  notes?: string;
  metadata?: Record<string, any>;
  triggeredBy?: string; // 操作者ID
  paymentId?: string; // 关联的支付ID
  inventoryItems?: Array<{ productId: string; variantId?: string; quantity: number }>;
}

export interface StateTransitionResult {
  success: boolean;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  context: OrderStateContext;
  sideEffects: string[];
}

export interface OrderStatusChangedEvent {
  orderId: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  context: OrderStateContext;
  timestamp: Date;
}

@Injectable()
export class OrderStateMachineService {
  private readonly logger = new Logger(OrderStateMachineService.name);

  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // 定义状态转换规则
  private readonly transitions = new Map<OrderStatus, OrderStatus[]>([
    [OrderStatus.PENDING, [OrderStatus.CONFIRMED, OrderStatus.CANCELLED]],
    [OrderStatus.CONFIRMED, [OrderStatus.PROCESSING, OrderStatus.CANCELLED]],
    [OrderStatus.PROCESSING, [OrderStatus.SHIPPED, OrderStatus.CANCELLED]],
    [OrderStatus.SHIPPED, [OrderStatus.DELIVERED, OrderStatus.CANCELLED]],
    [OrderStatus.DELIVERED, [OrderStatus.REFUNDED]], // 已交付可以退款
    [OrderStatus.CANCELLED, []], // 取消状态是终态
    [OrderStatus.REFUNDED, []], // 退款状态是终态
  ]);

  // 定义状态转换的副作用
  private readonly sideEffects = new Map<string, string[]>([
    [`${OrderStatus.PENDING}->${OrderStatus.CONFIRMED}`, [
      'inventory.lock',
      'notification.order_confirmed',
      'payment.authorize',
      'audit.log_confirmation'
    ]],
    [`${OrderStatus.CONFIRMED}->${OrderStatus.PROCESSING}`, [
      'inventory.deduct',
      'fulfillment.start',
      'notification.processing_started',
      'audit.log_processing'
    ]],
    [`${OrderStatus.PROCESSING}->${OrderStatus.SHIPPED}`, [
      'tracking.create',
      'notification.order_shipped',
      'fulfillment.update_status',
      'audit.log_shipment'
    ]],
    [`${OrderStatus.SHIPPED}->${OrderStatus.DELIVERED}`, [
      'fulfillment.complete',
      'notification.order_delivered',
      'payment.capture',
      'audit.log_delivery'
    ]],
    [`${OrderStatus.DELIVERED}->${OrderStatus.REFUNDED}`, [
      'inventory.restore',
      'payment.refund',
      'notification.refund_processed',
      'audit.log_refund'
    ]],
    [`${OrderStatus.PENDING}->${OrderStatus.CANCELLED}`, [
      'inventory.release',
      'notification.order_cancelled',
      'payment.void',
      'audit.log_cancellation'
    ]],
    [`${OrderStatus.CONFIRMED}->${OrderStatus.CANCELLED}`, [
      'inventory.release',
      'notification.order_cancelled',
      'payment.void',
      'audit.log_cancellation'
    ]],
    [`${OrderStatus.PROCESSING}->${OrderStatus.CANCELLED}`, [
      'inventory.restore',
      'fulfillment.cancel',
      'notification.order_cancelled',
      'payment.refund',
      'audit.log_cancellation'
    ]],
    [`${OrderStatus.SHIPPED}->${OrderStatus.CANCELLED}`, [
      'inventory.restore',
      'fulfillment.cancel',
      'notification.order_cancelled',
      'payment.refund',
      'audit.log_cancellation'
    ]],
  ]);



  /**
   * 检查状态转换是否有效
   */
  canTransition(fromStatus: OrderStatus, toStatus: OrderStatus): boolean {
    const allowedTransitions = this.transitions.get(fromStatus) || [];
    return allowedTransitions.includes(toStatus);
  }

  /**
   * 获取允许的下一状态
   */
  getAllowedTransitions(currentStatus: OrderStatus): OrderStatus[] {
    return this.transitions.get(currentStatus) || [];
  }

  /**
   * 执行状态转换
   */
  async executeTransition(
    fromStatus: OrderStatus,
    toStatus: OrderStatus,
    context: OrderStateContext
  ): Promise<StateTransitionResult> {
    // 验证转换是否有效
    if (!this.canTransition(fromStatus, toStatus)) {
      throw new BadRequestException(
        `Invalid state transition from ${fromStatus} to ${toStatus}`
      );
    }

    this.logger.log(
      `Executing state transition for order ${context.orderId}: ${fromStatus} -> ${toStatus}`
    );

    try {
      // 在事务中执行状态转换
      return await this.db.transaction(async (tx) => {
        // 1. 更新订单状态
        await tx
          .update(orders)
          .set({
            status: toStatus,
            updatedAt: new Date(),
            updatedBy: context.triggeredBy || null,
          })
          .where(eq(orders.id, context.orderId));

        // 2. 记录状态变更历史
        const historyRecord: NewOrderStatusHistory = {
          orderId: context.orderId,
          fromStatus,
          toStatus,
          reason: context.reason || null,
          notes: context.notes || null,
          triggeredBy: context.triggeredBy || null,
          triggerType: context.triggeredBy ? 'manual' : 'system',
          metadata: context.metadata || null,
        };

        await tx.insert(orderStatusHistory).values(historyRecord);

        // 3. 记录操作日志
        const operationLog: NewOrderOperationLog = {
          orderId: context.orderId,
          operation: OrderOperationType.STATUS_CHANGE,
          operationCategory: OperationCategory.STATUS,
          description: `Order status changed from ${fromStatus} to ${toStatus}`,
          oldValue: { status: fromStatus },
          newValue: { status: toStatus },
          operatorId: context.triggeredBy || null,
          operatorType: context.triggeredBy ? OperatorType.USER : OperatorType.SYSTEM,
          businessContext: {
            reason: context.reason,
            notes: context.notes,
            metadata: context.metadata,
          },
          success: 'true',
        };

        await tx.insert(orderOperationLogs).values(operationLog);

        // 4. 获取副作用列表
        const transitionKey = `${fromStatus}->${toStatus}`;
        const sideEffectsList = this.sideEffects.get(transitionKey) || [];

        // 5. 创建结果对象
        const result: StateTransitionResult = {
          success: true,
          fromStatus,
          toStatus,
          context,
          sideEffects: sideEffectsList,
        };

        // 6. 发布状态变更事件（异步，避免阻塞事务）
        const event: OrderStatusChangedEvent = {
          orderId: context.orderId,
          fromStatus,
          toStatus,
          context,
          timestamp: new Date(),
        };

        // 事务提交后执行副作用和事件发布
        setImmediate(async () => {
          try {
            // 发布事件
            await this.eventEmitter.emitAsync('order.status.changed', event);

            // 执行副作用
            await this.executeSideEffects(sideEffectsList, context);
          } catch (error) {
            this.logger.error('Post-transaction operations failed', {
              orderId: context.orderId,
              transition: transitionKey,
              error: error.message,
            });
          }
        });

        return result;
      });
    } catch (error) {
      this.logger.error('State transition failed', {
        orderId: context.orderId,
        fromStatus,
        toStatus,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * 批量执行副作用
   */
  private async executeSideEffects(
    sideEffects: string[],
    context: OrderStateContext
  ): Promise<void> {
    for (const sideEffect of sideEffects) {
      try {
        await this.executeSideEffect(sideEffect, context);
      } catch (error) {
        this.logger.error(`Side effect ${sideEffect} failed for order ${context.orderId}`, error);
        // 继续执行其他副作用，不因单个失败而中断
      }
    }
  }

  /**
   * 执行单个副作用
   */
  private async executeSideEffect(
    sideEffect: string,
    context: OrderStateContext
  ): Promise<void> {
    this.logger.log(`Executing side effect: ${sideEffect} for order ${context.orderId}`);

    try {
      switch (sideEffect) {
        // 库存相关副作用
        case 'inventory.lock':
          await this.eventEmitter.emitAsync('inventory.lock', {
            orderId: context.orderId,
            context,
          });
          break;

        case 'inventory.deduct':
          await this.eventEmitter.emitAsync('inventory.deduct', {
            orderId: context.orderId,
            context,
          });
          break;

        case 'inventory.release':
          await this.eventEmitter.emitAsync('inventory.release', {
            orderId: context.orderId,
            context,
          });
          break;

        case 'inventory.restore':
          await this.eventEmitter.emitAsync('inventory.restore', {
            orderId: context.orderId,
            context,
          });
          break;

        case 'fulfillment.start':
          await this.eventEmitter.emitAsync('fulfillment.start', {
            orderId: context.orderId,
            context,
          });
          break;

        case 'fulfillment.complete':
          await this.eventEmitter.emitAsync('fulfillment.complete', {
            orderId: context.orderId,
            context,
          });
          break;

        case 'fulfillment.cancel':
          await this.eventEmitter.emitAsync('fulfillment.cancel', {
            orderId: context.orderId,
            context,
          });
          break;

        case 'payment.refund':
          await this.eventEmitter.emitAsync('payment.refund', {
            orderId: context.orderId,
            context,
          });
          break;

        case 'tracking.create':
          await this.eventEmitter.emitAsync('tracking.create', {
            orderId: context.orderId,
            context,
          });
          break;

        // 支付相关副作用
        case 'payment.authorize':
          await this.eventEmitter.emitAsync('payment.authorize', {
            orderId: context.orderId,
            paymentId: context.paymentId,
            context,
          });
          break;

        case 'payment.capture':
          await this.eventEmitter.emitAsync('payment.capture', {
            orderId: context.orderId,
            paymentId: context.paymentId,
            context,
          });
          break;

        case 'payment.void':
          await this.eventEmitter.emitAsync('payment.void', {
            orderId: context.orderId,
            paymentId: context.paymentId,
            context,
          });
          break;

        case 'payment.refund':
          await this.eventEmitter.emitAsync('payment.refund', {
            orderId: context.orderId,
            paymentId: context.paymentId,
            reason: context.reason,
            context,
          });
          break;

        // 审计相关副作用
        case 'audit.log_confirmation':
          await this.eventEmitter.emitAsync('audit.log', {
            action: 'order_confirmed',
            orderId: context.orderId,
            userId: context.userId,
            triggeredBy: context.triggeredBy,
            metadata: context.metadata,
          });
          break;

        case 'audit.log_processing':
          await this.eventEmitter.emitAsync('audit.log', {
            action: 'order_processing',
            orderId: context.orderId,
            userId: context.userId,
            triggeredBy: context.triggeredBy,
            metadata: context.metadata,
          });
          break;

        case 'audit.log_shipment':
          await this.eventEmitter.emitAsync('audit.log', {
            action: 'order_shipped',
            orderId: context.orderId,
            userId: context.userId,
            triggeredBy: context.triggeredBy,
            metadata: context.metadata,
          });
          break;

        case 'audit.log_delivery':
          await this.eventEmitter.emitAsync('audit.log', {
            action: 'order_delivered',
            orderId: context.orderId,
            userId: context.userId,
            triggeredBy: context.triggeredBy,
            metadata: context.metadata,
          });
          break;

        case 'audit.log_cancellation':
          await this.eventEmitter.emitAsync('audit.log', {
            action: 'order_cancelled',
            orderId: context.orderId,
            userId: context.userId,
            triggeredBy: context.triggeredBy,
            reason: context.reason,
            metadata: context.metadata,
          });
          break;

        case 'audit.log_refund':
          await this.eventEmitter.emitAsync('audit.log', {
            action: 'order_refunded',
            orderId: context.orderId,
            userId: context.userId,
            triggeredBy: context.triggeredBy,
            reason: context.reason,
            metadata: context.metadata,
          });
          break;

        // 通知相关副作用（保持向后兼容）
        case 'notification.send':
          await this.eventEmitter.emitAsync('notification.send', {
            orderId: context.orderId,
            type: 'order_status_changed',
            context,
          });
          break;

        default:
          this.logger.warn(`Unknown side effect: ${sideEffect}`);
      }
    } catch (error) {
      this.logger.error(
        `Failed to execute side effect ${sideEffect} for order ${context.orderId}:`,
        error
      );
      // 副作用失败不应该阻止状态转换，但需要记录
    }
  }

  /**
   * 获取状态描述
   */
  getStatusDescription(status: OrderStatus): string {
    const descriptions = {
      [OrderStatus.PENDING]: '待确认',
      [OrderStatus.CONFIRMED]: '已确认',
      [OrderStatus.PROCESSING]: '处理中',
      [OrderStatus.SHIPPED]: '已发货',
      [OrderStatus.DELIVERED]: '已交付',
      [OrderStatus.CANCELLED]: '已取消',
      [OrderStatus.REFUNDED]: '已退款',
    };

    return descriptions[status] || status;
  }

  /**
   * 检查状态是否为终态
   */
  isFinalState(status: OrderStatus): boolean {
    return [OrderStatus.CANCELLED, OrderStatus.REFUNDED, OrderStatus.DELIVERED].includes(status);
  }

  /**
   * 检查状态是否可以取消
   */
  canCancel(status: OrderStatus): boolean {
    return [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PROCESSING,
      OrderStatus.SHIPPED,
    ].includes(status);
  }

  /**
   * 检查状态是否可以退款
   */
  canRefund(status: OrderStatus): boolean {
    return status === OrderStatus.DELIVERED;
  }
}
