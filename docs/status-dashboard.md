# 项目状态仪表盘 (Status Dashboard)

> 目标：集中展示项目当前状态（完成度、质量、SLO、里程碑、风险与下一步）。本页需在每次发布或重要合并后更新“最后更新时间”。

## 概览
- 最后更新时间：2025-08-20
- 对应代码版本/Tag：TBD
- 负责人：技术架构团队

### 完成度速览（红/黄/绿）
- 核心链路（认证→下单→支付→交付）：黄
- 组件文档完整度：黄（部分占位）
- CI/质量门禁：黄（需公开覆盖率/扫描报告）
- SLO 达成情况：灰（需接入实际观测数据）
- 多环境就绪度：黄（需补环境矩阵）

## 组件完成度（节选）
- API Backend：绿（文档完整、端点与基线明确）
- Auth Service：绿（流程/数据模型/安全策略详尽）
- Order Service：绿（状态机/副作用/测试策略齐备）
- Inventory Service：绿（锁定/对账/兑换码池详尽）
- Payment Service：黄（网关适配/回调/幂等已写，需沙箱/回放脚本说明聚合）
- Gateway (Nginx/Cloudflare/Rate Limiting)：红（文档占位）
- Web Frontend：红（文档占位）
- Worker Service：红（文档占位）
- Infra (Keycloak/Monitoring/Backup)：黄（文档占位）

注：详细列表与链接见 docs/components/README.md

## CI/CD 与质量门禁
- 分支策略：TBD（main/dev/release/*）
- 自动化检查：
  - Lint：TBD
  - Type Check：TBD
  - Test：TBD（目标行覆盖≥80%）
  - SAST/DAST：TBD（工具与阈值）
  - 依赖漏洞扫描：TBD
- 最近一次流水线结果：TBD（构建编号/时间/链接）
- 契约测试（Pact）：TBD（最新报告链接）

## SLO/SLI 达成情况
- 目标基线：见根目录 slo.yaml
- 最近 7/30 天：TBD（可用性、p95 延迟、错误率、关键支付链路成功率）
- 错误预算燃尽：TBD（快/慢速燃尽规则）
- 仪表盘链接：TBD（Grafana/日志/追踪）

## 多环境就绪度矩阵
| 环境 | 域名/入口 | API 健康 | Keycloak | DB/Redis | 监控 | 备注 |
|---|---|---|---|---|---|---|
| Dev | TBD | TBD | TBD | TBD | TBD | |
| Staging | TBD | TBD | TBD | TBD | TBD | |
| Prod | TBD | TBD | TBD | TBD | TBD | |

## 里程碑进度（对齐 milestones.md）
- MVP：进行中（目标：完成核心闭环；退出标准：p95<200ms、错误率<0.5% 等）
- Scale：未开始
- Microservices：未开始

## 风险与阻塞（Top 5）
1. 组件文档占位未填影响交付与运维（负责人：TBD；ETA：TBD）
2. CI/CD 与质量阈值未固化（负责人：TBD；ETA：TBD）
3. 可观测性数据未接入仪表盘（负责人：TBD；ETA：TBD）
4. 支付沙箱与回放脚本未对外统一说明（负责人：TBD；ETA：TBD）
5. 数据迁移与回滚流程未沉淀（负责人：TBD；ETA：TBD）

## 下一步行动（2 周内）
- 补齐组件文档（Gateway/Web/Worker/Infra）骨架并指定Owner
- 落地 CI 阶段质量门槛：型检+Lint+覆盖率≥80%+依赖扫描
- 导入观测数据到仪表盘（可用性、p95、错误率、支付成功率）
- 整理第三方集成落地页与脚本（docs/third-party-integrations.md）
- 新增 CHANGELOG.md 并启用语义化版本标注

