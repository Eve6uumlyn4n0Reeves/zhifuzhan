'use client';
import Protected from '@/components/auth/Protected';


import { useQuery } from '@tanstack/react-query';
import api from '@/lib/apiClient';
import { useTranslations } from 'next-intl';

async function fetchPayments() {
  const res = await api.get('/payments');
  return res.data?.data || [];
}

function PaymentsPage() {
  const t = useTranslations();
  const { data, isLoading, error } = useQuery({ queryKey: ['payments'], queryFn: fetchPayments });

  return (
    <div className="container mx-auto px-4 py-6">
      <h1 className="text-2xl font-semibold mb-6">{t('payments.list.title')}</h1>
      {isLoading && <div className="p-6"><span className="inline-flex"><span className="sr-only">加载中</span></span></div>}
      {error && <div className="p-6 text-red-600">加载失败</div>}
      {!isLoading && !error && (
        <div className="overflow-x-auto bg-white rounded shadow">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">支付ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">订单ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">金额</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {data.map((p: any) => (
                <tr key={p.id}>
                  <td className="px-6 py-4 font-mono">{p.id}</td>
                  <td className="px-6 py-4 font-mono">{p.orderId}</td>
                  <td className="px-6 py-4">{p.status}</td>
                  <td className="px-6 py-4">￥{(p.amount/100).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Protected>
      <PaymentsPage />
    </Protected>
  );
}

