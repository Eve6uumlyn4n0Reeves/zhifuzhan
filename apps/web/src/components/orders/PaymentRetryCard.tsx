'use client';

import { useQuery } from '@tanstack/react-query';
import api from '@/lib/apiClient';
import { useTranslations } from 'next-intl';
import { toast } from 'react-hot-toast';
import { useState } from 'react';

async function fetchFailedPayments(orderId: string) {
  const res = await api.get(`/orders/${orderId}/payments?status=failed`);
  return res.data?.data || [];
}

export default function PaymentRetryCard({ orderId }: { orderId: string }) {
  const t = useTranslations();
  const [retrying, setRetrying] = useState<string | null>(null);
  
  const { data: failedPayments, refetch } = useQuery({
    queryKey: ['failed-payments', orderId],
    queryFn: () => fetchFailedPayments(orderId),
    enabled: !!orderId
  });

  const handleRetry = async (paymentId: string, originalMethod: string) => {
    setRetrying(paymentId);
    try {
      const res = await api.post(`/payments/${paymentId}/retry`, {
        paymentMethod: originalMethod,
        returnUrl: `${window.location.origin}/payments/result?orderId=${orderId}`,
      });
      
      const data = res.data?.data;
      if (data?.paymentUrl) {
        if (data.qrCode) {
          // 可以在这里显示二维码
        }
        window.open(data.paymentUrl, '_blank');
        toast.success('支付重试已发起');
        refetch();
      }
    } catch (e: any) {
      const { mapApiError } = await import('@/lib/errors');
      toast.error(mapApiError(e));
    } finally {
      setRetrying(null);
    }
  };

  if (!failedPayments || failedPayments.length === 0) {
    return null;
  }

  return (
    <div className="bg-yellow-50 border border-yellow-200 rounded shadow p-4">
      <h2 className="text-lg font-medium mb-3 text-yellow-800">支付重试</h2>
      <p className="text-sm text-yellow-700 mb-4">
        检测到失败的支付记录，您可以重新发起支付
      </p>
      
      <div className="space-y-3">
        {failedPayments.map((payment: any) => (
          <div key={payment.id} className="bg-white rounded border p-3">
            <div className="flex justify-between items-start mb-2">
              <div className="text-sm">
                <div className="font-medium">{payment.provider}</div>
                <div className="text-gray-500">￥{(payment.amount/100).toFixed(2)}</div>
                <div className="text-xs text-gray-400">
                  失败时间: {new Date(payment.updatedAt).toLocaleString()}
                </div>
              </div>
              <button
                className="btn-primary text-xs"
                disabled={retrying === payment.id}
                onClick={() => handleRetry(payment.id, payment.provider)}
              >
                {retrying === payment.id ? '重试中...' : '重新支付'}
              </button>
            </div>
            {payment.failureReason && (
              <div className="text-xs text-red-600 bg-red-50 p-2 rounded">
                失败原因: {payment.failureReason}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
