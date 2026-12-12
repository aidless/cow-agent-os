# cow-agent-os

> **English TL;DR**: An agent-workspace "OS" layer (identity, rules, shared memory, multi-agent flow) anchored by one real Flask application. The full test suite (10 files, 103 tests) passes in a single pytest run -- 96 passed, 7 skipped (live-Ollama tests), 0 failed as of 2026-12-12 -- and CI runs the whole suite. Nine committed 2026-07-11 benchmark JSONs can be re-read offline, but they are single-day observations, not cross-configuration conclusions.

[![CI](https://github.com/aidless/cow-agent-os/actions/workflows/ci.yml/badge.svg)](https://github.com/aidless/cow-agent-os/actions/workflows/ci.yml)

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

An agent operating-system workspace ("泰"): multi-agent flows, a shared memory layer,
and the rules that govern how agents work here. **Most of the file count is vendored**
— read [AGENT.md](AGENT.md), [RULE.md](RULE.md), and [MEMORY.md](MEMORY.md) first to
find which parts are the workspace and which are third-party material that came with it.

> **版本现状（2026-12-12）**：线上 `wanxiangapp.xyz` 实际运行的是
> `fortune-web-v2/node/` 的 Node/Express 版（ECS 部署脚本按该路径拉取，不要改名）；
> 本仓库的 CI 与测试覆盖的是同目录的 Python/Flask 版。两版并存，切换主线前需先做
> 功能对照与灰度验证，详见 `fortune-web-v2/README.md`「版本现状」。

> **Vendored content.** This repository contains a large amount of third-party
> material under `knowledge/`. That tree is third-party and is not
> the project's own intent; only `fortune-web-v2/`, `entries/`, `scheduler/`,
> `skills/`, `installed/`, and the root `*.md` files are the workspace itself.

## 这个项目解决什么问题 / 为什么重要

Agent 系统的日常运行需要一个「OS 层」：身份与边界（`AGENT.md`）、行为规则（`RULE.md`）、
共享记忆（`MEMORY.md`）、多 agent 流程（`WORKFLOW.md`）。cow-agent-os 把这四件事落成
**一组可执行的规则文件** + 一个**真实可运行的应用**（`fortune-web-v2/`，Flask 命理咨询站，
含用户系统、订阅、收藏、限流与合规）。它不是又一个 agent 框架，而是**一个长期运行的
agent 工作区的治理与运行规范**——「谁是泰、泰能做什么、记忆如何沉淀、出错怎么办」。

## 我用了什么方法

- **规则即代码**：`AGENT.md`（身份/边界 V4）/ `RULE.md`（行为规则）/ `MEMORY.md`（记忆层）/
  `WORKFLOW.md`（多 agent 流程）以版本化 Markdown 维护，`AGENT_HISTORY.md` 保留 v1.0 迁移史。
- **真实应用做锚点**：`fortune-web-v2/` 是唯一 CI 测试的自家代码（Flask + SQLite + 多后端 LLM），
  用真实 HTTP 流测试用户系统、订阅、锁屏、重置、收藏。
- **基准对比**：`benchmark_llm.py` 跑 DeepSeek vs qwen3:4b 对比（`benchmarks/`，9 组 2026-07-11 实测）。

## 结果如何

- **测试基线**：2026-12-12 起全套 10 个测试文件在单进程一次跑绿——
  `python -m pytest -q tests/`（fortune-web-v2/ 下）结果 **96 passed、7 skipped、0 failed**。
  7 个 skipped 是需要本地 Ollama 服务的活测（`test_llm_backends.py`），无服务时自动跳过。
  此前长期红的根因已逐条修掉并写在 `.github/workflows/ci.yml` 头注：输入校验在请求外调
  `jsonify()`、登录锁定表未建进 `init_db()`、旧测试密码不合规新规、支付默认方切换后
  测试与 `mock_confirm` 接口脱节（含一处真实漏洞）。CI 现在跑全套，红即失败。
- **基准结果（历史记录）**：`benchmarks/` 9 组报告停留在 2026-07-11 单日，
  所用模型版本已过时，**不作为当前选型依据**；重跑条件与协议见 `benchmarks/README.md`。

## 边界声明（证明什么 / 不证明什么）

**Fail-closed 声明**：测试默认 fail-closed——CI 跑全套测试，任一失败即 CI 失败，不再有
"只跑绿文件 + advisory 播报红文件"的旧做法（那套做法在 2026-12-12 已随缺陷修复退役，
修复清单见 `.github/workflows/ci.yml` 头注）。唯一例外是 7 个需要真实 Ollama 服务的活测：
无服务时在收集层 skip 并写明原因，不是静默通过。基准的「DeepSeek 胜」不写成稳定结论——
明确标注为 2026-07-11 单日实测（所用模型已过时，未重跑）。

**证明（可复算）**：① `cd fortune-web-v2 && python -m pytest -q tests/` 单进程全量跑
2026-12-12 实测 96 passed / 7 skipped / 0 failed；② 服务可真实启动：
`python app.py` 后 `/healthz` 与首页、命理页均 200；③ `benchmarks/` 的 9 组对比文件与
`benchmark_llm.py` 的写入逻辑一致（`datetime.now().strftime('%Y%m%d_%H%M%S')` 命名）。
**不证明**：① 需要本地 Ollama 的 7 个活测在无服务环境被 skip，真实后端链路以 CI 外
环境为准；② 基准的「DeepSeek 胜」不是**稳定结论**——2026-07-11 单日、单模型、有限 prompt 集，
且所用模型版本已过时；③ 工作区规则（AGENT/RULE/MEMORY/WORKFLOW）**未做机器验证**，
是文档性规范而非可证明的形式语义。

## 复算（Reproduction）

```bash
cd cow-agent-os
# 1) 跑全套测试（单进程，tests/conftest.py 保证文件间不互相干扰）
cd fortune-web-v2
python -m pytest -q tests/      # 96 passed, 7 skipped, 0 failed (2026-12-12 实测)

# 2) 看 CI 头注:历史红测试的根因与修复清单

sed -n '1,50p' .github/workflows/ci.yml               # 注释即证据

# 3) 重算基准：读一份 json 的汇总（不重跑，避免耗 token）
python3 -c "import json; d=json.load(open('benchmarks/benchmark_20260711_123129.json')); print(json.dumps(d, ensure_ascii=False)[:400])"

# 4) 重新生成基准对（需真实 LLM 端点 + key）
cd fortune-web-v2 && python benchmark_llm.py --runs 2
```

## Entry points

| Path | Contents |
|---|---|
| [AGENT.md](AGENT.md) | who the workspace agent ("泰") is and how it operates |
| [RULE.md](RULE.md) | the rules agents must follow |
| [MEMORY.md](MEMORY.md) | the shared memory layer |
| [WORKFLOW.md](WORKFLOW.md) | the multi-agent flow definition |
| [USER.md](USER.md) | user-level configuration |
| [AGENT_HISTORY.md](AGENT_HISTORY.md) | agent activity history |
| `fortune-web-v2/` | the workspace's own application (Flask + Node production runtime) — CI tests the Flask side and the Node engines |
| `workspace-template/` | sanitized, reusable agent-workspace starter (AGENT/RULE/WORKFLOW/MEMORY templates + `scripts/check_workspace.py` health check; run its tests under `workspace-template/tests/`) |
| `memory/` | dated memory notes (`YYYY-MM-DD.md`) |
| `entries/`, `scheduler/`, `skills/`, `installed/` | workspace data and skills |
| `knowledge/` | reference/knowledge trees — left untouched by CI |

Benchmark runs (nine dated pairs, 2026-07-11) are kept in
`benchmarks/`; the date-stamped filenames are separate runs.
`fortune-web-v2/benchmark_llm.py` writes a new pair to the current
directory when it runs.

## License

MIT for the workspace. Vendored material under `knowledge/` keeps its own
license.

## U1 results table — historical record (recomputed 2026-11-11; runs are 2026-07-11 single-day)

The nine committed benchmark reports were parsed offline and their `overall`
summaries recomputed. `—` means the report has no summary for that backend in
that run (it is not a zero). Column `runs/p` is `runs_per_prompt`.

| Benchmark file | runs/p | prompts | DeepSeek weighted composite | qwen3:4b weighted composite | qwen3:4b avg latency (s) | Source (path:line) |
|---|---|---|---|---|---|---|
| `benchmark_20260711_110519.json` | 2 | 8 | — | 0.0 | 7.57 | `benchmarks/benchmark_20260711_110519.json:511` |
| `benchmark_20260711_111805.json` | 2 | 8 | — | 0.0 | 11.15 | `benchmarks/benchmark_20260711_111805.json:511` |
| `benchmark_20260711_112407.json` | 2 | 8 | 0.547 | 0.0 | 10.93 | `benchmarks/benchmark_20260711_112407.json:711` |
| `benchmark_20260711_112923.json` | 2 | 8 | — | 0.0 | 10.92 | `benchmarks/benchmark_20260711_112923.json:511` |
| `benchmark_20260711_113320.json` | 1 | 8 | — | 0.0 | 10.92 | `benchmarks/benchmark_20260711_113320.json:351` |
| `benchmark_20260711_113458.json` | 1 | 8 | — | 0.0 | 11.07 | `benchmarks/benchmark_20260711_113458.json:351` |
| `benchmark_20260711_113711.json` | 2 | 8 | 0.531 | 0.0 | 10.83 | `benchmarks/benchmark_20260711_113711.json:711` |
| `benchmark_20260711_123129.json` | 2 | 8 | 0.545 | 0.619 | 59.12 | `benchmarks/benchmark_20260711_123129.json:711` |
| `benchmark_20260711_125745.json` | 2 | 8 | 0.696 | 0.597 | 64.72 | `benchmarks/benchmark_20260711_125745.json:711` |

Recompute command actually executed for this pass:

```bash
python3 -c "import json,glob,os; fs=sorted(glob.glob('benchmarks/benchmark_*.json')); \
print(len(fs),'benchmark files'); [print(os.path.basename(p), json.load(open(p))['overall']) for p in fs]"
# 9 benchmark files  (full per-file values are in the table above)
```

Test-suite status (recomputed 2026-12-12, replaces the previous known-failure inventory):

| Item | Count | Source |
|---|---|---|
| Test files under `fortune-web-v2/tests/` | 10 | live `glob test_*.py` |
| Passed (single-process full run) | 96 | `python -m pytest -q tests/` |
| Skipped (live-Ollama tests, no local server) | 7 | `test_llm_backends.py` |
| Failed | 0 | same run |

The benchmark numbers are a single-day (2026-07-11) measurement, not a stable
ranking: several runs have no DeepSeek summary at all, and qwen3:4b composites
range from 0.0 to 0.619.

**NOT YET RE-MEASURED**: the benchmarks were not re-run in the 2026-12-12 pass
(they need live LLM endpoints/keys, and the July model versions are stale),
so the 0.0 → 0.619 qwen3:4b spread remains a single-day (2026-07-11)
observation rather than a stable ranking.

<!-- figure: pending real measurement -->
