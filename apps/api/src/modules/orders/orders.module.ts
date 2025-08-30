import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { IdempotencyService as CommonIdempotencyService } from '../common/services/idempotency.service';
import { OrderEventsListener } from './listeners/order-events.listener';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { InventoryCoordinatorService } from './services/inventory-coordinator.service';
import { OrderStateMachineService } from './services/order-state-machine.service';

@Module({
  imports: [EventEmitterModule],
  controllers: [OrdersController],
  providers: [
    OrdersService,
    OrderStateMachineService,
    InventoryCoordinatorService,
    CommonIdempotencyService,
    OrderEventsListener,
  ],
  exports: [
    OrdersService,
    OrderStateMachineService,
    InventoryCoordinatorService,
    CommonIdempotencyService,
  ],
})
export class OrdersModule { }
