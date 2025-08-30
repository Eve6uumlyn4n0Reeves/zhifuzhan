'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/apiClient';
import { useParams } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import Protected from '@/components/auth/Protected';
import { useTranslations } from 'next-intl';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import PaymentHistory from '@/components/orders/PaymentHistory';
import PaymentRetryCard from '@/components/orders/PaymentRetryCard';


async function fetchOrder(id: string) {
  const res = await api.get(`/orders/${id}`);
  return res.data?.data;
}

export default function Page() {
  return (
    <Protected>
      <OrderDetailInner />
    </Protected>
  );
}

function OrderDetailInner() {
  const params = useParams();
  const id = params?.id as string;
  const t = useTranslations();
  const queryClient = useQueryClient();
  const { confirm, ConfirmComponent } = useConfirm();
  const { data, isLoading, error } = useQuery({ queryKey: ['order', id], queryFn: () => fetchOrder(id), enabled: !!id });

  if (!id) return null;
  if (isLoading) return <div className="p-6"><span className="inline-flex"><span className="sr-only">加载中</span></span></div>;
  if (error) return <div className="p-6 text-red-600">加载失败</div>;

  return (
    <div className="container mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t('orders.detail.title')}</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded shadow p-4">
          <h2 className="text-lg font-medium mb-3">{t('orders.detail.basicInfo')}</h2>
          <div className="space-y-2 text-sm">
            <div><span className="text-gray-500">{t('orders.labels.orderNo')}：</span><span className="font-mono">{data.orderNo}</span></div>
            <div><span className="text-gray-500">{t('orders.labels.status')}：</span>{data.status}</div>
            <div><span className="text-gray-500">{t('orders.labels.amount')}：</span>￥{(data.totalAmount/100).toFixed(2)}</div>
          </div>
        </div>

        <div className="bg-white rounded shadow p-4">
          <h2 className="text-lg font-medium mb-3">{t('orders.detail.items')}</h2>
          <ul className="divide-y">
            {data.items?.map((it: any) => (
              <li key={it.skuId} className="py-2 flex justify-between text-sm">
                <span className="font-mono">{it.skuId}</span>
                <span>x{it.quantity}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="btn-secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(data.orderNo);
                const { useTranslations } = await import('next-intl');
                toast.success('订单号已复制');
              } catch {}
            }}
          >
            复制单号
          </button>
          <button
            className="btn-outline"
            onClick={() => queryClient.invalidateQueries({ queryKey: ['order', id] })}
          >
            刷新
          </button>
          {data.status === 'pending' && (
            <button
              className="btn-danger"
              onClick={() => confirm({
                title: '取消订单',
                message: `确定要取消订单 ${data.orderNo} 吗？此操作不可撤销。`,
                variant: 'danger',
                onConfirm: async () => {
                  try {
                    await api.post(`/orders/${id}/cancel`);
                    toast.success(t('toast.order.cancelled'));
                    queryClient.invalidateQueries({ queryKey: ['order', id] });
                  } catch (e: any) {
                    const { mapApiError } = await import('@/lib/errors');
                    toast.error(mapApiError(e));
                  }
                }
              })}
            >
              取消订单
            </button>
          )}
        </div>


        {/* 支付记录 */}
        <PaymentHistory orderId={data.id} />

        {/* 创建支付 */}
        <CreatePaymentCard orderId={data.id} amount={data.totalAmount} status={data.status} />

        {/* 支付重试 */}
        {(data.status === 'pending' || data.status === 'payment_failed') && (
          <PaymentRetryCard orderId={data.id} />
        )}
      </div>
      <ConfirmComponent />
    </div>
  );
}

function CreatePaymentCard({ orderId, amount, status }: { orderId: string; amount: number; status: string }) {
  const router = useRouter();
  const [method, setMethod] = React.useState<'ltzf_alipay' | 'ltzf_wechat'>('ltzf_alipay');
  const [loading, setLoading] = React.useState(false);
  const [qr, setQr] = React.useState<string | null>(null);
  const [polling, setPolling] = React.useState(false);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const startPolling = () => {
    if (pollRef.current) return;
    setPolling(true);
    pollRef.current = setInterval(async () => {
      try {
        const res = await api.get(`/orders/${orderId}`);
        const o = res.data?.data;
        if (o?.status && ['paid','processing','delivered','completed'].includes(o.status)) {
          clearInterval(pollRef.current!);
          pollRef.current = null;
          setPolling(false);
          toast.success('支付成功，订单已更新');
          router.push(`/orders/${orderId}`);
        }
      } catch {}
    }, 3000);
  };

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const handleCreate = async () => {
    setLoading(true);
    setQr(null);
    try {
      const res = await api.post('/payments/create', {
        orderId,
        paymentMethod: method,
        returnUrl: `${window.location.origin}/payments/result?orderId=${orderId}`,
        notifyUrl: undefined,
      }, { headers: { 'Idempotency-Key': `pay_${Date.now()}` }});
      const data = res.data?.data;
      if (data?.paymentUrl) {
        // 优先打开支付链接；若有二维码则显示
        if (data.qrCode) setQr(data.qrCode);
        window.open(data.paymentUrl, '_blank');
        // 开始轮询订单状态
        startPolling();
      }
    } catch (e: any) {
      const { mapApiError } = await import('@/lib/errors');
      toast.error(mapApiError(e));
    } finally {
      setLoading(false);
    }
  };

  const t = useTranslations();
  return (
    <div className="bg-white rounded shadow p-4">
      <h2 className="text-lg font-medium mb-3">{t('payments.create.title')}</h2>
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2">
            <input type="radio" name="method" checked={method==='ltzf_alipay'} onChange={() => setMethod('ltzf_alipay')} />
            {t('payments.create.alipay')}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="method" checked={method==='ltzf_wechat'} onChange={() => setMethod('ltzf_wechat')} />
            {t('payments.create.wechat')}
          </label>
        </div>
        <div className="text-sm text-gray-600">{t('payments.create.amount')}：￥{(amount/100).toFixed(2)}</div>
        <div className="flex items-center gap-3">
          <button onClick={handleCreate} className="btn-primary" disabled={loading || status !== 'pending'}>
            {loading ? t('btn.creating') : (status !== 'pending' ? t('payments.create.disabled') : t('btn.payNow'))}
          </button>
        </div>
        {qr && (
          <div className="pt-2">
            <img src={qr} alt="支付二维码" className="max-w-xs" />
          </div>
        )}
      </div>
    </div>
  );
}

