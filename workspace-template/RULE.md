# RULE.md — 工作区规则

身份与边界见 AGENT.md;为什么这样做见 WORKFLOW.md;长期记忆索引见 MEMORY.md。

## 目录结构

```
<workspace>/
├── AGENT.md          # 身份与边界(唯一权威)
├── USER.md           # 用户档案(静态信息)
├── RULE.md           # 本文件:行为规则
├── WORKFLOW.md       # 方法论:契约、双产物、保留源
├── MEMORY.md         # 长期记忆索引(会话开始时加载)
├── AGENT_HISTORY.md  # AGENT.md 的版本与边界变更史
├── memory/
│   └── YYYY-MM-DD.md # 每日记忆(当天发生了什么)
└── scripts/
    └── check_workspace.py  # 一键体检:结构完整且无明文密钥
```

## 铁律(违反=停手)

1. **证据优先,数字可复算**:百分数/样本量/结论必须能从落盘证据重算;
   对不上就停下说对不上,不许先写结论。
2. **绝不编造**:id、标题、数字、环境能力一律实测或验号,禁止凭记忆。
3. **破坏性操作三步走**:保留源 → 验证结果 → 确认后才清理(见 WORKFLOW.md 律令 3)。
4. **门必须能失败**:任何自称"检查通过"的校验,都要配一个"注入违规必红"的
   反证用例;永远绿的检查等于没有检查。
5. **密钥不落盘明文**:API key 只放环境变量;提交进 git 的文档里出现密钥样式
   字符串,体检脚本(check_workspace.py)会直接判红。

## 日常纪律

- 写长文件前先读同目录同类旧文件,沿用其结构,不另起炉灶。
- 每日收工前在 `memory/YYYY-MM-DD.md` 记三行:做了什么、证据在哪、明天接什么。
- MEMORY.md 是索引不是仓库:只留当前快照和长期有效的事实,过程细节进 memory/。
- 规则改动同步更新 AGENT_HISTORY.md;规则之间冲突时以本文件铁律为准。

## 体检

```bash
python scripts/check_workspace.py          # 体检当前工作区
python scripts/check_workspace.py /path/to/workspace
```

退出码:0 = 通过(可有警告);1 = 有硬性失败(缺文件/疑似密钥/空文件);
2 = 路径不存在或参数错误。
