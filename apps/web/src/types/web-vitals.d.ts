declare module 'web-vitals' {
  export function onCLS(cb: (metric: any) => void): void;
  export function onFID(cb: (metric: any) => void): void;
  export function onLCP(cb: (metric: any) => void): void;
}

