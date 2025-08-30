'use client';

import { useAuth } from '@/components/providers/AuthProvider';
import Protected from '@/components/auth/Protected';

function MeInner() {
  const { user, loading, refresh } = useAuth();
  if (loading) return <div>加载中...</div>;
  if (!user) return null;
  return (
    <div className="bg-white rounded shadow p-4">
      <pre className="text-sm whitespace-pre-wrap">{JSON.stringify(user, null, 2)}</pre>
      <button className="btn-secondary mt-4" onClick={refresh}>刷新</button>
    </div>
  );
}

export default function Page() {
  return (
    <div className="container mx-auto px-4 py-6">
      <h1 className="text-2xl font-semibold mb-4">我的信息</h1>
      <Protected>
        <MeInner />
      </Protected>
    </div>
  );
}

