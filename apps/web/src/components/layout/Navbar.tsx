'use client';

import Link from 'next/link';
import { useAuth } from '@/components/providers/AuthProvider';
import { useTranslations } from 'next-intl';
import { useI18nLocale } from '@/components/providers/I18nProvider';
import { useRouter } from 'next/navigation';

export default function Navbar() {
  const t = useTranslations();
  const { locale, setLocale } = useI18nLocale();
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  return (
    <nav className="bg-white border-b sticky top-0 z-40">
      <div className="container mx-auto px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/" className="font-semibold">{t('nav.home')}</Link>
          <Link href="/orders" className="text-sm text-gray-600 hover:text-gray-900">{t('nav.orders')}</Link>
          <Link href="/payments" className="text-sm text-gray-600 hover:text-gray-900">{t('nav.payments')}</Link>
        </div>
        <div className="flex items-center gap-3">
          <select
            className="border rounded px-2 py-1 text-xs text-gray-700"
            value={locale}
            onChange={(e) => setLocale(e.target.value as any)}
          >
            <option value="zh-CN">中文</option>
            <option value="en-US">English</option>
          </select>
          {loading ? (
            <span className="text-sm text-gray-500">{t('common.loading')}</span>
          ) : user ? (
            <div className="flex items-center gap-3">
              <Link href="/me" className="text-sm">{user.username || user.email || t('nav.me')}</Link>
              <button className="btn-secondary text-xs" onClick={logout}>{t('nav.logout')}</button>
            </div>
          ) : (
            <Link href="/login" className="btn-primary text-xs">{t('nav.login')}</Link>
          )}
        </div>
      </div>
    </nav>
  );
}

