# Keycloak 身份管理 (keycloak-identity)

## 职责
- OIDC 提供者、会话与令牌、RBAC

## 最小化配置
- Realm: payment-platform
- Clients: payment-api, web-frontend（机密/公用按需）
- Roles: admin, user
- 安全：Brute Force 防护、TLS、Cookie 安全属性

## 运维
- Realm 导入/导出流程
- 变更审核与回滚
- 监控：可用性/认证失败率/延迟

