'use client';
import Protected from '@/components/auth/Protected';


import { useQuery } from '@tanstack/react-query';
import api from '@/lib/apiClient';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, useMemo } from 'react';
import OrderFilters from '@/components/orders/OrderFilters';
import Pagination from '@/components/ui/Pagination';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import ErrorBanner from '@/components/ui/ErrorBanner';
import EmptyState from '@/components/ui/EmptyState';

type OrdersResponse = { items: any[]; total: number; page: number; totalPages: number };

async function fetchOrders(params: { page?: number; limit?: number; search?: string; status?: string } = {}): Promise<OrdersResponse> {
  const searchParams = new URLSearchParams();
  if (params.page) searchParams.set('page', params.page.toString());
  if (params.limit) searchParams.set('limit', params.limit.toString());
  if (params.search) searchParams.set('search', params.search);
  if (params.status) searchParams.set('status', params.status);

  const res = await api.get(`/orders?${searchParams.toString()}`);
  return res.data?.data || { items: [], total: 0, page: 1, totalPages: 1 };
}

function OrdersPage() {
  const t = useTranslations();
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const itemsPerPage = 10;

  const queryParams = useMemo(() => ({
    page: currentPage,
    limit: itemsPerPage,
    search: searchTerm.trim() || undefined,
    status: statusFilter || undefined,
  }), [currentPage, searchTerm, statusFilter]);

  const handleReset = () => {
    setSearchTerm('');
    setStatusFilter('');
    setCurrentPage(1);
  };

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">{t('orders.list.title')}</h1>
        <Link className="btn-primary" href="/orders/new">{t('orders.new.title')}</Link>
      </div>

      <OrderFilters
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        onReset={handleReset}
      />

      <OrdersList queryParams={queryParams} onPageChange={setCurrentPage} />
    </div>
  );
}

function OrdersList({ queryParams, onPageChange }: { queryParams: any; onPageChange: (page: number) => void }) {
  const t = useTranslations();
  const { data, isLoading, error } = useQuery<OrdersResponse>({
    queryKey: ['orders', queryParams],
    queryFn: () => fetchOrders(queryParams),
  });

  if (isLoading) return <div className="p-6"><LoadingSpinner /></div>;
  if (error) return <div className="p-6"><ErrorBanner message={t('common.error')} /></div>;
  if (!data?.items || data.items.length === 0) return <EmptyState title={t('orders.empty')} />;

  return (
    <>
      <div className="overflow-x-auto bg-white rounded shadow">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t('orders.labels.orderNo')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t('orders.labels.status')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t('orders.labels.amount')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">创建时间</th>
              <th className="px-6 py-3" />
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {data.items.map((o: any) => (
              <tr key={o.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap font-mono text-sm">{o.orderNo}</td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                    o.status === 'completed' ? 'bg-green-100 text-green-800' :
                    o.status === 'paid' ? 'bg-blue-100 text-blue-800' :
                    o.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                    o.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {o.status}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm">￥{(o.totalAmount/100).toFixed(2)}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {new Date(o.createdAt).toLocaleDateString()}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                  <Link href={`/orders/${o.id}`} className="btn-secondary text-xs">{t('btn.viewDetails')}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Pagination
        currentPage={data.page}
        totalPages={data.totalPages}
        totalItems={data.total}
        itemsPerPage={queryParams.limit}
        onPageChange={onPageChange}
      />
    </>
  );

}

export default function Page() {
  return (
    <Protected>
      <OrdersPage />
    </Protected>
  );
}
