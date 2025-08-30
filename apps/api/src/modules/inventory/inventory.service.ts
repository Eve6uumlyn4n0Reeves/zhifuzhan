import { Injectable, Inject, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { eq, and, count, desc, gte, lte, like, inArray, lt } from 'drizzle-orm';
import {
  Database,
  inventoryItems,
  inventoryTransactions,
  inventoryReservations,
  products,
  productVariants,
  users,
  InventoryItem,
  NewInventoryItem,
  InventoryTransaction,
  NewInventoryTransaction,
  InventoryReservation,
  NewInventoryReservation
} from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../database/database.module';
import {
  CreateInventoryItemDto,
  UpdateInventoryItemDto,
  InventoryTransactionDto,
  CreateReservationDto,
  ReleaseReservationDto,
  BatchInventoryOperationDto,
  InventoryQueryDto,
  InventoryTransactionQueryDto,
  ReservationQueryDto,
  InventoryTransactionType,
  InventoryStatus,
  ReservationStatus,
  ReservationPurpose
} from './dto/inventory.dto';
import { PaginatedResponse } from '@payment-platform/shared';
import { CodePoolService } from './services/code-pool.service';
import { ReconciliationService } from './services/reconciliation.service';
import { InventoryLockService } from './services/inventory-lock.service';

@Injectable()
export class InventoryService {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly codePoolService: CodePoolService,
    private readonly reconciliationService: ReconciliationService,
    private readonly inventoryLockService: InventoryLockService,
  ) {}

  // 获取库存变动记录
  async findTransactions(query: InventoryTransactionQueryDto): Promise<PaginatedResponse<InventoryTransaction>> {
    const {
      page = 1,
      limit = 20,
      productId,
      variantId,
      type,
      referenceType,
      referenceId,
      startDate,
      endDate,
      batchNumber
    } = query;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (productId) {
      conditions.push(eq(inventoryTransactions.productId, productId));
    }

    if (variantId) {
      conditions.push(eq(inventoryTransactions.variantId, variantId));
    }

    if (type) {
      conditions.push(eq(inventoryTransactions.type, type));
    }

    if (referenceType) {
      conditions.push(eq(inventoryTransactions.referenceType, referenceType));
    }

    if (referenceId) {
      conditions.push(eq(inventoryTransactions.referenceId, referenceId));
    }

    if (startDate) {
      conditions.push(gte(inventoryTransactions.createdAt, new Date(startDate)));
    }

    if (endDate) {
      conditions.push(lte(inventoryTransactions.createdAt, new Date(endDate)));
    }

    if (batchNumber) {
      conditions.push(eq(inventoryTransactions.batchNumber, batchNumber));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [transactionList, totalResult] = await Promise.all([
      this.db
        .select()
        .from(inventoryTransactions)
        .where(whereClause)
        .orderBy(desc(inventoryTransactions.createdAt))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(inventoryTransactions)
        .where(whereClause),
    ]);

    const total = totalResult[0]?.count || 0;
    const totalPages = Math.ceil(total / limit);

    return {
      success: true,
      data: transactionList,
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

  // 获取预占记录
  async findReservations(query: ReservationQueryDto): Promise<PaginatedResponse<InventoryReservation>> {
    const {
      page = 1,
      limit = 20,
      productId,
      variantId,
      status,
      reservedFor,
      referenceId,
      startDate,
      endDate
    } = query;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (productId) {
      conditions.push(eq(inventoryReservations.productId, productId));
    }

    if (variantId) {
      conditions.push(eq(inventoryReservations.variantId, variantId));
    }

    if (status) {
      conditions.push(eq(inventoryReservations.status, status));
    }

    if (reservedFor) {
      conditions.push(eq(inventoryReservations.reservedFor, reservedFor));
    }

    if (referenceId) {
      conditions.push(eq(inventoryReservations.referenceId, referenceId));
    }

    if (startDate) {
      conditions.push(gte(inventoryReservations.createdAt, new Date(startDate)));
    }

    if (endDate) {
      conditions.push(lte(inventoryReservations.createdAt, new Date(endDate)));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [reservationList, totalResult] = await Promise.all([
      this.db
        .select()
        .from(inventoryReservations)
        .where(whereClause)
        .orderBy(desc(inventoryReservations.createdAt))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(inventoryReservations)
        .where(whereClause),
    ]);

    const total = totalResult[0]?.count || 0;
    const totalPages = Math.ceil(total / limit);

    return {
      success: true,
      data: reservationList,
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

  // 获取库存列表
  async findInventoryItems(query: InventoryQueryDto): Promise<PaginatedResponse<InventoryItem>> {
    const { 
      page = 1, 
      limit = 20, 
      search, 
      productId, 
      variantId, 
      status, 
      location, 
      warehouseId,
      minQuantity,
      maxQuantity,
      sort 
    } = query;
    const offset = (page - 1) * limit;

    // 构建查询条件
    const conditions = [];
    
    if (productId) {
      conditions.push(eq(inventoryItems.productId, productId));
    }
    
    if (variantId) {
      conditions.push(eq(inventoryItems.variantId, variantId));
    }
    
    if (status) {
      conditions.push(eq(inventoryItems.status, status));
    }
    
    if (location) {
      conditions.push(like(inventoryItems.location, `%${location}%`));
    }
    
    if (warehouseId) {
      conditions.push(eq(inventoryItems.warehouseId, warehouseId));
    }
    
    if (minQuantity !== undefined) {
      conditions.push(gte(inventoryItems.availableQuantity, minQuantity));
    }
    
    if (maxQuantity !== undefined) {
      conditions.push(lte(inventoryItems.availableQuantity, maxQuantity));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 查询数据
    const [itemList, totalResult] = await Promise.all([
      this.db
        .select()
        .from(inventoryItems)
        .where(whereClause)
        .orderBy(desc(inventoryItems.updatedAt))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(inventoryItems)
        .where(whereClause),
    ]);

    const total = totalResult[0]?.count || 0;
    const totalPages = Math.ceil(total / limit);

    return {
      success: true,
      data: itemList,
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

  // 获取单个库存项
  async findInventoryItemById(id: string): Promise<InventoryItem> {
    const item = await this.db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.id, id))
      .limit(1);

    if (!item[0]) {
      throw new NotFoundException('Inventory item not found');
    }

    return item[0];
  }

  // 根据商品ID获取库存
  async findInventoryByProduct(productId: string, variantId?: string): Promise<InventoryItem | null> {
    const conditions = [eq(inventoryItems.productId, productId)];
    
    if (variantId) {
      conditions.push(eq(inventoryItems.variantId, variantId));
    } else {
      conditions.push(eq(inventoryItems.variantId, null as any));
    }

    const item = await this.db
      .select()
      .from(inventoryItems)
      .where(and(...conditions))
      .limit(1);

    return item[0] || null;
  }

  // 创建库存项
  async createInventoryItem(createDto: CreateInventoryItemDto, currentUserId?: string): Promise<InventoryItem> {
    // 检查是否已存在
    const existing = await this.findInventoryByProduct(createDto.productId, createDto.variantId);
    if (existing) {
      throw new ConflictException('Inventory item already exists for this product/variant');
    }

    // 验证商品存在
    await this.validateProductExists(createDto.productId, createDto.variantId);

    const availableQuantity = createDto.availableQuantity ?? createDto.totalQuantity;
    const reservedQuantity = createDto.reservedQuantity ?? 0;

    // 计算库存状态
    const status = this.calculateInventoryStatus(
      availableQuantity,
      createDto.lowStockThreshold ?? 10,
      createDto.outOfStockThreshold ?? 0
    );

    const newItem: NewInventoryItem = {
      productId: createDto.productId,
      variantId: createDto.variantId || null,
      availableQuantity,
      reservedQuantity,
      totalQuantity: createDto.totalQuantity,
      lowStockThreshold: createDto.lowStockThreshold ?? 10,
      outOfStockThreshold: createDto.outOfStockThreshold ?? 0,
      status,
      averageCost: createDto.averageCost?.toString() || null,
      lastCost: createDto.lastCost?.toString() || null,
      location: createDto.location || null,
      warehouseId: createDto.warehouseId || null,
      metadata: createDto.metadata || {},
    };

    const [createdItem] = await this.db.insert(inventoryItems).values(newItem).returning();

    if (!createdItem) {
      throw new BadRequestException('Failed to create inventory item');
    }

    // 记录初始库存变动
    if (createDto.totalQuantity > 0) {
      await this.recordTransaction({
        productId: createDto.productId,
        variantId: createDto.variantId,
        type: InventoryTransactionType.IN,
        quantity: createDto.totalQuantity,
        reason: 'Initial inventory creation',
        referenceType: 'initial',
        unitCost: createDto.lastCost,
      }, currentUserId);
    }

    return createdItem;
  }

  // 更新库存项
  async updateInventoryItem(id: string, updateDto: UpdateInventoryItemDto): Promise<InventoryItem> {
    const existingItem = await this.findInventoryItemById(id);

    // 计算新的库存状态
    const availableQuantity = updateDto.availableQuantity ?? (existingItem.availableQuantity || 0);
    const lowStockThreshold = updateDto.lowStockThreshold ?? (existingItem.lowStockThreshold || 10);
    const outOfStockThreshold = updateDto.outOfStockThreshold ?? (existingItem.outOfStockThreshold || 0);

    const status = this.calculateInventoryStatus(availableQuantity, lowStockThreshold, outOfStockThreshold);

    const updateData = {
      ...updateDto,
      status,
      averageCost: updateDto.averageCost?.toString() || null,
      lastCost: updateDto.lastCost?.toString() || null,
      updatedAt: new Date(),
    };

    const [updatedItem] = await this.db
      .update(inventoryItems)
      .set(updateData)
      .where(eq(inventoryItems.id, id))
      .returning();

    if (!updatedItem) {
      throw new BadRequestException('Failed to update inventory item');
    }

    return updatedItem;
  }

  // 库存变动
  async recordTransaction(transactionDto: InventoryTransactionDto, currentUserId?: string): Promise<InventoryTransaction> {
    // 获取库存项
    let inventoryItem = await this.findInventoryByProduct(transactionDto.productId, transactionDto.variantId);
    
    // 如果库存项不存在，自动创建
    if (!inventoryItem) {
      inventoryItem = await this.createInventoryItem({
        productId: transactionDto.productId,
        variantId: transactionDto.variantId,
        totalQuantity: 0,
        availableQuantity: 0,
        reservedQuantity: 0,
      }, currentUserId);
    }

    const beforeQuantity = inventoryItem.availableQuantity || 0;
    let afterQuantity = beforeQuantity;
    let newReservedQuantity = inventoryItem.reservedQuantity || 0;

    // 根据变动类型计算新数量
    switch (transactionDto.type) {
      case InventoryTransactionType.IN:
        afterQuantity = beforeQuantity + Math.abs(transactionDto.quantity);
        break;
      case InventoryTransactionType.OUT:
        afterQuantity = beforeQuantity - Math.abs(transactionDto.quantity);
        if (afterQuantity < 0) {
          throw new BadRequestException('Insufficient inventory');
        }
        break;
      case InventoryTransactionType.RESERVE:
        if (beforeQuantity < Math.abs(transactionDto.quantity)) {
          throw new BadRequestException('Insufficient inventory for reservation');
        }
        afterQuantity = beforeQuantity - Math.abs(transactionDto.quantity);
        newReservedQuantity = (inventoryItem.reservedQuantity || 0) + Math.abs(transactionDto.quantity);
        break;
      case InventoryTransactionType.RELEASE:
        afterQuantity = beforeQuantity + Math.abs(transactionDto.quantity);
        newReservedQuantity = Math.max(0, (inventoryItem.reservedQuantity || 0) - Math.abs(transactionDto.quantity));
        break;
      case InventoryTransactionType.ADJUST:
        afterQuantity = Math.abs(transactionDto.quantity);
        break;
    }

    // 记录变动
    const newTransaction: NewInventoryTransaction = {
      inventoryItemId: inventoryItem.id,
      productId: transactionDto.productId,
      variantId: transactionDto.variantId || null,
      type: transactionDto.type,
      quantity: transactionDto.quantity,
      beforeQuantity,
      afterQuantity,
      referenceType: transactionDto.referenceType || null,
      referenceId: transactionDto.referenceId || null,
      unitCost: transactionDto.unitCost?.toString() || null,
      totalCost: transactionDto.unitCost ? (transactionDto.unitCost * Math.abs(transactionDto.quantity)).toString() : null,
      reason: transactionDto.reason,
      notes: transactionDto.notes || null,
      operatedBy: currentUserId || null,
      operatedByType: currentUserId ? 'user' : 'system',
      batchNumber: transactionDto.batchNumber || null,
      expiryDate: transactionDto.expiryDate ? new Date(transactionDto.expiryDate) : null,
      metadata: transactionDto.metadata || {},
    };

    const [transaction] = await this.db.insert(inventoryTransactions).values(newTransaction).returning();

    if (!transaction) {
      throw new BadRequestException('Failed to record inventory transaction');
    }

    // 更新库存项
    const newTotalQuantity = afterQuantity + newReservedQuantity;
    const newStatus = this.calculateInventoryStatus(
      afterQuantity,
      inventoryItem.lowStockThreshold || 10,
      inventoryItem.outOfStockThreshold || 0
    );

    await this.db
      .update(inventoryItems)
      .set({
        availableQuantity: afterQuantity,
        reservedQuantity: newReservedQuantity,
        totalQuantity: newTotalQuantity,
        status: newStatus,
        lastCost: transactionDto.unitCost?.toString() || inventoryItem.lastCost,
        updatedAt: new Date(),
      })
      .where(eq(inventoryItems.id, inventoryItem.id));

    return transaction;
  }

  // 批量库存操作
  async batchOperation(batchDto: BatchInventoryOperationDto, currentUserId?: string): Promise<InventoryTransaction[]> {
    const results: InventoryTransaction[] = [];

    // 使用事务处理批量操作
    for (const transactionDto of batchDto.transactions) {
      const transaction = await this.recordTransaction(transactionDto, currentUserId);
      results.push(transaction);
    }

    return results;
  }

  // 创建库存预占
  async createReservation(reservationDto: CreateReservationDto, currentUserId?: string): Promise<InventoryReservation> {
    // 检查库存是否充足
    const inventoryItem = await this.findInventoryByProduct(reservationDto.productId, reservationDto.variantId);
    if (!inventoryItem || (inventoryItem.availableQuantity || 0) < reservationDto.quantity) {
      throw new BadRequestException('Insufficient inventory for reservation');
    }

    // 创建预占记录
    const newReservation: NewInventoryReservation = {
      inventoryItemId: inventoryItem.id,
      productId: reservationDto.productId,
      variantId: reservationDto.variantId || null,
      quantity: reservationDto.quantity,
      reservedFor: reservationDto.reservedFor,
      referenceId: reservationDto.referenceId,
      status: ReservationStatus.ACTIVE,
      expiresAt: new Date(reservationDto.expiresAt),
      reason: reservationDto.reason || null,
      notes: reservationDto.notes || null,
      createdBy: currentUserId || null,
      metadata: reservationDto.metadata || {},
    };

    const [reservation] = await this.db.insert(inventoryReservations).values(newReservation).returning();

    if (!reservation) {
      throw new BadRequestException('Failed to create reservation');
    }

    // 记录库存变动
    await this.recordTransaction({
      productId: reservationDto.productId,
      variantId: reservationDto.variantId,
      type: InventoryTransactionType.RESERVE,
      quantity: reservationDto.quantity,
      reason: `Reservation for ${reservationDto.reservedFor}`,
      referenceType: reservationDto.reservedFor,
      referenceId: reservationDto.referenceId,
    }, currentUserId);

    return reservation;
  }

  // 释放预占
  async releaseReservation(id: string, releaseDto: ReleaseReservationDto, currentUserId?: string): Promise<InventoryReservation> {
    const reservation = await this.db
      .select()
      .from(inventoryReservations)
      .where(eq(inventoryReservations.id, id))
      .limit(1);

    if (!reservation[0]) {
      throw new NotFoundException('Reservation not found');
    }

    if (reservation[0].status !== ReservationStatus.ACTIVE) {
      throw new ConflictException('Reservation is not active');
    }

    // 更新预占状态
    const [updatedReservation] = await this.db
      .update(inventoryReservations)
      .set({
        status: ReservationStatus.RELEASED,
        releasedAt: new Date(),
        releasedBy: currentUserId || null,
        updatedAt: new Date(),
      })
      .where(eq(inventoryReservations.id, id))
      .returning();

    if (!updatedReservation) {
      throw new BadRequestException('Failed to release reservation');
    }

    // 记录库存变动
    await this.recordTransaction({
      productId: reservation[0].productId,
      variantId: reservation[0].variantId || undefined,
      type: InventoryTransactionType.RELEASE,
      quantity: reservation[0].quantity,
      reason: releaseDto.reason || 'Reservation released',
      notes: releaseDto.notes,
      referenceType: reservation[0].reservedFor,
      referenceId: reservation[0].referenceId,
    }, currentUserId);

    return updatedReservation;
  }

  // 消费预占（将预占转为实际出库）
  async consumeReservation(id: string, currentUserId?: string): Promise<InventoryReservation> {
    const reservation = await this.db
      .select()
      .from(inventoryReservations)
      .where(eq(inventoryReservations.id, id))
      .limit(1);

    if (!reservation[0]) {
      throw new NotFoundException('Reservation not found');
    }

    if (reservation[0].status !== ReservationStatus.ACTIVE) {
      throw new ConflictException('Reservation is not active');
    }

    // 更新预占状态
    const [updatedReservation] = await this.db
      .update(inventoryReservations)
      .set({
        status: ReservationStatus.CONSUMED,
        consumedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(inventoryReservations.id, id))
      .returning();

    if (!updatedReservation) {
      throw new BadRequestException('Failed to consume reservation');
    }

    // 记录库存变动（从预占转为出库）
    await this.recordTransaction({
      productId: reservation[0].productId,
      variantId: reservation[0].variantId || undefined,
      type: InventoryTransactionType.OUT,
      quantity: reservation[0].quantity,
      reason: 'Reservation consumed',
      referenceType: reservation[0].reservedFor,
      referenceId: reservation[0].referenceId,
    }, currentUserId);

    return updatedReservation;
  }

  // 清理过期预占
  async cleanupExpiredReservations(): Promise<number> {
    const expiredReservations = await this.db
      .select()
      .from(inventoryReservations)
      .where(
        and(
          eq(inventoryReservations.status, ReservationStatus.ACTIVE),
          lt(inventoryReservations.expiresAt, new Date())
        )
      );

    let cleanedCount = 0;

    for (const reservation of expiredReservations) {
      try {
        await this.db
          .update(inventoryReservations)
          .set({
            status: ReservationStatus.EXPIRED,
            updatedAt: new Date(),
          })
          .where(eq(inventoryReservations.id, reservation.id));

        // 释放库存
        await this.recordTransaction({
          productId: reservation.productId,
          variantId: reservation.variantId || undefined,
          type: InventoryTransactionType.RELEASE,
          quantity: reservation.quantity,
          reason: 'Reservation expired',
          referenceType: reservation.reservedFor,
          referenceId: reservation.referenceId,
        });

        cleanedCount++;
      } catch (error) {
        console.error(`Failed to cleanup reservation ${reservation.id}:`, error);
      }
    }

    return cleanedCount;
  }

  // 辅助方法：验证商品存在
  private async validateProductExists(productId: string, variantId?: string): Promise<void> {
    const product = await this.db
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!product[0]) {
      throw new NotFoundException('Product not found');
    }

    if (variantId) {
      const variant = await this.db
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, variantId))
        .limit(1);

      if (!variant[0]) {
        throw new NotFoundException('Product variant not found');
      }
    }
  }

  // 辅助方法：计算库存状态
  private calculateInventoryStatus(availableQuantity: number, lowStockThreshold: number, outOfStockThreshold: number): InventoryStatus {
    if (availableQuantity <= outOfStockThreshold) {
      return InventoryStatus.OUT_OF_STOCK;
    } else if (availableQuantity <= lowStockThreshold) {
      return InventoryStatus.LOW_STOCK;
    } else {
      return InventoryStatus.IN_STOCK;
    }
  }

  /**
   * 生成兑换码
   */
  async generateRedemptionCodes(
    productId: string,
    variantId: string | undefined,
    quantity: number,
    options?: {
      codeLength?: number;
      prefix?: string;
      suffix?: string;
      expiresAt?: Date;
      metadata?: Record<string, any>;
    }
  ): Promise<string[]> {
    return await this.codePoolService.generateCodes({
      productId,
      variantId,
      quantity,
      ...options,
    });
  }

  /**
   * 验证兑换码
   */
  async validateRedemptionCode(code: string) {
    return await this.codePoolService.validateCode(code);
  }

  /**
   * 使用兑换码
   */
  async redeemCode(code: string, userId?: string): Promise<boolean> {
    return await this.codePoolService.redeemCode(code, userId);
  }

  /**
   * 执行库存对账
   */
  async reconcileInventory(autoFix: boolean = false) {
    return await this.reconciliationService.reconcileAll(autoFix);
  }

  /**
   * 对账单个库存项
   */
  async reconcileInventoryItem(inventoryItemId: string, autoFix: boolean = false) {
    return await this.reconciliationService.reconcileInventoryItem(inventoryItemId, autoFix);
  }

  /**
   * 高级库存锁定
   */
  async lockInventoryAdvanced(request: {
    productId: string;
    variantId?: string;
    quantity: number;
    purpose: 'order' | 'cart' | 'promotion';
    referenceId: string;
    expiresAt?: Date;
    userId?: string;
  }) {
    return await this.inventoryLockService.lockInventory(request);
  }

  /**
   * 释放库存锁定
   */
  async unlockInventoryAdvanced(request: {
    reservationId?: string;
    referenceId?: string;
    productId?: string;
    variantId?: string;
  }) {
    return await this.inventoryLockService.unlockInventory(request);
  }

  /**
   * 确认库存锁定
   */
  async confirmInventoryLock(reservationId: string) {
    return await this.inventoryLockService.confirmLock(reservationId);
  }

  /**
   * 获取库存统计信息
   */
  async getInventoryStats() {
    const [totalItems, lowStockItems, outOfStockItems, lockStats] = await Promise.all([
      this.db.select({ count: count() }).from(inventoryItems),
      this.db.select({ count: count() }).from(inventoryItems).where(eq(inventoryItems.status, InventoryStatus.LOW_STOCK)),
      this.db.select({ count: count() }).from(inventoryItems).where(eq(inventoryItems.status, InventoryStatus.OUT_OF_STOCK)),
      this.inventoryLockService.getLockStats(),
    ]);

    return {
      totalItems: totalItems[0]?.count || 0,
      lowStockItems: lowStockItems[0]?.count || 0,
      outOfStockItems: outOfStockItems[0]?.count || 0,
      ...lockStats,
    };
  }

  /**
   * 生成兑换码
   */
  async generateRedemptionCodes(
    productId: string,
    variantId: string | undefined,
    quantity: number,
    options?: {
      codeLength?: number;
      prefix?: string;
      suffix?: string;
      expiresAt?: Date;
      metadata?: Record<string, any>;
    }
  ): Promise<string[]> {
    return await this.codePoolService.generateCodes({
      productId,
      variantId,
      quantity,
      ...options,
    });
  }

  /**
   * 验证兑换码
   */
  async validateRedemptionCode(code: string) {
    return await this.codePoolService.validateCode(code);
  }

  /**
   * 使用兑换码
   */
  async redeemCode(code: string, userId?: string): Promise<boolean> {
    return await this.codePoolService.redeemCode(code, userId);
  }

  /**
   * 执行库存对账
   */
  async reconcileInventory(autoFix: boolean = false) {
    return await this.reconciliationService.reconcileAll(autoFix);
  }

  /**
   * 对账单个库存项
   */
  async reconcileInventoryItem(inventoryItemId: string, autoFix: boolean = false) {
    return await this.reconciliationService.reconcileInventoryItem(inventoryItemId, autoFix);
  }

  /**
   * 高级库存锁定
   */
  async lockInventoryAdvanced(request: {
    productId: string;
    variantId?: string;
    quantity: number;
    purpose: 'order' | 'cart' | 'promotion';
    referenceId: string;
    expiresAt?: Date;
    userId?: string;
  }) {
    return await this.inventoryLockService.lockInventory(request);
  }

  /**
   * 释放库存锁定
   */
  async unlockInventoryAdvanced(request: {
    reservationId?: string;
    referenceId?: string;
    productId?: string;
    variantId?: string;
  }) {
    return await this.inventoryLockService.unlockInventory(request);
  }

  /**
   * 确认库存锁定
   */
  async confirmInventoryLock(reservationId: string) {
    return await this.inventoryLockService.confirmLock(reservationId);
  }

  /**
   * 获取兑换码池统计
   */
  async getCodePoolStats(productId: string, variantId?: string) {
    const availableCount = await this.codePoolService.getAvailableCodeCount(productId, variantId);

    return {
      productId,
      variantId,
      availableCodeCount: availableCount,
    };
  }

  /**
   * 批量检查库存可用性
   */
  async batchCheckAvailability(items: Array<{
    productId: string;
    variantId?: string;
    quantity: number;
  }>) {
    const results = [];

    for (const item of items) {
      const inventory = await this.findInventoryByProduct(item.productId, item.variantId);
      const available = inventory ? (inventory.availableQuantity || 0) >= item.quantity : false;

      results.push({
        productId: item.productId,
        variantId: item.variantId,
        requestedQuantity: item.quantity,
        availableQuantity: inventory?.availableQuantity || 0,
        available,
      });
    }

    return {
      allAvailable: results.every(r => r.available),
      results,
    };
  }
}
