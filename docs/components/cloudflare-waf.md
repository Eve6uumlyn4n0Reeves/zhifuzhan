# Cloudflare WAF 与 CDN (cloudflare-waf)

## 职责
- DDoS 防护、Bot 管理、WAF 规则
- 边缘缓存与性能加速

## 最小化配置要点
- WAF 规则集：OWASP 基线 + 自定义路径规则（/api/* 严格）
- 速率限制：IP/User-Agent/Token 分层
- 安全：TLS1.3、HSTS、最低加密套件

## 运营建议
- 观察模式 → 严格模式的渐进式启用
- 对误拦截提供白名单与例外列表（变更需审计）
- 接入日志到 SIEM/可观测性栈

