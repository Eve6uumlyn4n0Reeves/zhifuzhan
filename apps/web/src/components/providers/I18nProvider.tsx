'use client';

import { NextIntlClientProvider } from 'next-intl';
import zhCN from '@/messages/zh-CN.json';
import enUS from '@/messages/en-US.json';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

type Locale = 'zh-CN' | 'en-US';

type I18nCtx = { locale: Locale; setLocale: (l: Locale) => void };
const Ctx = createContext<I18nCtx | null>(null);

function detectLocale(): Locale {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('locale');
    if (stored === 'en-US' || stored === 'zh-CN') return stored as Locale;
    const nav = navigator.language || 'zh-CN';
    return nav.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN';
  }
  return 'zh-CN';
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectLocale());

  useEffect(() => {
    // 同步到本地存储
    try { localStorage.setItem('locale', locale); } catch {}
  }, [locale]);

  const setLocale = (l: Locale) => setLocaleState(l);

  const messages = locale === 'en-US' ? (enUS as any) : (zhCN as any);
  const ctxValue = useMemo(() => ({ locale, setLocale }), [locale]);

  return (
    <Ctx.Provider value={ctxValue}>
      <NextIntlClientProvider locale={locale} messages={messages}>
        {children}
      </NextIntlClientProvider>
    </Ctx.Provider>
  );
}

export function useI18nLocale() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18nLocale must be used within I18nProvider');
  return ctx;
}

