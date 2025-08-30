import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OrderStateMachineService } from '../services/order-state-machine.service';
import { OrderStatus } from '../dto/order.dto';

describe('OrderStateMachineService', () => {
  let service: OrderStateMachineService;
  let eventEmitter: EventEmitter2;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderStateMachineService,
        {
          provide: EventEmitter2,
          useValue: {
            emitAsync: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<OrderStateMachineService>(OrderStateMachineService);
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
  });

  describe('canTransition', () => {
    it('should allow valid transitions', () => {
      expect(service.canTransition(OrderStatus.PENDING, OrderStatus.CONFIRMED)).toBe(true);
      expect(service.canTransition(OrderStatus.CONFIRMED, OrderStatus.PROCESSING)).toBe(true);
      expect(service.canTransition(OrderStatus.PROCESSING, OrderStatus.SHIPPED)).toBe(true);
      expect(service.canTransition(OrderStatus.SHIPPED, OrderStatus.DELIVERED)).toBe(true);
    });

    it('should reject invalid transitions', () => {
      expect(service.canTransition(OrderStatus.PENDING, OrderStatus.SHIPPED)).toBe(false);
      expect(service.canTransition(OrderStatus.CANCELLED, OrderStatus.CONFIRMED)).toBe(false);
      expect(service.canTransition(OrderStatus.DELIVERED, OrderStatus.PENDING)).toBe(false);
    });

    it('should allow cancellation from most states', () => {
      expect(service.canTransition(OrderStatus.PENDING, OrderStatus.CANCELLED)).toBe(true);
      expect(service.canTransition(OrderStatus.CONFIRMED, OrderStatus.CANCELLED)).toBe(true);
      expect(service.canTransition(OrderStatus.PROCESSING, OrderStatus.CANCELLED)).toBe(true);
      expect(service.canTransition(OrderStatus.SHIPPED, OrderStatus.CANCELLED)).toBe(true);
    });

    it('should allow refund only from delivered state', () => {
      expect(service.canTransition(OrderStatus.DELIVERED, OrderStatus.REFUNDED)).toBe(true);
      expect(service.canTransition(OrderStatus.PENDING, OrderStatus.REFUNDED)).toBe(false);
      expect(service.canTransition(OrderStatus.CONFIRMED, OrderStatus.REFUNDED)).toBe(false);
    });
  });

  describe('getAllowedTransitions', () => {
    it('should return correct allowed transitions for each state', () => {
      expect(service.getAllowedTransitions(OrderStatus.PENDING)).toEqual([
        OrderStatus.CONFIRMED,
        OrderStatus.CANCELLED,
      ]);

      expect(service.getAllowedTransitions(OrderStatus.CONFIRMED)).toEqual([
        OrderStatus.PROCESSING,
        OrderStatus.CANCELLED,
      ]);

      expect(service.getAllowedTransitions(OrderStatus.DELIVERED)).toEqual([
        OrderStatus.REFUNDED,
      ]);

      expect(service.getAllowedTransitions(OrderStatus.CANCELLED)).toEqual([]);
      expect(service.getAllowedTransitions(OrderStatus.REFUNDED)).toEqual([]);
    });
  });

  describe('executeTransition', () => {
    it('should execute valid transition and emit events', async () => {
      const context = {
        orderId: 'test-order-id',
        userId: 'test-user-id',
        reason: 'Test transition',
      };

      const result = await service.executeTransition(
        OrderStatus.PENDING,
        OrderStatus.CONFIRMED,
        context
      );

      expect(result.success).toBe(true);
      expect(result.fromStatus).toBe(OrderStatus.PENDING);
      expect(result.toStatus).toBe(OrderStatus.CONFIRMED);
      expect(result.context).toBe(context);
      expect(result.sideEffects).toContain('inventory.lock');
      expect(result.sideEffects).toContain('notification.send');

      expect(eventEmitter.emitAsync).toHaveBeenCalledWith(
        'order.status.changed',
        expect.objectContaining({
          orderId: 'test-order-id',
          fromStatus: OrderStatus.PENDING,
          toStatus: OrderStatus.CONFIRMED,
          context,
        })
      );
    });

    it('should throw error for invalid transition', async () => {
      const context = {
        orderId: 'test-order-id',
        userId: 'test-user-id',
        reason: 'Invalid transition',
      };

      await expect(
        service.executeTransition(OrderStatus.PENDING, OrderStatus.SHIPPED, context)
      ).rejects.toThrow('Invalid state transition from pending to shipped');
    });
  });

  describe('utility methods', () => {
    it('should provide correct status descriptions', () => {
      expect(service.getStatusDescription(OrderStatus.PENDING)).toBe('待确认');
      expect(service.getStatusDescription(OrderStatus.CONFIRMED)).toBe('已确认');
      expect(service.getStatusDescription(OrderStatus.DELIVERED)).toBe('已交付');
    });

    it('should identify final states correctly', () => {
      expect(service.isFinalState(OrderStatus.CANCELLED)).toBe(true);
      expect(service.isFinalState(OrderStatus.REFUNDED)).toBe(true);
      expect(service.isFinalState(OrderStatus.DELIVERED)).toBe(true);
      expect(service.isFinalState(OrderStatus.PENDING)).toBe(false);
      expect(service.isFinalState(OrderStatus.PROCESSING)).toBe(false);
    });

    it('should identify cancellable states correctly', () => {
      expect(service.canCancel(OrderStatus.PENDING)).toBe(true);
      expect(service.canCancel(OrderStatus.CONFIRMED)).toBe(true);
      expect(service.canCancel(OrderStatus.PROCESSING)).toBe(true);
      expect(service.canCancel(OrderStatus.SHIPPED)).toBe(true);
      expect(service.canCancel(OrderStatus.DELIVERED)).toBe(false);
      expect(service.canCancel(OrderStatus.CANCELLED)).toBe(false);
      expect(service.canCancel(OrderStatus.REFUNDED)).toBe(false);
    });

    it('should identify refundable states correctly', () => {
      expect(service.canRefund(OrderStatus.DELIVERED)).toBe(true);
      expect(service.canRefund(OrderStatus.PENDING)).toBe(false);
      expect(service.canRefund(OrderStatus.CONFIRMED)).toBe(false);
      expect(service.canRefund(OrderStatus.CANCELLED)).toBe(false);
    });
  });
});
