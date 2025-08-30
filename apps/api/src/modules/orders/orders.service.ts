import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  Database,
  NewOrder,
  NewOrderItem,
  NewOrderStatusHistory,
  Order,
  OrderItem,
  orderItems,
  orders,
  orderStatusHistory,
  products,
  productVariants
} from '@payment-platform/database';
import { CurrencyUtil, PaginatedResponse } from '@payment-platform/shared';
import { and, count, desc, eq, gte, inArray, like, lte } from 'drizzle-orm';
import { IdempotencyService } from '../common/services/idempotency.service';
import { DATABASE_CONNECTION } from '../database/database.module';
import {
  CancelOrderDto,
  ConfirmOrderDto,
  CreateOrderDto,
  FulfillmentStatus,
  OrderQueryDto,
  OrderStatus,
  PaymentStatus,
  UpdateOrderStatusDto
} from './dto/order.dto';
import { InventoryCoordinatorService } from './services/inventory-coordinator.service';
import { OrderStateMachineService } from './services/order-state-machine.service';

@Injectable()
export class OrdersService {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly stateMachine: OrderStateMachineService,
    private readonly inventoryCoordinator: InventoryCoordinatorService,
    private readonly idempotencyService: IdempotencyService,
  ) { }

  async findMany(query: OrderQueryDto): Promise<PaginatedResponse<Order & { items: OrderItem[] }>> {
    const {
      page = 1,
      limit = 20,
      search,
      status,
      paymentStatus,
      fulfillmentStatus,
      userId,
      startDate,
      endDate,
      minAmount,
      maxAmount,
      sort
    } = query;
    const offset = (page - 1) * limit;

    // 构建查询条件
    const conditions = [];

    if (search) {
      conditions.push(
        like(orders.orderNumber, `%${search}%`),
        like(orders.guestEmail, `%${search}%`)
      );
    }

    if (status) {
      conditions.push(eq(orders.status, status));
    }

    if (paymentStatus) {
      conditions.push(eq(orders.paymentStatus, paymentStatus));
    }

    if (fulfillmentStatus) {
      conditions.push(eq(orders.fulfillmentStatus, fulfillmentStatus));
    }

    if (userId) {
      conditions.push(eq(orders.userId, userId));
    }

    if (startDate) {
      conditions.push(gte(orders.createdAt, new Date(startDate)));
    }

    if (endDate) {
      conditions.push(lte(orders.createdAt, new Date(endDate)));
    }

    if (minAmount) {
      const minAmountCents = CurrencyUtil.yuanToCents(minAmount);
      conditions.push(gte(orders.totalAmountCents, minAmountCents));
    }

    if (maxAmount) {
      const maxAmountCents = CurrencyUtil.yuanToCents(maxAmount);
      conditions.push(lte(orders.totalAmountCents, maxAmountCents));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 查询订单
    const [orderList, totalResult] = await Promise.all([
      this.db
        .select()
        .from(orders)
        .where(whereClause)
        .orderBy(desc(orders.createdAt))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(orders)
        .where(whereClause),
    ]);

    // 查询订单项
    const orderIds = orderList.map(order => order.id);
    const items = orderIds.length > 0 ? await this.db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, orderIds)) : [];

    // 组装数据
    const ordersWithItems = orderList.map(order => ({
      ...order,
      items: items.filter(item => item.orderId === order.id),
    }));

    const total = totalResult[0]?.count || 0;
    const totalPages = Math.ceil(total / limit);

    return {
      success: true,
      data: ordersWithItems,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
      meta: {
        requestId: '',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
      },
    };
  }

  async findById(id: string): Promise<Order & { items: OrderItem[] }> {
    const order = await this.db
      .select()
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);

    if (!order[0]) {
      throw new NotFoundException('Order not found');
    }

    const items = await this.db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, id));

    return {
      ...order[0],
      items,
    };
  }

  async findByOrderNumber(orderNumber: string): Promise<Order & { items: OrderItem[] }> {
    const order = await this.db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber))
      .limit(1);

    if (!order[0]) {
      throw new NotFoundException('Order not found');
    }

    const items = await this.db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order[0].id));

    return {
      ...order[0],
      items,
    };
  }

  async create(
    createOrderDto: CreateOrderDto,
    currentUserId?: string,
    idempotencyKey?: string
  ): Promise<Order & { items: OrderItem[] }> {
    // 检查幂等性
    if (idempotencyKey) {
      if (!this.idempotencyService.validateIdempotencyKey(idempotencyKey)) {
        throw new BadRequestException('Invalid idempotency key format');
      }

      const { exists, record } = await this.idempotencyService.checkIdempotency(
        idempotencyKey,
        createOrderDto,
        currentUserId
      );

      if (exists && record) {
        if (record.status === 'completed') {
          return record.response;
        } else if (record.status === 'processing') {
          throw new ConflictException('Order creation is already in progress');
        } else if (record.status === 'failed') {
          // 允许重试失败的请求
          await this.idempotencyService.deleteIdempotencyRecord(record.key);
        }
      }
    }

    const { items: orderItemsDto, shippingAddress, billingAddress, ...orderData } = createOrderDto;

    // 验证用户ID
    const userId = createOrderDto.userId || currentUserId;
    if (!userId && !createOrderDto.guestEmail) {
      throw new BadRequestException('Either userId or guestEmail must be provided');
    }

    // 创建幂等性记录
    let idempotencyRecordKey: string | undefined;
    if (idempotencyKey) {
      idempotencyRecordKey = await this.idempotencyService.createIdempotencyRecord(
        idempotencyKey,
        createOrderDto,
        currentUserId
      );
    }

    try {
      const result = await this.db.transaction(async (tx) => {
        // 验证商品存在性和库存
        const { validatedItems, subtotalCents } = await this.validateAndCalculateItems(
          tx,
          orderItemsDto
        );

        // 生成订单号
        const orderNumber = await this.generateOrderNumber();

        // 创建订单
        const newOrder: NewOrder = {
          orderNumber,
          userId: userId!,
          guestEmail: createOrderDto.guestEmail || null,
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          fulfillmentStatus: FulfillmentStatus.UNFULFILLED,
          subtotalCents: subtotalCents,
          taxAmountCents: 0, // TODO: 计算税费
          shippingAmountCents: 0, // TODO: 计算运费
          discountAmountCents: 0, // TODO: 处理优惠券
          totalAmountCents: subtotalCents, // TODO: 加上税费和运费，减去折扣
          shippingAddress: shippingAddress as any,
          billingAddress: (billingAddress || shippingAddress) as any,
          customerNotes: createOrderDto.customerNotes || null,
          adminNotes: null,
          metadata: createOrderDto.metadata || {},
          couponCode: createOrderDto.couponCode || null,
          couponDiscount: '0',
        };

        const [createdOrder] = await tx.insert(orders).values(newOrder).returning();

        if (!createdOrder) {
          throw new BadRequestException('Failed to create order');
        }

        // 创建订单项
        const orderItemsToCreate = validatedItems.map(item => ({
          ...item,
          orderId: createdOrder.id,
        }));

        const createdItems = await tx.insert(orderItems).values(orderItemsToCreate).returning();

        // 记录状态历史
        await this.addStatusHistory(
          createdOrder.id,
          null,
          OrderStatus.PENDING,
          'Order created',
          null,
          userId,
          tx
        );

        return {
          ...createdOrder,
          items: createdItems,
        };
      });

      // 完成幂等性记录
      if (idempotencyRecordKey) {
        await this.idempotencyService.completeIdempotencyRecord(idempotencyRecordKey, result);
      }

      return result;
    } catch (error) {
      // 标记幂等性记录为失败
      if (idempotencyRecordKey) {
        await this.idempotencyService.failIdempotencyRecord(idempotencyRecordKey, error);
      }
      throw error;
    }
  }

  async updateStatus(id: string, updateStatusDto: UpdateOrderStatusDto, currentUserId?: string): Promise<Order> {
    const order = await this.findById(id);

    if (order.status === updateStatusDto.status) {
      throw new ConflictException('Order is already in this status');
    }

    // 使用状态机验证转换
    const fromStatus = order.status as OrderStatus;
    const toStatus = updateStatusDto.status;

    if (!this.stateMachine.canTransition(fromStatus, toStatus)) {
      throw new BadRequestException(`Cannot transition from ${fromStatus} to ${toStatus}`);
    }

    // 执行状态转换
    await this.stateMachine.executeTransition(fromStatus, toStatus, {
      orderId: id,
      userId: currentUserId,
      reason: updateStatusDto.reason,
      notes: updateStatusDto.notes,
      triggeredBy: currentUserId,
    });

    const updateData: Partial<NewOrder> = {
      status: updateStatusDto.status,
      updatedAt: new Date(),
    };

    // 设置特定状态的时间戳
    switch (updateStatusDto.status) {
      case OrderStatus.CONFIRMED:
        updateData.confirmedAt = new Date();
        break;
      case OrderStatus.SHIPPED:
        updateData.shippedAt = new Date();
        updateData.fulfillmentStatus = FulfillmentStatus.FULFILLED;
        break;
      case OrderStatus.DELIVERED:
        updateData.deliveredAt = new Date();
        break;
      case OrderStatus.CANCELLED:
        updateData.cancelledAt = new Date();
        break;
    }

    const [updatedOrder] = await this.db
      .update(orders)
      .set(updateData)
      .where(eq(orders.id, id))
      .returning();

    if (!updatedOrder) {
      throw new BadRequestException('Failed to update order');
    }

    // 记录状态历史
    await this.addStatusHistory(
      id,
      order.status as OrderStatus,
      updateStatusDto.status,
      updateStatusDto.reason || 'Status updated',
      updateStatusDto.notes,
      currentUserId
    );

    return updatedOrder;
  }

  async confirm(id: string, confirmDto: ConfirmOrderDto, currentUserId?: string): Promise<Order> {
    return this.updateStatus(id, {
      status: OrderStatus.CONFIRMED,
      reason: 'Order confirmed',
      notes: confirmDto.notes,
    }, currentUserId);
  }

  async cancel(id: string, cancelDto: CancelOrderDto, currentUserId?: string): Promise<Order> {
    return this.updateStatus(id, {
      status: OrderStatus.CANCELLED,
      reason: cancelDto.reason,
      notes: cancelDto.notes,
    }, currentUserId);
  }

  private async generateOrderNumber(): Promise<string> {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `ORD${timestamp}${random}`;
  }

  private validateStatusTransition(fromStatus: OrderStatus, toStatus: OrderStatus): void {
    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
      [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
      [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
      [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
      [OrderStatus.DELIVERED]: [OrderStatus.REFUNDED],
      [OrderStatus.CANCELLED]: [],
      [OrderStatus.REFUNDED]: [],
    };

    if (!validTransitions[fromStatus]?.includes(toStatus)) {
      throw new BadRequestException(`Cannot transition from ${fromStatus} to ${toStatus}`);
    }
  }

  private async addStatusHistory(
    orderId: string,
    fromStatus: OrderStatus | null,
    toStatus: OrderStatus,
    reason: string,
    notes?: string | null,
    changedBy?: string | null,
    tx?: any
  ): Promise<void> {
    const historyData: NewOrderStatusHistory = {
      orderId,
      fromStatus,
      toStatus,
      reason,
      notes: notes || null,
      changedBy: changedBy || null,
      changedByType: changedBy ? 'user' : 'system',
    };

    const dbInstance = tx || this.db;
    await dbInstance.insert(orderStatusHistory).values(historyData);
  }

  /**
   * 验证商品并计算订单项
   */
  private async validateAndCalculateItems(
    tx: any,
    orderItemsDto: any[]
  ): Promise<{ validatedItems: NewOrderItem[]; subtotalCents: number }> {
    const productIds = orderItemsDto.map(item => item.productId);
    const variantIds = orderItemsDto.filter(item => item.variantId).map(item => item.variantId!);

    const [productsData, variantsData] = await Promise.all([
      tx.select().from(products).where(inArray(products.id, productIds)),
      variantIds.length > 0 ? tx.select().from(productVariants).where(inArray(productVariants.id, variantIds)) : [],
    ]);

    let subtotalCents = 0;
    const validatedItems: NewOrderItem[] = [];

    for (const itemDto of orderItemsDto) {
      const product = productsData.find((p: any) => p.id === itemDto.productId);
      if (!product) {
        throw new BadRequestException(`Product ${itemDto.productId} not found`);
      }

      let unitPriceCents: number;
      let productName = product.name;
      let productSku = product.sku;
      let variantName: string | undefined;

      if (itemDto.variantId) {
        const variant = variantsData.find((v: any) => v.id === itemDto.variantId);
        if (!variant) {
          throw new BadRequestException(`Product variant ${itemDto.variantId} not found`);
        }
        unitPriceCents = variant.priceCents;
        variantName = variant.name;
        productSku = variant.sku;
      } else {
        unitPriceCents = product.priceCents;
      }

      const totalPriceCents = unitPriceCents * itemDto.quantity;
      subtotalCents += totalPriceCents;

      validatedItems.push({
        orderId: '', // 将在创建订单后设置
        productId: itemDto.productId,
        variantId: itemDto.variantId || null,
        productName,
        productSku,
        variantName: variantName || null,
        quantity: itemDto.quantity,
        unitPriceCents: unitPriceCents,
        totalPriceCents: totalPriceCents,
        productAttributes: null,
      });
    }

    return { validatedItems, subtotalCents };
  }
}
