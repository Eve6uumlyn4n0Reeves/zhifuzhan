'use client';

import { useQuery } from '@tanstack/react-query';
import api from '@/lib/apiClient';
import { useTranslations } from 'next-intl';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import ErrorBanner from '@/components/ui/ErrorBanner';
import EmptyState from '@/components/ui/EmptyState';

async function fetchOrderPayments(orderId: string) {
  const res = await api.get(`/orders/${orderId}/payments`);
  return res.data?.data || [];
}

export default function PaymentHistory({ orderId }: { orderId: string }) {
  const t = useTranslations();
  const { data, isLoading, error } = useQuery({
    queryKey: ['order-payments', orderId],
    queryFn: () => fetchOrderPayments(orderId),
    enabled: !!orderId
  });

  if (isLoading) return <div className="p-4"><LoadingSpinner /></div>;
  if (error) return <div className="p-4"><ErrorBanner message={t('common.error')} /></div>;
  if (!data || data.length === 0) return <EmptyState title="暂无支付记录" />;

  return (
    <div className="bg-white rounded shadow p-4">
      <h2 className="text-lg font-medium mb-3">支付记录</h2>
      <div className="space-y-3">
        {data.map((payment: any) => (
          <div key={payment.id} className="border rounded p-3 text-sm">
            <div className="flex justify-between items-start mb-2">
              <span className="font-mono text-xs text-gray-500">{payment.id}</span>
              <span className={`px-2 py-1 rounded text-xs ${
                payment.status === 'success' ? 'bg-green-100 text-green-800' :
                payment.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                'bg-red-100 text-red-800'
              }`}>
                {payment.status}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{payment.provider}</span>
              <span>￥{(payment.amount/100).toFixed(2)}</span>
            </div>
            <div className="text-xs text-gray-500 mt-1">
              {new Date(payment.createdAt).toLocaleString()}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
