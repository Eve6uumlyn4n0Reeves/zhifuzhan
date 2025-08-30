'use client';

import { useAuth } from '@/components/providers/AuthProvider';
import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';

export default function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      const next = encodeURIComponent(pathname || '/');
      router.replace(`/login?next=${next}`);
    }
  }, [loading, user, router, pathname]);

  if (loading) return <div className="p-6">加载中...</div>;
  if (!user) return null;

  return <>{children}</>;
}

