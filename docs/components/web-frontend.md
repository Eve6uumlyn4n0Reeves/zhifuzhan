# Web 前端 (web-frontend)

## 技术栈
- Next.js 14（App Router） + React 18
- Tailwind + shadcn/ui + Radix
- TanStack Query + RHF + Zod

## 约定
- /app 下 RSC 为主，客户端组件最小化
- API 调用通过 /lib/apiClient（带请求ID、错误上报）
- i18n: next-intl

## 可观测性
- 前端指标：LCP、FID、CLS（Web Vitals 上报到后端）
- 日志与错误：Sentry/自建 endpoint

## 安全
- 同源策略、CSP、CSRF 协同后端
- 机密数据禁止进入客户端包

