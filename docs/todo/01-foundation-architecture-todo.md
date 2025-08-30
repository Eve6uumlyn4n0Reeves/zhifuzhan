# 01 架构与原则 TODO（先做）

必须先读：
- docs/README.md
- docs/architecture-overview.md
- docs/security-architecture.md（仅“目标/原则”与SLO章节）

任务（顺序执行）：
1. 明确目标与范围
   - [x] 阅读 docs/README.md 的“版本与维护”“术语/SLO”要求
   - [x] 在 docs/adrs/ 下起草 ADR：系统目标与范围（输出：docs/adrs/ADR-001-system-goals-and-scope.md）
2. 技术栈与版本基线
   - [x] 阅读 docs/architecture-overview.md 的“技术栈规范/版本约束”
   - [x] 产出 versions.json（根目录），记录 Node/TS/Nest/Next/PG/Redis/Keycloak 版本
   - [x] 在 CI 加入版本探针（输出：.github/workflows/version-check.yml；并新增 .nvmrc 指定 Node 20）
3. 模块边界与Monorepo
   - [x] 阅读“模块架构/Monorepo结构/服务边界定义”
   - [x] 生成 apps/* 与 packages/* 初始结构草图（输出：docs/architecture-overview.md 已新增“附图（草案）”Mermaid 依赖关系图；参考 docs/monorepo-structure.md）
4. 核心非功能目标（SLO/SLI）
   - [x] 阅读“SLO/SLI指标体系”
   - [x] 选择试运行期目标（输出：slo.yaml，已在 docs/architecture-overview.md 参考中回链）
5. 演进路线与里程碑
   - [x] 阅读“演进路径规划”
   - [x] 拆分内部 Milestone（MVP/Scale/Microservices），定义进入/退出标准（输出：根目录 milestones.md）

验收标准：
- [x] ADR 草案提交（docs/adrs/ADR-001-system-goals-and-scope.md）
- [x] versions.json / slo.yaml / milestones.md 产出并回链到相关文档
- [ ] PR 说明包含影响面与后续动作（提交PR时补充）

