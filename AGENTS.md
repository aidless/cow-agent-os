# AGENTS.md — 桥接页

_本仓库("泰"工作区)的权威文件是 AGENT.md(单数)。本页只做指路:
许多 agent 工具会自动读 AGENTS.md,在这里统一入口,规则正文不复制。_

开工先读:

1. `AGENT.md` — 身份与边界(唯一权威,变更史在 `AGENT_HISTORY.md`)
2. `RULE.md` — 工作区规则与目录结构
3. `WORKFLOW.md` — 工作流方法论
4. `MEMORY.md` — 长期记忆索引(项目文件之外的全局记忆以用户级配置为准)

子目录说明:

- `fortune-web-v2/` — 命理站应用(Flask 仓库主线 + `node/` 线上生产版,
  双版本对照见 `fortune-web-v2/PARITY.md`,不要改 `node/` 目录名)
- `workspace-template/` — 脱敏版工作区模板(新工作区从那里复制)
- `knowledge/`、`skills/`、`memory/`、`installed/` — 工作区资料与技能

体检:`python scripts/check_workspace.py .`(结构与密钥样式,见 scripts/)
