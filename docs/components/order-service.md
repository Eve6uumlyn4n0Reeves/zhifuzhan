# 订单服务 (Order Service)

## 功能职责

负责订单生命周期管理、库存扣减、状态流转和业务规则执行，确保订单处理的一致性和可靠性。

## 技术架构

### 核心组件
- **Order Manager**: 订单管理器
- **State Machine**: 订单状态机
- **Inventory Coordinator**: 库存协调器
- **Business Rules Engine**: 业务规则引擎

### 订单状态机
```mermaid
stateDiagram-v2
    [*] --> Draft: 创建草稿
    Draft --> Pending: 提交订单
    Pending --> Paid: 支付成功
    Pending --> Cancelled: 支付超时/取消
    Paid --> Processing: 开始处理
    Processing --> Delivered: 交付完成
    Processing --> Failed: 处理失败
    Delivered --> Completed: 确认完成
    Failed --> Refunding: 申请退款
    Refunding --> Refunded: 退款完成
    
    Cancelled --> [*]
    Completed --> [*]
    Refunded --> [*]
```

## API接口设计

### 订单端点
```typescript
// 创建订单
POST /api/v1/orders
Headers: { "Idempotency-Key": "uuid" }
Body: {
  items: Array<{
    skuId: string;
    quantity: number;
    customization?: Record<string, any>;
  }>;
  couponCode?: string;
  notes?: string;
}
Response: {
  orderId: string;
  orderNo: string;
  totalAmount: number;
  currency: string;
  status: string;
  expiresAt: string;
  items: OrderItem[];
}

// 获取订单列表
GET /api/v1/orders
Query: {
  status?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

// 获取订单详情
GET /api/v1/orders/{orderId}
Response: {
  id: string;
  orderNo: string;
  userId: string;
  status: string;
  totalAmount: number;
  currency: string;
  items: OrderItem[];
  payments: Payment[];
  statusHistory: StatusChange[];
  createdAt: string;
  updatedAt: string;
}

// 取消订单
POST /api/v1/orders/{orderId}/cancel
Body: {
  reason: string;
}

// 确认收货
POST /api/v1/orders/{orderId}/confirm
```

## 数据模型

### 订单主表
```sql
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_no VARCHAR(50) UNIQUE NOT NULL,
    user_id UUID REFERENCES users(id) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    total_amount_cents INTEGER NOT NULL,
    currency VARCHAR(3) DEFAULT 'CNY',
    coupon_code VARCHAR(50),
    coupon_discount_cents INTEGER DEFAULT 0,
    notes TEXT,
    customer_snapshot JSONB, -- 下单时用户信息快照
    expires_at TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancel_reason TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_order_no ON orders(order_no);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX idx_orders_user_status_created ON orders(user_id, status, created_at DESC);
```

### 订单明细表
```sql
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    sku_id UUID REFERENCES product_skus(id) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price_cents INTEGER NOT NULL,
    total_price_cents INTEGER NOT NULL,
    currency VARCHAR(3) DEFAULT 'CNY',
    sku_snapshot JSONB, -- SKU信息快照
    customization JSONB DEFAULT '{}',
    delivery_data JSONB DEFAULT '{}', -- 交付数据(兑换码等)
    delivered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_order_items_sku_id ON order_items(sku_id);
```

### 订单状态历史
```sql
CREATE TABLE order_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    from_status VARCHAR(20),
    to_status VARCHAR(20) NOT NULL,
    reason TEXT,
    operator_id UUID REFERENCES users(id),
    operator_type VARCHAR(20) DEFAULT 'system', -- system, user, admin
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_order_status_history_order_id ON order_status_history(order_id, created_at);
```

### 库存锁定表
```sql
CREATE TABLE inventory_locks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    sku_id UUID REFERENCES product_skus(id) NOT NULL,
    quantity INTEGER NOT NULL,
    lock_type VARCHAR(20) DEFAULT 'order', -- order, payment
    locked_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    released_at TIMESTAMPTZ,
    UNIQUE(order_id, sku_id, lock_type)
);

CREATE INDEX idx_inventory_locks_sku_id ON inventory_locks(sku_id, expires_at);
CREATE INDEX idx_inventory_locks_expires ON inventory_locks(expires_at) WHERE released_at IS NULL;
```

## 配置参数

### 环境变量
```bash
# 订单配置
ORDER_EXPIRY_MINUTES=30
ORDER_NUMBER_PREFIX=PAY
MAX_ITEMS_PER_ORDER=10
MAX_QUANTITY_PER_ITEM=99

# 库存配置
INVENTORY_LOCK_TIMEOUT=1800 # 30分钟
INVENTORY_CHECK_ENABLED=true
ALLOW_OVERSELL=false

# 业务规则
MIN_ORDER_AMOUNT_CENTS=100 # 最小订单金额1元
MAX_ORDER_AMOUNT_CENTS=10000000 # 最大订单金额10万元
ENABLE_COUPON=true
```

## 实现细节

### 订单创建服务
```typescript
@Injectable()
export class OrderService {
  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly skuService: SkuService,
    private readonly inventoryService: InventoryService,
    private readonly couponService: CouponService,
    private readonly eventBus: EventBus,
    private readonly dataSource: DataSource,
  ) {}

  async createOrder(
    userId: string,
    request: CreateOrderRequest,
    idempotencyKey?: string,
  ): Promise<Order> {
    // 幂等检查
    if (idempotencyKey) {
      const existing = await this.checkIdempotency(idempotencyKey);
      if (existing) return existing;
    }

    return await this.dataSource.transaction(async (manager) => {
      // 1. 验证SKU和计算价格
      const orderItems = await this.validateAndCalculateItems(request.items);
      
      // 2. 应用优惠券
      const discount = await this.applyCoupon(request.couponCode, orderItems);
      
      // 3. 计算总金额
      const totalAmount = this.calculateTotalAmount(orderItems, discount);
      
      // 4. 验证业务规则
      await this.validateBusinessRules(userId, totalAmount, orderItems);
      
      // 5. 锁定库存
      await this.lockInventory(orderItems, manager);
      
      // 6. 创建订单
      const order = await this.createOrderRecord({
        userId,
        items: orderItems,
        totalAmount,
        discount,
        couponCode: request.couponCode,
        notes: request.notes,
      }, manager);
      
      // 7. 发送订单创建事件
      await this.eventBus.publish(new OrderCreatedEvent(order));
      
      return order;
    });
  }

  private async validateAndCalculateItems(
    items: CreateOrderItemRequest[],
  ): Promise<OrderItemData[]> {
    const result: OrderItemData[] = [];
    
    for (const item of items) {
      const sku = await this.skuService.findById(item.skuId);
      if (!sku || !sku.isActive) {
        throw new BadRequestException(`SKU ${item.skuId} not available`);
      }
      
      // 检查库存
      const available = await this.inventoryService.checkAvailability(
        item.skuId,
        item.quantity,
      );
      if (!available) {
        throw new BadRequestException(`Insufficient inventory for SKU ${item.skuId}`);
      }
      
      result.push({
        skuId: item.skuId,
        quantity: item.quantity,
        unitPrice: sku.price,
        totalPrice: sku.price * item.quantity,
        skuSnapshot: sku,
        customization: item.customization,
      });
    }
    
    return result;
  }

  private async lockInventory(
    items: OrderItemData[],
    manager: EntityManager,
  ): Promise<void> {
    for (const item of items) {
      await this.inventoryService.lockStock(
        item.skuId,
        item.quantity,
        {
          lockType: 'order',
          expiresAt: new Date(Date.now() + 30 * 60 * 1000), // 30分钟
          metadata: { orderId: 'pending' },
        },
        manager,
      );
    }
  }
}
```

### 订单状态机
```typescript
@Injectable()
export class OrderStateMachine {
  private readonly transitions = new Map([
    ['draft', ['pending', 'cancelled']],
    ['pending', ['paid', 'cancelled']],
    ['paid', ['processing', 'refunding']],
    ['processing', ['delivered', 'failed']],
    ['delivered', ['completed']],
    ['failed', ['refunding']],
    ['refunding', ['refunded']],
  ]);

  canTransition(fromStatus: string, toStatus: string): boolean {
    const allowedTransitions = this.transitions.get(fromStatus) || [];
    return allowedTransitions.includes(toStatus);
  }

  async transitionTo(
    orderId: string,
    toStatus: string,
    context: TransitionContext,
  ): Promise<void> {
    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (!this.canTransition(order.status, toStatus)) {
      throw new BadRequestException(
        `Cannot transition from ${order.status} to ${toStatus}`,
      );
    }

    await this.dataSource.transaction(async (manager) => {
      // 更新订单状态
      await this.orderRepository.updateStatus(
        orderId,
        toStatus,
        context,
        manager,
      );

      // 记录状态变更历史
      await this.recordStatusChange(
        orderId,
        order.status,
        toStatus,
        context,
        manager,
      );

      // 执行状态变更副作用
      await this.executeStatusEffects(order, toStatus, context, manager);

      // 发送状态变更事件
      await this.eventBus.publish(new OrderStatusChangedEvent({
        orderId,
        fromStatus: order.status,
        toStatus,
        context,
      }));
    });
  }

  private async executeStatusEffects(
    order: Order,
    newStatus: string,
    context: TransitionContext,
    manager: EntityManager,
  ): Promise<void> {
    switch (newStatus) {
      case 'cancelled':
        // 释放库存锁定
        await this.inventoryService.releaseOrderLocks(order.id, manager);
        break;
        
      case 'paid':
        // 确认库存扣减
        await this.inventoryService.confirmOrderDeduction(order.id, manager);
        break;
        
      case 'delivered':
        // 生成交付数据
        await this.generateDeliveryData(order, manager);
        break;
        
      case 'refunded':
        // 恢复库存
        await this.inventoryService.restoreOrderInventory(order.id, manager);
        break;
    }
  }
}
```

### 业务规则引擎
```typescript
@Injectable()
export class OrderBusinessRules {
  private readonly rules: BusinessRule[] = [
    new MinOrderAmountRule(),
    new MaxOrderAmountRule(),
    new MaxItemsPerOrderRule(),
    new UserOrderLimitRule(),
    new SkuPurchaseLimitRule(),
  ];

  async validate(
    userId: string,
    orderData: OrderValidationData,
  ): Promise<ValidationResult> {
    const errors: string[] = [];
    
    for (const rule of this.rules) {
      try {
        await rule.validate(userId, orderData);
      } catch (error) {
        errors.push(error.message);
      }
    }
    
    return {
      isValid: errors.length === 0,
      errors,
    };
  }
}

class MinOrderAmountRule implements BusinessRule {
  async validate(userId: string, orderData: OrderValidationData): Promise<void> {
    const minAmount = parseInt(process.env.MIN_ORDER_AMOUNT_CENTS || '100');
    if (orderData.totalAmount < minAmount) {
      throw new BusinessRuleException(
        `Order amount must be at least ${minAmount / 100} CNY`,
      );
    }
  }
}

class UserOrderLimitRule implements BusinessRule {
  constructor(private readonly orderRepository: OrderRepository) {}

  async validate(userId: string, orderData: OrderValidationData): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const todayOrderCount = await this.orderRepository.countUserOrdersToday(
      userId,
      today,
    );
    
    if (todayOrderCount >= 10) { // 每日最多10单
      throw new BusinessRuleException('Daily order limit exceeded');
    }
  }
}
```

## 测试策略

### 单元测试
```typescript
describe('OrderService', () => {
  let service: OrderService;
  let mockInventoryService: jest.Mocked<InventoryService>;
  let mockSkuService: jest.Mocked<SkuService>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        OrderService,
        {
          provide: InventoryService,
          useValue: createMockInventoryService(),
        },
        {
          provide: SkuService,
          useValue: createMockSkuService(),
        },
      ],
    }).compile();

    service = module.get<OrderService>(OrderService);
    mockInventoryService = module.get(InventoryService);
    mockSkuService = module.get(SkuService);
  });

  it('should create order successfully', async () => {
    const mockSku = { id: 'sku-1', price: 1000, isActive: true };
    mockSkuService.findById.mockResolvedValue(mockSku);
    mockInventoryService.checkAvailability.mockResolvedValue(true);
    mockInventoryService.lockStock.mockResolvedValue(undefined);

    const result = await service.createOrder('user-1', {
      items: [{ skuId: 'sku-1', quantity: 1 }],
    });

    expect(result.totalAmount).toBe(1000);
    expect(mockInventoryService.lockStock).toHaveBeenCalledWith(
      'sku-1',
      1,
      expect.any(Object),
      expect.any(Object),
    );
  });

  it('should throw error when inventory insufficient', async () => {
    const mockSku = { id: 'sku-1', price: 1000, isActive: true };
    mockSkuService.findById.mockResolvedValue(mockSku);
    mockInventoryService.checkAvailability.mockResolvedValue(false);

    await expect(
      service.createOrder('user-1', {
        items: [{ skuId: 'sku-1', quantity: 1 }],
      }),
    ).rejects.toThrow('Insufficient inventory');
  });
});
```

### 集成测试
```typescript
describe('Order API (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('should create order with valid data', async () => {
    const user = await createTestUser();
    const sku = await createTestSku({ price: 1000, inventory: 10 });

    const response = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${user.token}`)
      .set('Idempotency-Key', 'test-key-123')
      .send({
        items: [{ skuId: sku.id, quantity: 2 }],
      })
      .expect(201);

    expect(response.body.data.totalAmount).toBe(2000);
    expect(response.body.data.status).toBe('pending');
  });

  it('should handle concurrent order creation', async () => {
    const user = await createTestUser();
    const sku = await createTestSku({ price: 1000, inventory: 1 });

    const promises = Array.from({ length: 3 }, (_, i) =>
      request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${user.token}`)
        .set('Idempotency-Key', `test-key-${i}`)
        .send({
          items: [{ skuId: sku.id, quantity: 1 }],
        }),
    );

    const results = await Promise.allSettled(promises);
    const successful = results.filter(r => r.status === 'fulfilled').length;
    
    expect(successful).toBe(1); // 只有一个订单成功
  });
});
```

## 监控与告警

### 关键指标
- 订单创建成功率
- 订单处理延迟
- 库存锁定冲突率
- 订单状态分布
- 业务规则拒绝率

### 告警规则
```yaml
groups:
  - name: order.rules
    rules:
      - alert: OrderCreationFailureHigh
        expr: rate(order_creation_failures_total[5m]) / rate(order_creation_attempts_total[5m]) > 0.05
        for: 2m
        labels:
          severity: warning
        annotations:
          summary: "订单创建失败率过高"
          
      - alert: InventoryLockConflictHigh
        expr: rate(inventory_lock_conflicts_total[5m]) > 10
        for: 1m
        labels:
          severity: warning
        annotations:
          summary: "库存锁定冲突频繁"
```

## 故障排查

### 常见问题
1. **订单创建失败**
   - 检查SKU可用性
   - 验证库存数量
   - 查看业务规则日志

2. **库存不一致**
   - 检查锁定记录
   - 验证事务完整性
   - 运行库存对账

3. **状态流转异常**
   - 检查状态机配置
   - 查看事件处理日志
   - 验证权限设置
