import { 
  Controller, 
  Get, 
  Post, 
  Put, 
  Patch,
  Delete,
  Param, 
  Body, 
  Query,
  HttpCode,
  HttpStatus
} from '@nestjs/common';
import { InventoryService } from './inventory.service';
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
  InventoryParamDto,
  ReservationParamDto
} from './dto/inventory.dto';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  // 库存项管理
  @Get('items')
  async getInventoryItems(@Query() query: InventoryQueryDto) {
    return this.inventoryService.findInventoryItems(query);
  }

  @Post('items')
  @HttpCode(HttpStatus.CREATED)
  async createInventoryItem(@Body() createDto: CreateInventoryItemDto) {
    return this.inventoryService.createInventoryItem(createDto);
  }

  @Get('items/:id')
  async getInventoryItem(@Param() params: InventoryParamDto) {
    return this.inventoryService.findInventoryItemById(params.id);
  }

  @Put('items/:id')
  async updateInventoryItem(
    @Param() params: InventoryParamDto,
    @Body() updateDto: UpdateInventoryItemDto
  ) {
    return this.inventoryService.updateInventoryItem(params.id, updateDto);
  }

  @Get('items/product/:productId')
  async getInventoryByProduct(
    @Param('productId') productId: string,
    @Query('variantId') variantId?: string
  ) {
    return this.inventoryService.findInventoryByProduct(productId, variantId);
  }

  // 库存变动管理
  @Get('transactions')
  async getInventoryTransactions(@Query() query: InventoryTransactionQueryDto) {
    return this.inventoryService.findTransactions(query);
  }

  @Post('transactions')
  @HttpCode(HttpStatus.CREATED)
  async recordInventoryTransaction(@Body() transactionDto: InventoryTransactionDto) {
    return this.inventoryService.recordTransaction(transactionDto);
  }

  @Post('transactions/batch')
  @HttpCode(HttpStatus.CREATED)
  async batchInventoryOperation(@Body() batchDto: BatchInventoryOperationDto) {
    return this.inventoryService.batchOperation(batchDto);
  }

  // 库存预占管理
  @Get('reservations')
  async getReservations(@Query() query: ReservationQueryDto) {
    return this.inventoryService.findReservations(query);
  }

  @Post('reservations')
  @HttpCode(HttpStatus.CREATED)
  async createReservation(@Body() reservationDto: CreateReservationDto) {
    return this.inventoryService.createReservation(reservationDto);
  }

  @Get('reservations/:id')
  async getReservation(@Param() params: ReservationParamDto) {
    // TODO: 实现获取单个预占记录
    return { message: 'Get reservation endpoint - to be implemented' };
  }

  @Post('reservations/:id/release')
  @HttpCode(HttpStatus.OK)
  async releaseReservation(
    @Param() params: ReservationParamDto,
    @Body() releaseDto: ReleaseReservationDto
  ) {
    return this.inventoryService.releaseReservation(params.id, releaseDto);
  }

  @Post('reservations/:id/consume')
  @HttpCode(HttpStatus.OK)
  async consumeReservation(@Param() params: ReservationParamDto) {
    return this.inventoryService.consumeReservation(params.id);
  }

  // 库存管理操作
  @Post('cleanup-expired-reservations')
  @HttpCode(HttpStatus.OK)
  async cleanupExpiredReservations() {
    const cleanedCount = await this.inventoryService.cleanupExpiredReservations();
    return { 
      message: 'Expired reservations cleaned up',
      cleanedCount 
    };
  }

  // 库存统计和报告
  @Get('stats')
  async getInventoryStats() {
    return this.inventoryService.getInventoryStats();
  }

  @Get('low-stock')
  async getLowStockItems(@Query() query: InventoryQueryDto) {
    // 获取低库存商品
    return this.inventoryService.findInventoryItems({
      ...query,
      // 这里可以添加低库存的特定筛选条件
    });
  }

  @Get('out-of-stock')
  async getOutOfStockItems(@Query() query: InventoryQueryDto) {
    // 获取缺货商品
    return this.inventoryService.findInventoryItems({
      ...query,
      maxQuantity: 0,
    });
  }

  // 兑换码管理
  @Post('codes/generate')
  @HttpCode(HttpStatus.CREATED)
  async generateRedemptionCodes(@Body() generateDto: {
    productId: string;
    variantId?: string;
    quantity: number;
    codeLength?: number;
    prefix?: string;
    suffix?: string;
    expiresAt?: Date;
    metadata?: Record<string, any>;
  }) {
    const codes = await this.inventoryService.generateRedemptionCodes(
      generateDto.productId,
      generateDto.variantId,
      generateDto.quantity,
      {
        codeLength: generateDto.codeLength,
        prefix: generateDto.prefix,
        suffix: generateDto.suffix,
        expiresAt: generateDto.expiresAt,
        metadata: generateDto.metadata,
      }
    );

    return {
      message: 'Redemption codes generated successfully',
      quantity: codes.length,
      codes: codes.slice(0, 10), // 只返回前10个作为示例
      totalGenerated: codes.length,
    };
  }

  @Post('codes/validate')
  @HttpCode(HttpStatus.OK)
  async validateRedemptionCode(@Body() validateDto: { code: string }) {
    return this.inventoryService.validateRedemptionCode(validateDto.code);
  }

  @Post('codes/redeem')
  @HttpCode(HttpStatus.OK)
  async redeemCode(@Body() redeemDto: { code: string; userId?: string }) {
    const success = await this.inventoryService.redeemCode(redeemDto.code, redeemDto.userId);
    return {
      success,
      message: success ? 'Code redeemed successfully' : 'Failed to redeem code',
    };
  }

  // 库存对账
  @Post('reconcile')
  @HttpCode(HttpStatus.OK)
  async reconcileInventory(@Body() reconcileDto: { autoFix?: boolean }) {
    const report = await this.inventoryService.reconcileInventory(reconcileDto.autoFix || false);
    return {
      message: 'Inventory reconciliation completed',
      report,
    };
  }

  @Post('reconcile/:id')
  @HttpCode(HttpStatus.OK)
  async reconcileInventoryItem(
    @Param('id') id: string,
    @Body() reconcileDto: { autoFix?: boolean }
  ) {
    const discrepancies = await this.inventoryService.reconcileInventoryItem(
      id,
      reconcileDto.autoFix || false
    );
    return {
      message: 'Inventory item reconciliation completed',
      discrepancies,
    };
  }

  // 高级库存锁定
  @Post('lock')
  @HttpCode(HttpStatus.CREATED)
  async lockInventory(@Body() lockDto: {
    productId: string;
    variantId?: string;
    quantity: number;
    purpose: 'order' | 'cart' | 'promotion';
    referenceId: string;
    expiresAt?: Date;
    userId?: string;
  }) {
    return this.inventoryService.lockInventoryAdvanced(lockDto);
  }

  @Post('unlock')
  @HttpCode(HttpStatus.OK)
  async unlockInventory(@Body() unlockDto: {
    reservationId?: string;
    referenceId?: string;
    productId?: string;
    variantId?: string;
  }) {
    const success = await this.inventoryService.unlockInventoryAdvanced(unlockDto);
    return {
      success,
      message: success ? 'Inventory unlocked successfully' : 'Failed to unlock inventory',
    };
  }

  @Post('confirm-lock/:reservationId')
  @HttpCode(HttpStatus.OK)
  async confirmInventoryLock(@Param('reservationId') reservationId: string) {
    const success = await this.inventoryService.confirmInventoryLock(reservationId);
    return {
      success,
      message: success ? 'Inventory lock confirmed successfully' : 'Failed to confirm lock',
    };
  }
}
