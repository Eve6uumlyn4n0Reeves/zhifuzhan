# 库存服务 (Inventory Service)

## 功能职责

负责商品库存管理、库存扣减、锁定释放和库存同步，确保库存数据的准确性和一致性。

## 技术架构

### 核心组件
- **Stock Manager**: 库存管理器
- **Lock Coordinator**: 锁定协调器
- **Code Pool Manager**: 兑换码池管理器
- **Reconciliation Service**: 库存对账服务

### 库存类型
```mermaid
classDiagram
    class InventoryType {
        <<enumeration>>
        UNLIMITED
        LIMITED
        CODE_POOL
    }
    
    class StockManager {
        +checkAvailability()
        +lockStock()
        +deductStock()
        +releaseStock()
    }
    
    class CodePoolManager {
        +generateCodes()
        +allocateCodes()
        +releaseCodes()
        +validateCode()
    }
    
    StockManager --> InventoryType
    CodePoolManager --> InventoryType
```

## API接口设计

### 库存查询端点
```typescript
// 检查库存可用性
GET /api/v1/inventory/{skuId}/availability
Query: { quantity?: number }
Response: {
  skuId: string;
  available: boolean;
  currentStock: number;
  reservedStock: number;
  availableStock: number;
}

// 批量检查库存
POST /api/v1/inventory/batch-check
Body: {
  items: Array<{
    skuId: string;
    quantity: number;
  }>;
}
Response: {
  results: Array<{
    skuId: string;
    available: boolean;
    requestedQuantity: number;
    availableQuantity: number;
  }>;
}

// 获取库存详情
GET /api/v1/inventory/{skuId}
Response: {
  skuId: string;
  inventoryType: 'unlimited' | 'limited' | 'code_pool';
  totalStock: number;
  availableStock: number;
  reservedStock: number;
  allocatedStock: number;
  codePool?: {
    totalCodes: number;
    availableCodes: number;
    usedCodes: number;
  };
}
```

### 管理端点 (Admin)
```typescript
// 调整库存
POST /api/v1/admin/inventory/{skuId}/adjust
Body: {
  adjustment: number; // 正数增加，负数减少
  reason: string;
  reference?: string;
}

// 批量导入兑换码
POST /api/v1/admin/inventory/{skuId}/codes/import
Body: {
  codes: string[];
  batchId?: string;
  expiresAt?: string;
}

// 库存对账
POST /api/v1/admin/inventory/reconcile
Body: {
  skuIds?: string[];
  fixDiscrepancies?: boolean;
}
```

## 数据模型

### 库存主表
```sql
CREATE TABLE inventory_stocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku_id UUID REFERENCES product_skus(id) UNIQUE NOT NULL,
    inventory_type VARCHAR(20) NOT NULL, -- unlimited, limited, code_pool
    total_stock INTEGER DEFAULT 0,
    available_stock INTEGER DEFAULT 0,
    reserved_stock INTEGER DEFAULT 0, -- 锁定但未扣减
    allocated_stock INTEGER DEFAULT 0, -- 已分配但未使用
    low_stock_threshold INTEGER DEFAULT 10,
    auto_replenish BOOLEAN DEFAULT FALSE,
    last_reconciled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT chk_stock_balance CHECK (
        total_stock = available_stock + reserved_stock + allocated_stock
    )
);

CREATE INDEX idx_inventory_stocks_sku_id ON inventory_stocks(sku_id);
CREATE INDEX idx_inventory_stocks_type ON inventory_stocks(inventory_type);
CREATE INDEX idx_inventory_stocks_low_stock ON inventory_stocks(available_stock, low_stock_threshold) 
    WHERE available_stock <= low_stock_threshold;
```

### 兑换码池
```sql
CREATE TABLE stock_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku_id UUID REFERENCES product_skus(id) NOT NULL,
    code_encrypted VARCHAR(255) NOT NULL, -- 兑换码加密存储
    code_salt VARCHAR(32) NOT NULL,
    batch_id VARCHAR(100),
    status VARCHAR(20) DEFAULT 'available', -- available, reserved, allocated, used, expired
    reserved_by VARCHAR(100), -- 订单ID或用户ID
    reserved_at TIMESTAMPTZ,
    allocated_to VARCHAR(100), -- 最终分配给的订单
    allocated_at TIMESTAMPTZ,
    used_by UUID REFERENCES users(id),
    used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(sku_id, code_encrypted)
);

CREATE INDEX idx_stock_codes_sku_status ON stock_codes(sku_id, status);
CREATE INDEX idx_stock_codes_reserved ON stock_codes(reserved_by, reserved_at) 
    WHERE status = 'reserved';
CREATE INDEX idx_stock_codes_expires ON stock_codes(expires_at) 
    WHERE expires_at IS NOT NULL AND status IN ('available', 'reserved');
```

### 库存变更日志
```sql
CREATE TABLE inventory_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku_id UUID REFERENCES product_skus(id) NOT NULL,
    transaction_type VARCHAR(20) NOT NULL, -- lock, unlock, deduct, restore, adjust
    quantity INTEGER NOT NULL,
    before_stock INTEGER NOT NULL,
    after_stock INTEGER NOT NULL,
    reference_type VARCHAR(50), -- order, payment, manual, system
    reference_id VARCHAR(100),
    reason TEXT,
    operator_id UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_inventory_transactions_sku ON inventory_transactions(sku_id, created_at DESC);
CREATE INDEX idx_inventory_transactions_ref ON inventory_transactions(reference_type, reference_id);
```

### 库存锁定记录
```sql
CREATE TABLE inventory_locks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku_id UUID REFERENCES product_skus(id) NOT NULL,
    lock_key VARCHAR(255) UNIQUE NOT NULL, -- 锁定标识
    quantity INTEGER NOT NULL,
    lock_type VARCHAR(20) DEFAULT 'order', -- order, payment, manual
    locked_by VARCHAR(100) NOT NULL, -- 锁定者标识
    locked_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    released_at TIMESTAMPTZ,
    auto_release BOOLEAN DEFAULT TRUE,
    metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_inventory_locks_sku ON inventory_locks(sku_id);
CREATE INDEX idx_inventory_locks_expires ON inventory_locks(expires_at) 
    WHERE released_at IS NULL;
CREATE INDEX idx_inventory_locks_key ON inventory_locks(lock_key);
```

## 配置参数

### 环境变量
```bash
# 库存配置
INVENTORY_LOCK_TIMEOUT=1800 # 锁定超时时间(秒)
INVENTORY_CLEANUP_INTERVAL=300 # 清理间隔(秒)
LOW_STOCK_ALERT_ENABLED=true
OVERSELL_PROTECTION=true

# 兑换码配置
CODE_ENCRYPTION_ALGORITHM=aes-256-gcm
CODE_SALT_LENGTH=32
CODE_BATCH_SIZE=1000
CODE_EXPIRY_DAYS=365

# 对账配置
RECONCILE_SCHEDULE=0 2 * * * # 每天凌晨2点
AUTO_FIX_DISCREPANCIES=false
RECONCILE_TOLERANCE=0 # 允许的差异数量
```

## 实现细节

### 库存管理服务
```typescript
@Injectable()
export class InventoryService {
  constructor(
    private readonly stockRepository: InventoryStockRepository,
    private readonly lockRepository: InventoryLockRepository,
    private readonly transactionRepository: InventoryTransactionRepository,
    private readonly codePoolService: CodePoolService,
    private readonly redis: Redis,
    private readonly dataSource: DataSource,
  ) {}

  async checkAvailability(skuId: string, quantity: number = 1): Promise<boolean> {
    const stock = await this.stockRepository.findBySkuId(skuId);
    if (!stock) {
      return false;
    }

    switch (stock.inventoryType) {
      case 'unlimited':
        return true;
      case 'limited':
        return stock.availableStock >= quantity;
      case 'code_pool':
        return await this.codePoolService.hasAvailableCodes(skuId, quantity);
      default:
        return false;
    }
  }

  async lockStock(
    skuId: string,
    quantity: number,
    lockOptions: LockOptions,
  ): Promise<string> {
    const lockKey = `lock:${skuId}:${Date.now()}:${Math.random()}`;
    
    return await this.dataSource.transaction(async (manager) => {
      // 使用行级锁防止并发问题
      const stock = await this.stockRepository.findBySkuIdForUpdate(skuId, manager);
      if (!stock) {
        throw new NotFoundException(`Stock not found for SKU: ${skuId}`);
      }

      // 检查库存可用性
      if (stock.inventoryType === 'limited' && stock.availableStock < quantity) {
        throw new InsufficientStockException(
          `Insufficient stock for SKU: ${skuId}, requested: ${quantity}, available: ${stock.availableStock}`,
        );
      }

      // 创建锁定记录
      const lock = await this.lockRepository.create({
        skuId,
        lockKey,
        quantity,
        lockType: lockOptions.lockType,
        lockedBy: lockOptions.lockedBy,
        expiresAt: lockOptions.expiresAt,
        metadata: lockOptions.metadata,
      }, manager);

      // 更新库存状态
      if (stock.inventoryType === 'limited') {
        await this.stockRepository.updateStock(skuId, {
          availableStock: stock.availableStock - quantity,
          reservedStock: stock.reservedStock + quantity,
        }, manager);
      } else if (stock.inventoryType === 'code_pool') {
        await this.codePoolService.reserveCodes(skuId, quantity, lockKey, manager);
      }

      // 记录库存变更
      await this.recordTransaction({
        skuId,
        transactionType: 'lock',
        quantity,
        beforeStock: stock.availableStock,
        afterStock: stock.availableStock - (stock.inventoryType === 'limited' ? quantity : 0),
        referenceType: lockOptions.lockType,
        referenceId: lockOptions.lockedBy,
      }, manager);

      return lockKey;
    });
  }

  async releaseStock(lockKey: string): Promise<void> {
    return await this.dataSource.transaction(async (manager) => {
      const lock = await this.lockRepository.findByKeyForUpdate(lockKey, manager);
      if (!lock || lock.releasedAt) {
        return; // 锁定不存在或已释放
      }

      const stock = await this.stockRepository.findBySkuIdForUpdate(lock.skuId, manager);
      if (!stock) {
        throw new NotFoundException(`Stock not found for SKU: ${lock.skuId}`);
      }

      // 释放锁定
      await this.lockRepository.release(lockKey, manager);

      // 恢复库存
      if (stock.inventoryType === 'limited') {
        await this.stockRepository.updateStock(lock.skuId, {
          availableStock: stock.availableStock + lock.quantity,
          reservedStock: stock.reservedStock - lock.quantity,
        }, manager);
      } else if (stock.inventoryType === 'code_pool') {
        await this.codePoolService.releaseCodes(lock.skuId, lockKey, manager);
      }

      // 记录库存变更
      await this.recordTransaction({
        skuId: lock.skuId,
        transactionType: 'unlock',
        quantity: lock.quantity,
        beforeStock: stock.availableStock,
        afterStock: stock.availableStock + (stock.inventoryType === 'limited' ? lock.quantity : 0),
        referenceType: lock.lockType,
        referenceId: lock.lockedBy,
      }, manager);
    });
  }

  async deductStock(lockKey: string): Promise<DeductionResult> {
    return await this.dataSource.transaction(async (manager) => {
      const lock = await this.lockRepository.findByKeyForUpdate(lockKey, manager);
      if (!lock || lock.releasedAt) {
        throw new NotFoundException('Lock not found or already released');
      }

      const stock = await this.stockRepository.findBySkuIdForUpdate(lock.skuId, manager);
      if (!stock) {
        throw new NotFoundException(`Stock not found for SKU: ${lock.skuId}`);
      }

      let result: DeductionResult;

      if (stock.inventoryType === 'limited') {
        // 有限库存：从预留转为已分配
        await this.stockRepository.updateStock(lock.skuId, {
          reservedStock: stock.reservedStock - lock.quantity,
          allocatedStock: stock.allocatedStock + lock.quantity,
        }, manager);
        
        result = { success: true, allocatedItems: [] };
      } else if (stock.inventoryType === 'code_pool') {
        // 兑换码池：分配具体的兑换码
        const allocatedCodes = await this.codePoolService.allocateCodes(
          lock.skuId,
          lockKey,
          lock.lockedBy,
          manager,
        );
        
        result = { success: true, allocatedItems: allocatedCodes };
      } else {
        // 无限库存：直接成功
        result = { success: true, allocatedItems: [] };
      }

      // 标记锁定为已使用
      await this.lockRepository.markAsUsed(lockKey, manager);

      // 记录库存变更
      await this.recordTransaction({
        skuId: lock.skuId,
        transactionType: 'deduct',
        quantity: lock.quantity,
        beforeStock: stock.reservedStock,
        afterStock: stock.reservedStock - lock.quantity,
        referenceType: lock.lockType,
        referenceId: lock.lockedBy,
      }, manager);

      return result;
    });
  }
}
```

### 兑换码池管理
```typescript
@Injectable()
export class CodePoolService {
  constructor(
    private readonly codeRepository: StockCodeRepository,
    private readonly cryptoService: CryptoService,
  ) {}

  async generateCodes(
    skuId: string,
    count: number,
    options: GenerateCodeOptions,
  ): Promise<string[]> {
    const codes: string[] = [];
    const batchId = options.batchId || `batch_${Date.now()}`;

    for (let i = 0; i < count; i++) {
      const code = this.generateUniqueCode();
      const salt = this.cryptoService.generateSalt();
      const encrypted = this.cryptoService.encrypt(code, salt);

      await this.codeRepository.create({
        skuId,
        codeEncrypted: encrypted,
        codeSalt: salt,
        batchId,
        expiresAt: options.expiresAt,
        metadata: options.metadata,
      });

      codes.push(code);
    }

    return codes;
  }

  async hasAvailableCodes(skuId: string, quantity: number): Promise<boolean> {
    const availableCount = await this.codeRepository.countAvailable(skuId);
    return availableCount >= quantity;
  }

  async reserveCodes(
    skuId: string,
    quantity: number,
    reservedBy: string,
    manager: EntityManager,
  ): Promise<void> {
    const availableCodes = await this.codeRepository.findAvailable(
      skuId,
      quantity,
      manager,
    );

    if (availableCodes.length < quantity) {
      throw new InsufficientStockException(
        `Insufficient codes for SKU: ${skuId}, requested: ${quantity}, available: ${availableCodes.length}`,
      );
    }

    const codeIds = availableCodes.slice(0, quantity).map(code => code.id);
    await this.codeRepository.updateStatus(
      codeIds,
      'reserved',
      { reservedBy, reservedAt: new Date() },
      manager,
    );
  }

  async allocateCodes(
    skuId: string,
    lockKey: string,
    allocatedTo: string,
    manager: EntityManager,
  ): Promise<AllocatedCode[]> {
    const reservedCodes = await this.codeRepository.findReservedByKey(
      skuId,
      lockKey,
      manager,
    );

    const allocatedCodes: AllocatedCode[] = [];
    
    for (const codeRecord of reservedCodes) {
      // 解密兑换码
      const code = this.cryptoService.decrypt(
        codeRecord.codeEncrypted,
        codeRecord.codeSalt,
      );

      allocatedCodes.push({
        id: codeRecord.id,
        code,
        expiresAt: codeRecord.expiresAt,
      });
    }

    // 更新状态为已分配
    const codeIds = reservedCodes.map(code => code.id);
    await this.codeRepository.updateStatus(
      codeIds,
      'allocated',
      { allocatedTo, allocatedAt: new Date() },
      manager,
    );

    return allocatedCodes;
  }

  private generateUniqueCode(): string {
    // 生成16位随机兑换码
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 16; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }
}
```

### 库存对账服务
```typescript
@Injectable()
export class InventoryReconciliationService {
  constructor(
    private readonly stockRepository: InventoryStockRepository,
    private readonly lockRepository: InventoryLockRepository,
    private readonly codeRepository: StockCodeRepository,
    private readonly logger: Logger,
  ) {}

  async reconcileAll(options: ReconcileOptions = {}): Promise<ReconcileResult> {
    const skuIds = options.skuIds || await this.stockRepository.getAllSkuIds();
    const results: SkuReconcileResult[] = [];

    for (const skuId of skuIds) {
      try {
        const result = await this.reconcileSku(skuId, options);
        results.push(result);
      } catch (error) {
        this.logger.error(`Failed to reconcile SKU ${skuId}:`, error);
        results.push({
          skuId,
          success: false,
          error: error.message,
        });
      }
    }

    return {
      totalSkus: skuIds.length,
      successCount: results.filter(r => r.success).length,
      failureCount: results.filter(r => !r.success).length,
      results,
    };
  }

  private async reconcileSku(
    skuId: string,
    options: ReconcileOptions,
  ): Promise<SkuReconcileResult> {
    const stock = await this.stockRepository.findBySkuId(skuId);
    if (!stock) {
      throw new NotFoundException(`Stock not found for SKU: ${skuId}`);
    }

    let discrepancies: Discrepancy[] = [];

    if (stock.inventoryType === 'code_pool') {
      discrepancies = await this.reconcileCodePool(skuId, stock);
    } else if (stock.inventoryType === 'limited') {
      discrepancies = await this.reconcileLimitedStock(skuId, stock);
    }

    // 修复差异
    if (discrepancies.length > 0 && options.fixDiscrepancies) {
      await this.fixDiscrepancies(skuId, discrepancies);
    }

    return {
      skuId,
      success: true,
      discrepancies,
      fixed: options.fixDiscrepancies && discrepancies.length > 0,
    };
  }

  private async reconcileCodePool(
    skuId: string,
    stock: InventoryStock,
  ): Promise<Discrepancy[]> {
    const codeCounts = await this.codeRepository.getStatusCounts(skuId);
    const expectedTotal = codeCounts.available + codeCounts.reserved + 
                         codeCounts.allocated + codeCounts.used;

    const discrepancies: Discrepancy[] = [];

    if (stock.totalStock !== expectedTotal) {
      discrepancies.push({
        type: 'total_stock_mismatch',
        expected: expectedTotal,
        actual: stock.totalStock,
        difference: expectedTotal - stock.totalStock,
      });
    }

    if (stock.availableStock !== codeCounts.available) {
      discrepancies.push({
        type: 'available_stock_mismatch',
        expected: codeCounts.available,
        actual: stock.availableStock,
        difference: codeCounts.available - stock.availableStock,
      });
    }

    return discrepancies;
  }
}
```

## 测试策略

### 并发测试
```typescript
describe('Inventory Concurrency', () => {
  it('should handle concurrent stock locking', async () => {
    const skuId = 'test-sku';
    await createTestStock(skuId, { availableStock: 10 });

    // 并发锁定库存
    const promises = Array.from({ length: 15 }, (_, i) =>
      inventoryService.lockStock(skuId, 1, {
        lockType: 'order',
        lockedBy: `order-${i}`,
        expiresAt: new Date(Date.now() + 30000),
      }),
    );

    const results = await Promise.allSettled(promises);
    const successful = results.filter(r => r.status === 'fulfilled').length;
    const failed = results.filter(r => r.status === 'rejected').length;

    expect(successful).toBe(10); // 只有10个成功
    expect(failed).toBe(5); // 5个失败
  });

  it('should prevent overselling in code pool', async () => {
    const skuId = 'test-sku';
    await createTestCodePool(skuId, 5); // 5个兑换码

    const promises = Array.from({ length: 10 }, (_, i) =>
      inventoryService.lockStock(skuId, 1, {
        lockType: 'order',
        lockedBy: `order-${i}`,
        expiresAt: new Date(Date.now() + 30000),
      }),
    );

    const results = await Promise.allSettled(promises);
    const successful = results.filter(r => r.status === 'fulfilled').length;

    expect(successful).toBe(5); // 只能成功5个
  });
});
```

## 监控与告警

### 关键指标
- 库存可用性
- 锁定超时率
- 库存不一致次数
- 兑换码池使用率
- 对账发现的差异数量

### 告警规则
```yaml
groups:
  - name: inventory.rules
    rules:
      - alert: LowStockAlert
        expr: inventory_available_stock <= inventory_low_stock_threshold
        for: 0m
        labels:
          severity: warning
        annotations:
          summary: "SKU库存不足"
          
      - alert: InventoryDiscrepancy
        expr: inventory_reconcile_discrepancies_total > 0
        for: 0m
        labels:
          severity: critical
        annotations:
          summary: "库存对账发现差异"
```
