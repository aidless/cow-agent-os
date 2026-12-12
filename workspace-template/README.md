# workspace-template — 长期运行 agent 工作区的起步模板

一套可直接复制使用的 Markdown 工作区:身份与边界(AGENT.md)、行为规则
(RULE.md)、工作流方法论(WORKFLOW.md)、长期记忆索引(MEMORY.md)、
每日记忆(memory/)、用户档案(USER.md),外加一个能跑的体检脚本。

## 用法

```bash
# 1) 整目录复制到你的工作区根目录
cp -r workspace-template/ /path/to/your-workspace/

# 2) 把 {{PLACEHOLDER}} 占位符换成你自己的内容(AGENT.md / USER.md / MEMORY.md)

# 3) 跑体检:结构完整、无明文密钥
python scripts/check_workspace.py /path/to/your-workspace
# 退出码 0 = 通过;1 = 有硬性失败;2 = 路径不对
```

## 设计要点

- **规则是散文,但体检是机器闸**:`scripts/check_workspace.py` 只做三类机器能判的
  事——文件齐不齐、密钥有没有明文落盘、占位符还剩多少(警告级)。
  规则本身的对错仍靠人/agent 自觉,脚本不假装验证语义。
- **没有个人信息**:模板里全部是 `{{占位符}}`,复制后先替换再用;
  仓库根目录的 AGENT.md/RULE.md/WORKFLOW.md 是本作者自己那份的实例(带真实内容),
  模板是任何人都能用的空架子,两者不要混提交。
- **每日记忆单独成文件**:长期索引(MEMORY.md)只放快照和长期事实,
  过程细节进 `memory/YYYY-MM-DD.md`,避免记忆文件越堆越长又没法检索。

## 文件清单

| 文件 | 作用 |
|---|---|
| AGENTS.md | 桥接页(指向 AGENT.md 等四份文件,给默认读 AGENTS.md 的工具用) |
| AGENT.md | 身份、职责边界、默认权限(唯一权威) |
| RULE.md | 铁律与日常纪律、目录结构 |
| WORKFLOW.md | 三条工作流律令与三个模式 |
| MEMORY.md | 长期记忆索引(当前快照 + 长期事实 + 踩坑) |
| USER.md | 用户静态档案 |
| AGENT_HISTORY.md | 边界变更史 |
| memory/YYYY-MM-DD.md | 每日记忆示例 |
| scripts/check_workspace.py | 一键体检(stdlib 实现,无依赖) |
| scripts/new_day.py | 创建当天每日记忆文件(不覆盖已有) |
