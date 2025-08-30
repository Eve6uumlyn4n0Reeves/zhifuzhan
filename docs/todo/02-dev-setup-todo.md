# 02 开发环境与配置 TODO

必须先读：
- docs/development-setup.md
- docs/configuration-management.md（如不存在则在本清单最后补齐任务）

任务（顺序执行）：
1. 本地环境准备
   - [ ] 安装 Node 20 / pnpm / Docker / Compose / Git（参考 docs/development-setup.md）
   - [ ] 执行脚本 scripts/dev-setup.sh（如存在）
2. 环境变量与配置分层
   - [x] 复制 .env.example → .env.local，填充必需项
   - [x] 对照 docs/development-setup.md 中 `.env.local` 样例核对 Keycloak/DB/Redis/邮件/对象存储项
   - [x] 产出 config-map.md，列出“配置项 → 所属模块/用途/敏感度/环境覆盖”
3. 基础服务启动
   - [ ] 启动 docker-compose.dev.yml 并通过 wait-for-services.sh 校验
   - [ ] 运行迁移和种子数据（pnpm db:migrate / db:seed）
4. IDE/工具与质量闸
   - [x] 在 .vscode 目录补齐 settings.json/extensions.json（参考 docs/development-setup.md）
   - [x] 在 package.json 增加 lint/type-check/test 脚本（如缺失，提交草案）
5. 配置管理文档补齐（若缺）
   - [x] 新建 docs/configuration-management.md，描述配置层次、密钥管理、变更策略（可参考 security-architecture.md 中“会话/加密/密钥”处）

验收标准：
- [ ] 本机一键启动成功，基础服务健康
- [ ] config-map.md 完整，敏感配置标注加密/密钥来源
- [ ] 质量闸脚本可运行且通过

