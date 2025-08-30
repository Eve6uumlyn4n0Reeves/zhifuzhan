'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/apiClient';
import { toast } from 'react-hot-toast';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import ErrorBanner from '@/components/ui/ErrorBanner';

export default function OidcCallbackPage() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params.get('code');
  const state = params.get('state');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      if (!code) {
        setError('缺少授权码 code');
        return;
      }
      try {
        await api.post('/auth/oidc/callback', {
          code,
          state,
        });
        const next = state ? decodeURIComponent(state) : '/';
        toast.success('登录成功');
        router.replace(next || '/');
      } catch (e: any) {
        setError(e?.response?.data?.message || '登录失败');
      }
    };
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <div className="container mx-auto px-4 py-10 max-w-lg">
        <ErrorBanner message={error} />
        <div className="mt-4">
          <button className="btn-secondary" onClick={() => router.push('/login')}>返回登录</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <LoadingSpinner />
        <p className="text-sm text-gray-600 mt-3">正在完成登录，请稍候...</p>
      </div>
    </div>
  );
}

