import { Test, TestingModule } from '@nestjs/testing';
import { InventoryLockService } from '../services/inventory-lock.service';
import { CodePoolService } from '../services/code-pool.service';
import { DATABASE_CONNECTION } from '../../database/database.module';

describe('InventoryLockService', () => {
  let service: InventoryLockService;
  let codePoolService: CodePoolService;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      transaction: jest.fn(),
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      for: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      returning: jest.fn(),
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventoryLockService,
        {
          provide: DATABASE_CONNECTION,
          useValue: mockDb,
        },
        {
          provide: CodePoolService,
          useValue: {
            getAvailableCodeCount: jest.fn(),
            allocateCodes: jest.fn(),
            releaseCodes: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<InventoryLockService>(InventoryLockService);
    codePoolService = module.get<CodePoolService>(CodePoolService);
  });

  describe('lockInventory', () => {
    it('should successfully lock inventory when sufficient stock available', async () => {
      const mockInventoryItem = {
        id: 'inventory-1',
        productId: 'product-1',
        variantId: null,
        availableQuantity: 10,
        reservedQuantity: 0,
      };

      const mockReservation = {
        id: 'reservation-1',
        inventoryItemId: 'inventory-1',
        productId: 'product-1',
        quantity: 5,
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        mockDb.returning.mockResolvedValueOnce([mockInventoryItem]);
        mockDb.returning.mockResolvedValueOnce([mockReservation]);
        return callback(mockDb);
      });

      jest.spyOn(codePoolService, 'getAvailableCodeCount').mockResolvedValue(0);

      const result = await service.lockInventory({
        productId: 'product-1',
        quantity: 5,
        purpose: 'order',
        referenceId: 'order-1',
      });

      expect(result.success).toBe(true);
      expect(result.lockedQuantity).toBe(5);
      expect(result.reservationId).toBe('reservation-1');
      expect(result.availableQuantity).toBe(5);
    });

    it('should fail to lock inventory when insufficient stock', async () => {
      const mockInventoryItem = {
        id: 'inventory-1',
        productId: 'product-1',
        variantId: null,
        availableQuantity: 2,
        reservedQuantity: 0,
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        mockDb.returning.mockResolvedValueOnce([mockInventoryItem]);
        return callback(mockDb);
      });

      jest.spyOn(codePoolService, 'getAvailableCodeCount').mockResolvedValue(0);

      const result = await service.lockInventory({
        productId: 'product-1',
        quantity: 5,
        purpose: 'order',
        referenceId: 'order-1',
      });

      expect(result.success).toBe(false);
      expect(result.lockedQuantity).toBe(0);
      expect(result.reason).toContain('Insufficient inventory');
    });

    it('should handle code pool products', async () => {
      const mockInventoryItem = {
        id: 'inventory-1',
        productId: 'product-1',
        variantId: null,
        availableQuantity: 10,
        reservedQuantity: 0,
      };

      const mockReservation = {
        id: 'reservation-1',
        inventoryItemId: 'inventory-1',
        productId: 'product-1',
        quantity: 3,
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        mockDb.returning.mockResolvedValueOnce([mockInventoryItem]);
        mockDb.returning.mockResolvedValueOnce([mockReservation]);
        return callback(mockDb);
      });

      jest.spyOn(codePoolService, 'getAvailableCodeCount').mockResolvedValue(5);
      jest.spyOn(codePoolService, 'allocateCodes').mockResolvedValue({
        success: true,
        allocatedCodes: ['CODE1', 'CODE2', 'CODE3'],
        failedCount: 0,
      });

      const result = await service.lockInventory({
        productId: 'product-1',
        quantity: 3,
        purpose: 'order',
        referenceId: 'order-1',
      });

      expect(result.success).toBe(true);
      expect(result.allocatedCodes).toEqual(['CODE1', 'CODE2', 'CODE3']);
      expect(codePoolService.allocateCodes).toHaveBeenCalledWith(
        'product-1',
        undefined,
        3,
        'order-1'
      );
    });

    it('should return inventory not found when product does not exist', async () => {
      mockDb.transaction.mockImplementation(async (callback) => {
        mockDb.returning.mockResolvedValueOnce([]);
        return callback(mockDb);
      });

      const result = await service.lockInventory({
        productId: 'nonexistent-product',
        quantity: 1,
        purpose: 'order',
        referenceId: 'order-1',
      });

      expect(result.success).toBe(false);
      expect(result.reason).toBe('Inventory item not found');
    });
  });

  describe('unlockInventory', () => {
    it('should successfully unlock inventory by reservation ID', async () => {
      const mockReservation = {
        id: 'reservation-1',
        inventoryItemId: 'inventory-1',
        productId: 'product-1',
        quantity: 5,
        status: 'active',
        referenceId: 'order-1',
      };

      const mockInventoryItem = {
        id: 'inventory-1',
        availableQuantity: 5,
        reservedQuantity: 5,
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        mockDb.returning.mockResolvedValueOnce([mockReservation]);
        mockDb.returning.mockResolvedValueOnce([mockInventoryItem]);
        return callback(mockDb);
      });

      jest.spyOn(codePoolService, 'releaseCodes').mockResolvedValue(5);

      const result = await service.unlockInventory({
        reservationId: 'reservation-1',
      });

      expect(result).toBe(true);
      expect(codePoolService.releaseCodes).toHaveBeenCalledWith('order-1');
    });

    it('should return false when no reservations found', async () => {
      mockDb.transaction.mockImplementation(async (callback) => {
        mockDb.returning.mockResolvedValueOnce([]);
        return callback(mockDb);
      });

      const result = await service.unlockInventory({
        reservationId: 'nonexistent-reservation',
      });

      expect(result).toBe(false);
    });
  });

  describe('confirmLock', () => {
    it('should successfully confirm lock and move from reserved to allocated', async () => {
      const mockReservation = {
        id: 'reservation-1',
        inventoryItemId: 'inventory-1',
        quantity: 5,
        status: 'active',
      };

      const mockInventoryItem = {
        id: 'inventory-1',
        reservedQuantity: 5,
        allocatedQuantity: 0,
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        mockDb.returning.mockResolvedValueOnce([mockReservation]);
        mockDb.returning.mockResolvedValueOnce([mockInventoryItem]);
        return callback(mockDb);
      });

      const result = await service.confirmLock('reservation-1');

      expect(result).toBe(true);
    });

    it('should return false when reservation is not active', async () => {
      const mockReservation = {
        id: 'reservation-1',
        inventoryItemId: 'inventory-1',
        quantity: 5,
        status: 'released',
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        mockDb.returning.mockResolvedValueOnce([mockReservation]);
        return callback(mockDb);
      });

      const result = await service.confirmLock('reservation-1');

      expect(result).toBe(false);
    });
  });
});
