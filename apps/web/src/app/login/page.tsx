'use client';

import { useState } from 'react';
import api from '@/lib/apiClient';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { useTranslations } from 'next-intl';

export default function LoginPage() {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') || '/';
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    try {
      // 获取 OIDC 配置并重定向到授权页（占位流程）
      const res = await api.get('/auth/oidc/config', { params: { next } });
      const { authorizationUrl } = res.data?.data || {};
      if (authorizationUrl) {
        // 附带 next，便于回跳
        const url = new URL(authorizationUrl);
        url.searchParams.set('state', encodeURIComponent(next));
        window.location.href = url.toString();
        return;
      }
      toast.error('OIDC 配置缺失');
    } catch (e: any) {
      const { mapApiError } = await import('@/lib/errors');
      toast.error(mapApiError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="bg-white p-8 rounded shadow w-full max-w-sm text-center space-y-6">
        <h1 className="text-2xl font-semibold">{t('login.title')}</h1>
        <button onClick={handleLogin} className="btn-primary w-full" disabled={loading}>
          {loading ? t('login.redirecting') : t('login.btn')}
        </button>
      </div>
    </div>
  );
}

