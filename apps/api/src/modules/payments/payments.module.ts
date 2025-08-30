import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { IdempotencyService } from '../common/services/idempotency.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaymentCallbackService } from './services/payment-callback.service';
import { PaymentGatewayService } from './services/payment-gateway.service';

@Module({
  imports: [HttpModule, EventEmitterModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    PaymentGatewayService,
    PaymentCallbackService,
    IdempotencyService,
  ],
  exports: [
    PaymentsService,
    PaymentGatewayService,
    PaymentCallbackService,
  ],
})
export class PaymentsModule { }
