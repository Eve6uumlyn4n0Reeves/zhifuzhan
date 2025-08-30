import { Injectable, Inject, Logger } from '@nestjs/common';
import { eq, and, count, sum, isNull } from 'drizzle-orm';
import { Database, inventoryItems, inventoryTransactions, inventoryReservations, redemptionCodes, orderItems } from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../../database/database.module';

export interface ReconciliationDiscrepancy {
  inventoryItemId: string;
  productId: string;
  variantId?: string;
  type: 'quantity' | 'reservation' | 'allocation' | 'code_pool';
  expected: number;
  actual: number;
  difference: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  suggestedAction: string;
}

export interface ReconciliationReport {
  timestamp: Date;
  totalItemsChecked: number;
  discrepanciesFound: number;
  discrepancies: ReconciliationDiscrepancy[];
  summary: {
    quantityDiscrepancies: number;
    reservationDiscrepancies: number;
    allocationDiscrepancies: number;
    codePoolDiscrepancies: number;
  };
  autoFixedCount: number;
  manualFixRequired: number;
}

@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database
  ) {}

  /**
   * 执行完整的库存对账
   */
  async reconcileAll(autoFix: boolean = false): Promise<ReconciliationReport> {
    this.logger.log('Starting full inventory reconciliation');

    const startTime = new Date();
    const discrepancies: ReconciliationDiscrepancy[] = [];

    // 获取所有库存项
    const inventoryItemsList = await this.db
      .select()
      .from(inventoryItems);

    let autoFixedCount = 0;

    // 逐个检查库存项
    for (const item of inventoryItemsList) {
      const itemDiscrepancies = await this.reconcileInventoryItem(item.id, autoFix);
      discrepancies.push(...itemDiscrepancies);
      
      if (autoFix) {
        autoFixedCount += itemDiscrepancies.filter(d => d.severity !== 'critical').length;
      }
    }

    // 生成报告
    const report: ReconciliationReport = {
      timestamp: startTime,
      totalItemsChecked: inventoryItemsList.length,
      discrepanciesFound: discrepancies.length,
      discrepancies,
      summary: {
        quantityDiscrepancies: discrepancies.filter(d => d.type === 'quantity').length,
        reservationDiscrepancies: discrepancies.filter(d => d.type === 'reservation').length,
        allocationDiscrepancies: discrepancies.filter(d => d.type === 'allocation').length,
        codePoolDiscrepancies: discrepancies.filter(d => d.type === 'code_pool').length,
      },
      autoFixedCount,
      manualFixRequired: discrepancies.filter(d => d.severity === 'critical').length,
    };

    this.logger.log(`Reconciliation completed. Found ${discrepancies.length} discrepancies`);
    return report;
  }

  /**
   * 对账单个库存项
   */
  async reconcileInventoryItem(
    inventoryItemId: string,
    autoFix: boolean = false
  ): Promise<ReconciliationDiscrepancy[]> {
    const discrepancies: ReconciliationDiscrepancy[] = [];

    // 获取库存项信息
    const [inventoryItem] = await this.db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.id, inventoryItemId));

    if (!inventoryItem) {
      return discrepancies;
    }

    // 1. 检查总库存 = 可用库存 + 预占库存 + 已分配库存
    const totalExpected = (inventoryItem.availableQuantity || 0) + 
                         (inventoryItem.reservedQuantity || 0) + 
                         (inventoryItem.allocatedQuantity || 0);
    
    if (totalExpected !== (inventoryItem.totalQuantity || 0)) {
      const discrepancy: ReconciliationDiscrepancy = {
        inventoryItemId,
        productId: inventoryItem.productId,
        variantId: inventoryItem.variantId || undefined,
        type: 'quantity',
        expected: totalExpected,
        actual: inventoryItem.totalQuantity || 0,
        difference: totalExpected - (inventoryItem.totalQuantity || 0),
        severity: Math.abs(totalExpected - (inventoryItem.totalQuantity || 0)) > 10 ? 'high' : 'medium',
        description: 'Total quantity does not match sum of available, reserved, and allocated quantities',
        suggestedAction: 'Update total quantity to match component quantities',
      };

      discrepancies.push(discrepancy);

      if (autoFix && discrepancy.severity !== 'critical') {
        await this.fixQuantityDiscrepancy(inventoryItemId, totalExpected);
      }
    }

    // 2. 检查预占库存与实际预占记录的一致性
    const activeReservations = await this.db
      .select({ total: sum(inventoryReservations.quantity) })
      .from(inventoryReservations)
      .where(
        and(
          eq(inventoryReservations.inventoryItemId, inventoryItemId),
          eq(inventoryReservations.status, 'active')
        )
      );

    const actualReserved = Number(activeReservations[0]?.total || 0);
    const recordedReserved = inventoryItem.reservedQuantity || 0;

    if (actualReserved !== recordedReserved) {
      const discrepancy: ReconciliationDiscrepancy = {
        inventoryItemId,
        productId: inventoryItem.productId,
        variantId: inventoryItem.variantId || undefined,
        type: 'reservation',
        expected: actualReserved,
        actual: recordedReserved,
        difference: actualReserved - recordedReserved,
        severity: Math.abs(actualReserved - recordedReserved) > 5 ? 'high' : 'medium',
        description: 'Reserved quantity does not match active reservations',
        suggestedAction: 'Update reserved quantity to match active reservations',
      };

      discrepancies.push(discrepancy);

      if (autoFix && discrepancy.severity !== 'critical') {
        await this.fixReservationDiscrepancy(inventoryItemId, actualReserved);
      }
    }

    // 3. 检查已分配库存与订单项的一致性
    const allocatedInOrders = await this.db
      .select({ total: sum(orderItems.quantity) })
      .from(orderItems)
      .where(
        and(
          eq(orderItems.productId, inventoryItem.productId),
          inventoryItem.variantId 
            ? eq(orderItems.variantId, inventoryItem.variantId)
            : isNull(orderItems.variantId)
        )
      );

    const actualAllocated = Number(allocatedInOrders[0]?.total || 0);
    const recordedAllocated = inventoryItem.allocatedQuantity || 0;

    if (actualAllocated !== recordedAllocated) {
      const discrepancy: ReconciliationDiscrepancy = {
        inventoryItemId,
        productId: inventoryItem.productId,
        variantId: inventoryItem.variantId || undefined,
        type: 'allocation',
        expected: actualAllocated,
        actual: recordedAllocated,
        difference: actualAllocated - recordedAllocated,
        severity: Math.abs(actualAllocated - recordedAllocated) > 5 ? 'high' : 'medium',
        description: 'Allocated quantity does not match order items',
        suggestedAction: 'Update allocated quantity to match order items',
      };

      discrepancies.push(discrepancy);

      if (autoFix && discrepancy.severity !== 'critical') {
        await this.fixAllocationDiscrepancy(inventoryItemId, actualAllocated);
      }
    }

    // 4. 检查兑换码池的一致性（如果适用）
    const availableCodes = await this.db
      .select({ count: count() })
      .from(redemptionCodes)
      .where(
        and(
          eq(redemptionCodes.productId, inventoryItem.productId),
          inventoryItem.variantId 
            ? eq(redemptionCodes.variantId, inventoryItem.variantId)
            : isNull(redemptionCodes.variantId),
          eq(redemptionCodes.status, 'available')
        )
      );

    const actualCodeCount = availableCodes[0]?.count || 0;
    const recordedAvailable = inventoryItem.availableQuantity || 0;

    // 只有当商品类型是兑换码类型时才检查
    if (actualCodeCount > 0 && actualCodeCount !== recordedAvailable) {
      const discrepancy: ReconciliationDiscrepancy = {
        inventoryItemId,
        productId: inventoryItem.productId,
        variantId: inventoryItem.variantId || undefined,
        type: 'code_pool',
        expected: actualCodeCount,
        actual: recordedAvailable,
        difference: actualCodeCount - recordedAvailable,
        severity: Math.abs(actualCodeCount - recordedAvailable) > 0 ? 'high' : 'low',
        description: 'Available quantity does not match available redemption codes',
        suggestedAction: 'Update available quantity to match code pool',
      };

      discrepancies.push(discrepancy);

      if (autoFix && discrepancy.severity !== 'critical') {
        await this.fixCodePoolDiscrepancy(inventoryItemId, actualCodeCount);
      }
    }

    return discrepancies;
  }

  /**
   * 修复数量差异
   */
  private async fixQuantityDiscrepancy(inventoryItemId: string, correctTotal: number): Promise<void> {
    await this.db
      .update(inventoryItems)
      .set({
        totalQuantity: correctTotal,
        updatedAt: new Date(),
      })
      .where(eq(inventoryItems.id, inventoryItemId));

    this.logger.log(`Fixed quantity discrepancy for inventory item ${inventoryItemId}`);
  }

  /**
   * 修复预占差异
   */
  private async fixReservationDiscrepancy(inventoryItemId: string, correctReserved: number): Promise<void> {
    await this.db
      .update(inventoryItems)
      .set({
        reservedQuantity: correctReserved,
        updatedAt: new Date(),
      })
      .where(eq(inventoryItems.id, inventoryItemId));

    this.logger.log(`Fixed reservation discrepancy for inventory item ${inventoryItemId}`);
  }

  /**
   * 修复分配差异
   */
  private async fixAllocationDiscrepancy(inventoryItemId: string, correctAllocated: number): Promise<void> {
    await this.db
      .update(inventoryItems)
      .set({
        allocatedQuantity: correctAllocated,
        updatedAt: new Date(),
      })
      .where(eq(inventoryItems.id, inventoryItemId));

    this.logger.log(`Fixed allocation discrepancy for inventory item ${inventoryItemId}`);
  }

  /**
   * 修复兑换码池差异
   */
  private async fixCodePoolDiscrepancy(inventoryItemId: string, correctAvailable: number): Promise<void> {
    await this.db
      .update(inventoryItems)
      .set({
        availableQuantity: correctAvailable,
        updatedAt: new Date(),
      })
      .where(eq(inventoryItems.id, inventoryItemId));

    this.logger.log(`Fixed code pool discrepancy for inventory item ${inventoryItemId}`);
  }

  /**
   * 生成对账报告摘要
   */
  generateReportSummary(report: ReconciliationReport): string {
    const { discrepanciesFound, summary, autoFixedCount, manualFixRequired } = report;

    return `
Inventory Reconciliation Report
==============================
Timestamp: ${report.timestamp.toISOString()}
Total Items Checked: ${report.totalItemsChecked}
Discrepancies Found: ${discrepanciesFound}

Discrepancy Breakdown:
- Quantity Issues: ${summary.quantityDiscrepancies}
- Reservation Issues: ${summary.reservationDiscrepancies}
- Allocation Issues: ${summary.allocationDiscrepancies}
- Code Pool Issues: ${summary.codePoolDiscrepancies}

Auto-Fixed: ${autoFixedCount}
Manual Fix Required: ${manualFixRequired}

${discrepanciesFound === 0 ? '✅ All inventory items are in sync!' : '⚠️  Please review and fix remaining discrepancies.'}
    `.trim();
  }
}
