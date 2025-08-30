export interface ApiResponse<T> { success: boolean; data: T; meta?: any }

export interface OrderItem {
  skuId: string;
  quantity: number;
  unitPrice?: number;
  totalPrice?: number;
}

export interface Order {
  id: string;
  orderNo: string;
  userId: string;
  status: string;
  totalAmount: number;
  currency: string;
  items: OrderItem[];
  createdAt: string;
}

export interface CreateOrderRequest {
  items: Array<{ skuId: string; quantity: number; customization?: Record<string, any> }>
  couponCode?: string;
  notes?: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  provider: string;
  status: 'pending' | 'success' | 'failed' | 'cancelled';
  amount: number;
  currency: string;
  createdAt: string;
}

