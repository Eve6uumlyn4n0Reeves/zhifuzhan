'use client';
/// <reference path="../../types/web-vitals.d.ts" />



import { useEffect } from 'react';

export default function WebVitals() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 动态导入 web-vitals 以减小初始包
    import('web-vitals').then(({ onCLS, onFID, onLCP }) => {
      const report = (metric: any) => {
        try {
          navigator.sendBeacon('/api/metrics/web-vitals', JSON.stringify({
            name: metric.name,
            value: metric.value,
            id: metric.id,
            navigationType: (performance?.getEntriesByType?.('navigation')?.[0] as any)?.type,
            ts: Date.now(),
          }));
        } catch {}
      };
      onCLS(report);
      onFID(report);
      onLCP(report);
    });
  }, []);

  return null;
}

