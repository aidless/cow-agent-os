# MEMORY.md — 长期记忆索引

_会话开始时加载本文件。它是索引不是仓库:只放当前快照与长期有效事实,
过程细节在 memory/YYYY-MM-DD.md 里。没有证据的传闻不要写进来。_

## 当前快照(YYYY-MM-DD)

- {{CURRENT_STATE_1}}     # 例:正在推进的主线工作一句话
- {{CURRENT_STATE_2}}
- 密钥与凭据:只写"存在于环境变量 XXX",绝不写明文值(体检脚本会判红)。

## 长期事实

- 用户:{{USER_PROFILE_SUMMARY}}      # 背景与协作偏好,细节在 USER.md
- 环境:{{ENV_NOTES}}                  # 操作系统、常用路径、已验证可用的工具
- 约定:{{TEAM_CONVENTIONS}}          # 例:回复语言、文档命名、提交习惯

## 踩过的坑

- {{GOTCHA_1}}   # 格式:现象 → 根因 → 以后怎么防(能写成检查的,优先写成检查)

## 索引

- 每日记忆:`memory/` 目录,文件名 `YYYY-MM-DD.md`
- 身份与边界:`AGENT.md`(变更史在 `AGENT_HISTORY.md`)
- 规则与方法:`RULE.md` / `WORKFLOW.md`
