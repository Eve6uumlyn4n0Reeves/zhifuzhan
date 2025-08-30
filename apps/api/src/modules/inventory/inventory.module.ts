import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { InventoryIntegrationService } from './inventory-integration.service';
import { CodePoolService } from './services/code-pool.service';
import { ReconciliationService } from './services/reconciliation.service';
import { InventoryLockService } from './services/inventory-lock.service';

@Module({
  controllers: [InventoryController],
  providers: [
    InventoryService,
    InventoryIntegrationService,
    CodePoolService,
    ReconciliationService,
    InventoryLockService,
  ],
  exports: [
    InventoryService,
    InventoryIntegrationService,
    CodePoolService,
    ReconciliationService,
    InventoryLockService,
  ],
})
export class InventoryModule {}
