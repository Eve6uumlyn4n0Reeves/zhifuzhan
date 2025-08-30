'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

export default function PaymentResultPage() {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const orderId = params.get('orderId');

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="bg-white p-8 rounded shadow text-center space-y-4">
        <h1 className="text-2xl font-semibold">{t('payments.result.title')}</h1>
        <p className="text-gray-600">{t('payments.result.tip')}</p>
        <div className="pt-4">
          <button className="btn-primary" onClick={() => router.push(orderId ? `/orders/${orderId}` : '/')}>{t('btn.returnOrder')}</button>
        </div>
      </div>
    </div>
  );
}

