'use client';

import { useQuery } from '@tanstack/react-query';
import api from '@/lib/apiClient';
import { useTranslations } from 'next-intl';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import ErrorBanner from '@/components/ui/ErrorBanner';

export interface OrderEstimateProps {
  items: Array<{ skuId: string; quantity: number }>;
  couponCode?: string | undefined;
}

async function fetchOrderEstimate(items: any[], couponCode?: string) {
  const res = await api.post('/orders/estimate', {
    items,
    couponCode: couponCode || undefined,
  });
  return res.data?.data;
}

export default function OrderEstimate({ items, couponCode }: OrderEstimateProps) {
  const t = useTranslations();

  const { data, isLoading, error } = useQuery({
    queryKey: ['order-estimate', items, couponCode],
    queryFn: () => fetchOrderEstimate(items, couponCode),
    enabled: items.length > 0 && items.every(item => item.skuId && item.quantity > 0),
    staleTime: 30000, // 30秒内不重新请求
  });

  if (!items.length || items.some(item => !item.skuId || item.quantity <= 0)) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="bg-blue-50 border border-blue-200 rounded p-4">
        <div className="flex items-center gap-2">
          <LoadingSpinner />
          <span className="text-sm text-blue-700">计算价格中...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded p-4">
        <ErrorBanner message="价格计算失败，请检查商品信息" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="bg-green-50 border border-green-200 rounded p-4">
      <h3 className="font-medium text-green-800 mb-3">价格预估</h3>

      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-600">商品小计:</span>
          <span>￥{(data.subtotal/100).toFixed(2)}</span>
        </div>

        {data.discount > 0 && (
          <div className="flex justify-between text-green-600">
            <span>优惠减免:</span>
            <span>-￥{(data.discount/100).toFixed(2)}</span>
          </div>
        )}

        {data.tax > 0 && (
          <div className="flex justify-between">
            <span className="text-gray-600">税费:</span>
            <span>￥{(data.tax/100).toFixed(2)}</span>
          </div>
        )}

        <hr className="border-green-200" />

        <div className="flex justify-between font-medium text-green-800">
          <span>预计总额:</span>
          <span>￥{(data.total/100).toFixed(2)}</span>
        </div>
      </div>

      {data.warnings && data.warnings.length > 0 && (
        <div className="mt-3 p-2 bg-yellow-100 border border-yellow-300 rounded text-xs">
          <div className="font-medium text-yellow-800 mb-1">注意事项:</div>
          <ul className="text-yellow-700 space-y-1">
            {data.warnings.map((warning: string, index: number) => (
              <li key={index}>• {warning}</li>
            ))}
          </ul>
        </div>
      )}

      {data.availableCoupons && data.availableCoupons.length > 0 && (
        <div className="mt-3 p-2 bg-blue-100 border border-blue-300 rounded text-xs">
          <div className="font-medium text-blue-800 mb-1">可用优惠券:</div>
          <div className="text-blue-700">
            {data.availableCoupons.map((coupon: any) => (
              <span key={coupon.code} className="inline-block mr-2 px-2 py-1 bg-blue-200 rounded">
                {coupon.code} (-￥{(coupon.discount/100).toFixed(2)})
              </span>
            ))}
          </div>
        </div>

      )}
    </div>
  );
}
