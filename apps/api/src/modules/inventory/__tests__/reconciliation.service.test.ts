import { Test, TestingModule } from '@nestjs/testing';
import { ReconciliationService } from '../services/reconciliation.service';
import { DATABASE_CONNECTION } from '../../database/database.module';

describe('ReconciliationService', () => {
  let service: ReconciliationService;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      select: jest.fn(),
      update: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReconciliationService,
        {
          provide: DATABASE_CONNECTION,
          useValue: mockDb,
        },
      ],
    }).compile();

    service = module.get<ReconciliationService>(ReconciliationService);
  });

  describe('reconcileInventoryItem', () => {
    it('should detect quantity discrepancy', async () => {
      const mockInventoryItem = {
        id: 'inventory-1',
        productId: 'product-1',
        variantId: null,
        totalQuantity: 100,
        availableQuantity: 50,
        reservedQuantity: 30,
        allocatedQuantity: 15, // Total should be 95, but recorded as 100
      };

      // Mock inventory item query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockInventoryItem]),
        }),
      });

      // Mock active reservations query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '30' }]),
        }),
      });

      // Mock allocated in orders query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '15' }]),
        }),
      });

      // Mock available codes query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 0 }]),
        }),
      });

      const discrepancies = await service.reconcileInventoryItem('inventory-1', false);

      expect(discrepancies).toHaveLength(1);
      expect(discrepancies[0].type).toBe('quantity');
      expect(discrepancies[0].expected).toBe(95); // 50 + 30 + 15
      expect(discrepancies[0].actual).toBe(100);
      expect(discrepancies[0].difference).toBe(-5);
    });

    it('should detect reservation discrepancy', async () => {
      const mockInventoryItem = {
        id: 'inventory-1',
        productId: 'product-1',
        variantId: null,
        totalQuantity: 100,
        availableQuantity: 50,
        reservedQuantity: 30, // Recorded as 30
        allocatedQuantity: 20,
      };

      // Mock inventory item query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockInventoryItem]),
        }),
      });

      // Mock active reservations query - actual is 25
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '25' }]),
        }),
      });

      // Mock allocated in orders query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '20' }]),
        }),
      });

      // Mock available codes query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 0 }]),
        }),
      });

      const discrepancies = await service.reconcileInventoryItem('inventory-1', false);

      expect(discrepancies).toHaveLength(2); // Quantity and reservation discrepancies
      
      const reservationDiscrepancy = discrepancies.find(d => d.type === 'reservation');
      expect(reservationDiscrepancy).toBeDefined();
      expect(reservationDiscrepancy!.expected).toBe(25);
      expect(reservationDiscrepancy!.actual).toBe(30);
      expect(reservationDiscrepancy!.difference).toBe(-5);
    });

    it('should detect allocation discrepancy', async () => {
      const mockInventoryItem = {
        id: 'inventory-1',
        productId: 'product-1',
        variantId: null,
        totalQuantity: 100,
        availableQuantity: 50,
        reservedQuantity: 30,
        allocatedQuantity: 20, // Recorded as 20
      };

      // Mock inventory item query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockInventoryItem]),
        }),
      });

      // Mock active reservations query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '30' }]),
        }),
      });

      // Mock allocated in orders query - actual is 25
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '25' }]),
        }),
      });

      // Mock available codes query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 0 }]),
        }),
      });

      const discrepancies = await service.reconcileInventoryItem('inventory-1', false);

      expect(discrepancies).toHaveLength(2); // Quantity and allocation discrepancies
      
      const allocationDiscrepancy = discrepancies.find(d => d.type === 'allocation');
      expect(allocationDiscrepancy).toBeDefined();
      expect(allocationDiscrepancy!.expected).toBe(25);
      expect(allocationDiscrepancy!.actual).toBe(20);
      expect(allocationDiscrepancy!.difference).toBe(5);
    });

    it('should detect code pool discrepancy', async () => {
      const mockInventoryItem = {
        id: 'inventory-1',
        productId: 'product-1',
        variantId: null,
        totalQuantity: 100,
        availableQuantity: 50, // Recorded as 50
        reservedQuantity: 30,
        allocatedQuantity: 20,
      };

      // Mock inventory item query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockInventoryItem]),
        }),
      });

      // Mock active reservations query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '30' }]),
        }),
      });

      // Mock allocated in orders query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '20' }]),
        }),
      });

      // Mock available codes query - actual is 45
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 45 }]),
        }),
      });

      const discrepancies = await service.reconcileInventoryItem('inventory-1', false);

      const codePoolDiscrepancy = discrepancies.find(d => d.type === 'code_pool');
      expect(codePoolDiscrepancy).toBeDefined();
      expect(codePoolDiscrepancy!.expected).toBe(45);
      expect(codePoolDiscrepancy!.actual).toBe(50);
      expect(codePoolDiscrepancy!.difference).toBe(-5);
    });

    it('should auto-fix discrepancies when enabled', async () => {
      const mockInventoryItem = {
        id: 'inventory-1',
        productId: 'product-1',
        variantId: null,
        totalQuantity: 100,
        availableQuantity: 50,
        reservedQuantity: 30,
        allocatedQuantity: 15,
      };

      // Mock inventory item query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockInventoryItem]),
        }),
      });

      // Mock active reservations query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '30' }]),
        }),
      });

      // Mock allocated in orders query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '15' }]),
        }),
      });

      // Mock available codes query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 0 }]),
        }),
      });

      // Mock update query
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      });

      const discrepancies = await service.reconcileInventoryItem('inventory-1', true);

      expect(discrepancies).toHaveLength(1);
      expect(mockDb.update).toHaveBeenCalled(); // Auto-fix should trigger update
    });
  });

  describe('reconcileAll', () => {
    it('should reconcile all inventory items', async () => {
      const mockInventoryItems = [
        { id: 'inventory-1', productId: 'product-1' },
        { id: 'inventory-2', productId: 'product-2' },
      ];

      // Mock inventory items query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockResolvedValue(mockInventoryItems),
      });

      // Mock reconcileInventoryItem calls
      jest.spyOn(service, 'reconcileInventoryItem')
        .mockResolvedValueOnce([]) // No discrepancies for first item
        .mockResolvedValueOnce([{ // One discrepancy for second item
          inventoryItemId: 'inventory-2',
          productId: 'product-2',
          type: 'quantity',
          expected: 100,
          actual: 95,
          difference: 5,
          severity: 'medium',
          description: 'Test discrepancy',
          suggestedAction: 'Fix it',
        }]);

      const report = await service.reconcileAll(false);

      expect(report.totalItemsChecked).toBe(2);
      expect(report.discrepanciesFound).toBe(1);
      expect(report.summary.quantityDiscrepancies).toBe(1);
      expect(service.reconcileInventoryItem).toHaveBeenCalledTimes(2);
    });
  });

  describe('generateReportSummary', () => {
    it('should generate correct report summary', () => {
      const mockReport = {
        timestamp: new Date('2023-01-01T00:00:00Z'),
        totalItemsChecked: 100,
        discrepanciesFound: 5,
        discrepancies: [],
        summary: {
          quantityDiscrepancies: 2,
          reservationDiscrepancies: 1,
          allocationDiscrepancies: 1,
          codePoolDiscrepancies: 1,
        },
        autoFixedCount: 3,
        manualFixRequired: 2,
      };

      const summary = service.generateReportSummary(mockReport);

      expect(summary).toContain('Total Items Checked: 100');
      expect(summary).toContain('Discrepancies Found: 5');
      expect(summary).toContain('Quantity Issues: 2');
      expect(summary).toContain('Auto-Fixed: 3');
      expect(summary).toContain('Manual Fix Required: 2');
    });

    it('should show success message when no discrepancies', () => {
      const mockReport = {
        timestamp: new Date(),
        totalItemsChecked: 50,
        discrepanciesFound: 0,
        discrepancies: [],
        summary: {
          quantityDiscrepancies: 0,
          reservationDiscrepancies: 0,
          allocationDiscrepancies: 0,
          codePoolDiscrepancies: 0,
        },
        autoFixedCount: 0,
        manualFixRequired: 0,
      };

      const summary = service.generateReportSummary(mockReport);

      expect(summary).toContain('✅ All inventory items are in sync!');
    });
  });
});
