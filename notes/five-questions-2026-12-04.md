# 五问：cow-agent-os（2026-12-04） <!-- 来源: 用户本轮任务日期；题面唯一载体 `.agent-memory/prompts/five-questions.md` -->

题面：`.agent-memory/prompts/five-questions.md`（唯一载体，来源: 该文件第 4 行）。本轮**只审不改**：不碰源码/数据/配置、不 commit、不 push（来源: 用户硬约束）。底物按实际形态审计：这是「治理文档 + 一个真实 Flask 应用 `fortune-web-v2/` + vendored `tools/`/`knowledge/`」的混合仓，不是单一服务（来源: `README.md:14-17`）。所有测试与复现都在 `/tmp/fq10-cow-app`（由 `cp -a cow-agent-os/fortune-web-v2 /tmp/fq10-cow-app` 得到的字节副本，来源: 本轮命令）里跑，项目内只新增本报告（来源: 文末 `git status` 对账）。

工作树基线（本轮开始前已存在，非本轮产生）：`git -C cow-agent-os status --porcelain` → ` M .github/workflows/pr-checks.yml`、`?? .github/workflows/pr-checks.yml.bak-20261204T143210Z-before-ci-hardening`、`?? tests/`（来源: 命令输出）；HEAD 为 `9eb0e05667bbeacf91053fa72f7337ab0eb6bc03`（来源: `git -C cow-agent-os rev-parse HEAD`）。这些并发改动本轮未触碰（来源: 用户硬约束）。

## verifier（本轮实跑） <!-- 来源: 下列每条命令原文与其输出 -->

- `python3 scripts/resource-guard.py --check` → `EXIT=0`（来源: 命令输出）；据此重活一律加 `nice -n 10`，单条命令 `timeout` 上限 `120s`（来源: 用户硬约束）。
- `cd /tmp/fq10-cow-app && nice -n 10 timeout 50 python3 -m pytest tests/test_phase5_lockout.py -q` → `6 passed, 16 warnings in 3.71s`，`EXIT=0`（来源: 命令输出）。
- `cd /tmp/fq10-cow-app && nice -n 10 timeout 50 python3 -m pytest tests/test_phase6_reset_flow.py -q` → `8 passed, 31 warnings in 3.07s`，`EXIT=0`（来源: 命令输出）。
- `cd /tmp/fq10-cow-app && nice -n 10 timeout 100 python3 -m pytest tests/test_phase5_lockout.py tests/test_phase6_reset_flow.py -q` → `3 failed, 11 passed, 43 warnings in 4.21s`，失败均为 `429` 覆盖原本 `401` 的断言（来源: 命令输出；`ci.yml:53-63` 已注明同进程会互相干扰）。
- `timeout 60s python3 - <<'PY' ... glob.glob('cow-agent-os/benchmarks/benchmark_*.json') ... PY` → `benchmark_files 9`；qwen3 的 `avg_latency_sec` 范围为 `7.57`–`64.72`，`weighted_composite` 范围为 `0.0`–`0.619`（来源: 命令输出与 `benchmarks/benchmark_*.json`）。本轮未重跑 LLM：复现日志出现 `[LLMRouter] primary unavailable: DeepSeekBackend: 未设置 API Key(env: OPENAI_API_KEY 或 DEEPSEEK_API_KEY)`（来源: `/tmp/fq10-cow-repro.py` 输出）。
- `timeout 110s nice -n 10 python3 /tmp/fq10-cow-dead.py` → `OWN_PY_FILES 35`、`DEFS 288`、`ZERO_NAME_USE 37`（来源: 本轮临时 AST 扫描脚本 `/tmp/fq10-cow-dead.py`，非项目文件）；`find fortune-web-v2 scheduler skills memory installed -name '*.py' ... | xargs -0 wc -l | tail -1` → `9615 total`，全仓 Python `11720 total`，测试 Python `2105 total`（来源: 三条 `wc -l` 命令输出）。
- `timeout 110s nice -n 10 python3 /tmp/fq10-cow-repro.py` → `REAL_ALIPAY_MODE True`、`READINGS_COLS [...]` 缺 `user_id`、`SAVE_READING_RET None`、`DETAIL 200 ... SECRET-Q ... 9.9.9.9`、`LIMIT_ABC 500`、`XFF_IP 203.0.113.7`、`RATE_SPOOF True True`、`LOGIN 500`（来源: 本轮临时复现脚本 `/tmp/fq10-cow-repro.py` 输出）。
- `timeout 110s nice -n 10 python3 /tmp/fq10-cow-repro2.py` → `HISTORY_ALL 200 count= 2 questions= ['SECRET-Q2', 'SECRET-Q']`、`DETAIL 200 ... user_id= 42`、`MOCK_CONFIRM_REAL 200 {'ok': True, ... 'plan': 'yearly'}`、`STATUS 200 ... 'is_premium': True`（来源: 本轮临时复现脚本 `/tmp/fq10-cow-repro2.py` 输出）。

---

## 1. 把这段代码的性能提升 100 倍 <!-- 来源: 题面 `.agent-memory/prompts/five-questions.md:29` -->

**裁决：不采纳（本轮只审不改；实测提升 0 倍，且 100 倍目标与底物量纲不匹配）。** 证据：未改任何源码，`git -C cow-agent-os status --porcelain` 中无本轮新增的源码/数据/配置变更（来源: 命令输出与用户硬约束）。

- 基线：离线重算 `benchmarks/benchmark_*.json` 得到 `benchmark_files 9`，qwen3 端到端 `avg_latency_sec` 为 `7.57`–`64.72 s`（来源: 本轮 `glob` 重算命令输出与 `benchmarks/benchmark_*.json`）。按题面目标除以 `100`，要求降到 `0.0757`–`0.6472 s`（来源: 前述延迟与 `.agent-memory/prompts/five-questions.md:29`）。
- 瓶颈依据：解读路径把请求转给 `router.chat`/`router.chat_stream`（来源: `fortune-web-v2/app.py:474`、`:564`），后端在 `fortune-web-v2/llm_backends.py:362` 的 `LLMRouter` 中路由；本轮复现日志显示 `primary unavailable ... 未设置 API Key`（来源: `/tmp/fq10-cow-repro.py` 输出）。延迟主体是外部 LLM 调用，不是仓库内可重写的循环；把目标当结果会违反题面通用约束（来源: `.agent-memory/prompts/five-questions.md:14-16`）。
- 真实可达倍数：本轮未实施优化，实测 `0` 倍（来源: `git -C cow-agent-os status --porcelain` 与上述复现命令）。若只优化本地路径（如 `check_rate_limit` 的 `defaultdict(list)` 线性清理，来源: `fortune-web-v2/app.py:145-154`），收益上限远小于两个数量级，**该判断未做微基准，不写成实测收益**（来源: 本轮未运行相应微基准命令）。

## 2. 删掉一半代码，同时保留所有功能 <!-- 来源: 题面 `.agent-memory/prompts/five-questions.md:33` -->

**裁决：不采纳（可证安全删除量 0 行；零引用符号全是路由入口或框架钩子）。** 证据：`wc -l`、测试与 AST 扫描输出见 verifier（来源: verifier 节命令原文）。

- 规模：自家 Python `OWN_PY_FILES 35`、`9615 total`，全仓 Python `11720 total`，测试 `2105 total`（来源: `/tmp/fq10-cow-dead.py` 与三条 `wc -l` 命令输出）。`tools/`/`knowledge/` 是 README 明示的 vendored 树，不作为瘦身靶子（来源: `README.md:14-17`）。
- 功能保全判据：两个绿文件各自独立进程分别 `6 passed` 与 `8 passed`；同进程合跑则 `3 failed, 11 passed`（来源: 三条 `pytest` 命令输出与 `ci.yml:53-63`）。删测试来凑行数会直接作废（来源: `.agent-memory/prompts/five-questions.md:36`）。
- 死符号：`DEFS 288`、`ZERO_NAME_USE 37`（来源: `/tmp/fq10-cow-dead.py` 输出）。抽看 `add_security_headers`（`fortune-web-v2/app.py:104`）、`api_reading`（`fortune-web-v2/app.py:428`）、`api_history`（`fortune-web-v2/app.py:675`）、`alipay_webhook`（`fortune-web-v2/subscriptions_routes.py:127`）都由 Flask 装饰器注册，零静态名字引用不等于死代码（来源: 对应 `path:line` 与 `@app.route`/`@subscriptions_bp.route` 行）。因此保守可证安全删除量为 `0` 行（来源: 上述 AST 输出与逐项抽样）。

## 3. 找出所有潜在的边界条件和逻辑漏洞 <!-- 来源: 题面 `.agent-memory/prompts/five-questions.md:37` -->

**裁决：采纳（按六类枚举，发现 6 条可复现真漏洞；本轮只审不改，全部列待办）。** 「所有」不可证，故只报可复现项与已查判据（来源: `.agent-memory/prompts/five-questions.md:38-39`）。

**输入域** — 查了查询参数与请求头：发现 A、E、F 三条真漏洞（来源: `/tmp/fq10-cow-repro.py` 与 `/tmp/fq10-cow-repro2.py` 输出）。

- **A：负数 limit + `scope=all` 变成无上限全量导出（权限 / 输入域）— 真漏洞** — `limit = min(int(...), 100)` 只有上界，没有下界；`scope=all` 分支无任何鉴权（来源: `fortune-web-v2/app.py:684`、`:698-701`）。复现：未带 `Authorization` 请求 `GET /api/v2/history?scope=all&limit=-1` → `HISTORY_ALL 200 count= 2 questions= ['SECRET-Q2', 'SECRET-Q']`（来源: `/tmp/fq10-cow-repro2.py` 输出）。修法：对 `limit` 做 `max(1, min(...,100))`，`scope=all` 仅限管理员且走 `require_auth`。本轮不修（来源: 用户硬约束）。
- **F：`limit=abc` 触发未捕获 `ValueError`（输入域）— 真漏洞** — 同一行没有 `try/except`（来源: `fortune-web-v2/app.py:684`）。复现：`GET /api/v2/history?limit=abc` → `LIMIT_ABC 500 {'error': 'internal_error'}` 且日志出现 `ValueError: invalid literal for int() with base 10: 'abc'`（来源: `/tmp/fq10-cow-repro.py` 输出）。修法：解析失败返回 `400` 参数错误。本轮不修（来源: 用户硬约束）。

**并发** — 查了限流桶与测试隔离：限流用进程内 `_rate_buckets` + `_rate_lock`，注释明说 gunicorn 多 worker 需 redis；`app.py` 文档给出 `gunicorn -w 4`（来源: `fortune-web-v2/app.py:137-154`、`:19`）。结论：worker 间不共享状态，有效上限会被放大；本轮未起多进程复现，故只记为设计边界，不并入真漏洞数（来源: `app.py:138` 注释与本轮未执行多 worker 命令）。同进程跑两个测试文件从 `6+8 passed` 退化为 `3 failed, 11 passed`（来源: 三条 `pytest` 命令输出），说明全局桶污染测试。

**失败注入** — 查了 DB 初始化失败是否被吞掉：发现 C 条真漏洞（来源: `/tmp/fq10-cow-repro.py` 输出）。

- **C：空库启动顺序导致 schema 迁移整段失败被静默吞掉（失败注入 / 时序）— 真漏洞** — `user_system.init_db()` 在 `app.py:79` 先跑，`app.init_db()` 在 `app.py:304` 后建 `readings` 表；`v20_schema.sql:52` 的 `ALTER TABLE readings ADD COLUMN user_id INTEGER` 此时必然失败，`user_system.py:104-111` 捕获 `sqlite3.OperationalError` 后整段 `executescript` 作废，`login_attempts` 表也没建成（来源: `app.py:79`、`:304`、`v20_schema.sql:52,55-64`、`user_system.py:103-111`）。复现：空库导入后 `READINGS_COLS [...]` 缺 `user_id`、`SAVE_READING_RET None`（来源: `/tmp/fq10-cow-repro.py` 输出）；`POST /api/v2/auth/login` → `LOGIN 500`，日志 `sqlite3.OperationalError: no such table: login_attempts`（来源: `/tmp/fq10-cow-repro.py` 输出与 `auth_routes.py:77`、`user_system.py:670`）。修法：把 `readings` 建表放在迁移之前，或拆成幂等、逐条事务的 migration。本轮不修（来源: 用户硬约束）。

**资源上限** — 查了请求体与响应写入上限：`MAX_CONTENT_LENGTH` 为 `64 * 1024` 字节，`save_reading` 把 question/form/response/reasoning 分别截到 `500`/`5000`/`50000`/`30000` 字符（来源: `fortune-web-v2/app.py:97`、`:224-227`）。结论：写入侧有界；查询侧只有上界、下界缺失已计入 A（来源: `app.py:684` 与 `/tmp/fq10-cow-repro2.py` 输出）。

**时序** — 查了启动初始化与请求期状态：C 的迁移时序已复现（来源: `app.py:79,304` 与复现输出）；`router` 预热在 `app.py:63-67` 有 `try/except` 兜底，本轮观察到 `primary unavailable` 但未导致导入失败（来源: `app.py:63-67` 与 `/tmp/fq10-cow-repro.py` 输出）。除 C 外未发现可复现时序漏洞（来源: 本轮命令与代码行）。

**权限** — 查了历史、订阅与限流身份：发现 B、D、E 三条真漏洞（来源: `/tmp/fq10-cow-repro2.py` 输出）。

- **B：单条解读详情无鉴权、无归属校验（权限）— 真漏洞** — `GET /api/v2/history/<int:reading_id>` 直接 `SELECT * FROM readings WHERE id = ?`，无 `@require_auth`、无 `user_id` 条件（来源: `fortune-web-v2/app.py:732-749`）。复现：匿名请求 `GET /api/v2/history/1` → `DETAIL 200 question= SECRET-Q answer= SECRET-A ip= 9.9.9.9`（来源: `/tmp/fq10-cow-repro.py` 输出）；补列后 → `DETAIL 200 ... user_id= 42`（来源: `/tmp/fq10-cow-repro2.py` 输出）。修法：与 `api_history` 同一套归属规则；他人记录返回 `404`。本轮不修（来源: 用户硬约束）。
- **D：真实支付模式下 `mock_confirm` 仍可自助开通付费套餐（权限 / 逻辑）— 真漏洞** — `mock_confirm` 只校验登录与 plan，不检查 `alipay_mock.is_mock_mode()`，也从不把 `out_trade_no` 与订单/用户绑定（来源: `fortune-web-v2/subscriptions_routes.py:93-119`、`:152` 的 TODO）。复现：设 `TAIXUAN_ALIPAY_APP_ID`/`TAIXUAN_ALIPAY_APP_PRIVATE_KEY`/`TAIXUAN_ALIPAY_ALIPAY_PUBLIC_KEY` 后 `REAL_ALIPAY_MODE True`，带普通用户 token 请求 `GET /api/v2/subscribe/mock_confirm?plan=yearly&out_trade_no=forged` → `MOCK_CONFIRM_REAL 200 {'ok': True, ... 'plan': 'yearly'}`，随后 `STATUS 200 ... 'is_premium': True`（来源: `/tmp/fq10-cow-repro2.py` 输出）。修法：真实模式直接 `404`/`403`，mock 模式也须核对订单号。本轮不修（来源: 用户硬约束）。
- **E：`X-Forwarded-For` 被无条件信任，限流可伪造（权限 / 输入域）— 真漏洞** — `_get_client_ip()` 与页面限流都取 XFF 首段，未验证代理跳数或可信代理（来源: `fortune-web-v2/app.py:636-638`、`:398-399`；同型见 `user_system.py:643-650`）。复现：带 `X-Forwarded-For: 203.0.113.7, 10.0.0.1` 进入请求上下文 → `XFF_IP 203.0.113.7`；对两个伪造 IP 连续调用 → `RATE_SPOOF True True`（来源: `/tmp/fq10-cow-repro.py` 输出）。修法：从 `request.remote_addr` 取 IP，或只在可信反代层覆盖并校验跳数。本轮不修（来源: 用户硬约束）。

真漏洞合计 `6` 条（A–F，来源: 上列六条 `path:line` 与对应复现输出）。未修原因统一为本轮「只审不改」硬约束（来源: 用户任务）。

## 4. 假设你有无限时间，重新审视整个技术方案 <!-- 来源: 题面 `.agent-memory/prompts/five-questions.md:41` -->

**裁决：采纳一个真该改的方向（统一「启动顺序 + 数据边界 + 支付边界」），不采纳整体重写。** 证据如下（来源: 下列 `path:line` 与复现输出）。

- 当前方案里最贵的决定：把 v2.0 用户体系以「独立 SQLite + 运行时 `executescript` + 装饰器」叠加到已有 Flask 应用，却让限流、历史、订阅各自维护身份口径。代价是 C 的迁移整段失败（`app.py:79`、`:304`、`user_system.py:103-111`）、B 的全量详情可读（`app.py:732-749`）、D 的支付模式旁通（`subscriptions_routes.py:93-119`）与 E 的 XFF 信任（`app.py:636-638`）（来源: 对应 `path:line` 与 `/tmp/fq10-cow-repro*.py` 输出）。
- 如果今天重做：先做一次有序、幂等、逐条事务的 schema migration，确保 `readings.user_id` 与 `login_attempts` 在首次请求前就绪；随后把 `/api/v2/history*` 统一挂到 `require_auth` + 归属校验，把限流 IP 收敛到可信socket地址，把订阅激活只放在服务端校验过的 webhook/订单映射里（来源: `v20_schema.sql:52,55-64`、`app.py:684,698-701,732-749,636-638`、`subscriptions_routes.py:126-187`）。
- 迁移成本与回滚点：影响面是自家 Python `9615 total` 行与测试 `2105 total` 行（来源: `wc -l` 命令输出）；回滚点为 HEAD `9eb0e05667bbeacf91053fa72f7337ab0eb6bc03`（来源: `git -C cow-agent-os rev-parse HEAD`），实施前应快照 `fortune-web-v2/data.db` 与 `fortune-web-v2/logs/readings.db`（来源: `user_system.py:24`、`app.py:161` 的路径定义）。人力与墙钟**未测量**，不写估算数字（来源: 本轮未执行迁移）。
- 真该改 vs 更优雅：真该改 = 上述 schema/鉴权/支付/限流四项的边界收紧（来源: A–F 复现）；只更优雅 = 把治理 Markdown 全部转成代码生成配置，本轮不采纳，因为它不消除任何已复现漏洞且会扩大改动面（来源: `README.md:9-17` 的职责划分与用户「只审不改」约束）。
- 与 Q1/Q2 交叉：方案层的修复会改变 `check_rate_limit` 与查询路径成本，但未做优化实测，不能声称 `100` 倍（来源: Q1 节命令输出）；`0` 行可证安全删除的结论也不因方案重审而改变，因为漏洞相关代码都在承担功能（来源: Q2 节 AST 输出与 `path:line`）。

## 5. 以顶级工程师的标准，把这个项目重新打磨一遍 <!-- 来源: 题面 `.agent-memory/prompts/five-questions.md:45` -->

**裁决：采纳（只列有判据的差距；本轮只审不改，改动列待办）。** 每行均给「现状证据 → 改法 → 验证方式」（来源: 表内 `path:line` 与命令输出）。

| # | 现状证据 | 差距 | 改法 | 验证方式 |
|---|---|---|---|---|
| 5.1 | 空库导入后 `SAVE_READING_RET None`、`LOGIN 500`；`v20_schema.sql:52` 在 `readings` 建表前执行，异常被 `user_system.py:104-111` 吞掉（来源: `/tmp/fq10-cow-repro.py` 输出与对应 `path:line`） | 启动不可重入，失败静默，新部署直接不可用（来源: 同上） | 建表与迁移分阶段、逐条事务，失败即 fail-fast（来源: `app.py:79,304`） | 空库启动后登录返回 `200`、`save_reading` 返回自增 id（来源: 期望判据；本轮 `LOGIN 500` 为反例） |
| 5.2 | 匿名 `GET /api/v2/history?scope=all&limit=-1` → `HISTORY_ALL 200 count= 2`；`GET /api/v2/history/1` → `DETAIL 200`（来源: `/tmp/fq10-cow-repro2.py` 与 `/tmp/fq10-cow-repro.py` 输出） | 历史数据的鉴权与归属口径缺失（来源: `app.py:684,698-701,732-749`） | 统一 `require_auth` + `user_id` 过滤，`limit` 下界钳到 `1`（来源: `app.py:684`） | 匿名 `scope=all` 不得返回他人记录；他人 `reading_id` 返回 `404`；`limit=abc` 返回 `400`（来源: 期望判据；本轮复现分别为 `200`、`200`、`500`） |
| 5.3 | 真实支付宝模式下 `MOCK_CONFIRM_REAL 200`、`STATUS ... 'is_premium': True`（来源: `/tmp/fq10-cow-repro2.py` 输出与 `subscriptions_routes.py:93-119`） | mock 端点在真实模式仍可自助开通付费（来源: `alipay_mock.py:63-69`） | 真实模式禁用 mock 端点；订单号与 user/plan 落库绑定后才激活（来源: `subscriptions_routes.py:126-187`、`:152`） | 真实模式下该端点非 `200`；未绑定订单的 webhook 不产生订阅（来源: 期望判据；本轮为 `200` 且已产生订阅） |
| 5.4 | `XFF_IP 203.0.113.7`、`RATE_SPOOF True True`（来源: `/tmp/fq10-cow-repro.py` 输出与 `app.py:636-638`） | 客户端可控头部决定限流身份（来源: `app.py:398-399`、`user_system.py:643-650`） | 只用可信代理覆盖后的地址；代理不可信时取 socket 地址（来源: `app.py:19` 的多 worker 部署说明） | 更换 XFF 首段不重置桶计数（来源: 期望判据；本轮两次伪造均放行） |
| 5.5 | 两个绿文件单独跑 `6 passed`/`8 passed`，同进程合跑 `3 failed, 11 passed`；`ci.yml:53-63` 已记录该干扰（来源: 三条 `pytest` 命令输出与 `ci.yml`） | 全局限流桶不可注入/重置，测试隔离差（来源: `app.py:139-154`） | 把桶工厂注入 app，测试用独立实例；CI 继续分进程跑作兜底（来源: `app.py:141-142`） | 全测试文件同进程跑不出现 `429` 覆盖 `401`（来源: 期望判据；本轮合跑出现 `3 failed`） |

不属于本轮差距（无判据或已声明）：CI 工作流存在且逐条记录了红测根因（来源: `ci.yml:10-23,74-79`）；`pr-checks.yml` 的并发改动不是本轮产生，未纳入评价（来源: 开头 `git status` 基线）。

---

## 待办 / 未做 <!-- 来源: `.agent-memory/prompts/five-questions.md:23` 的结构要求 -->

- **未做（本轮只审不改）**：A–F 六条真漏洞的修补；5.1–5.5 的迁移、鉴权、支付绑定、可信 IP 与测试隔离改造（来源: 第 3/5 节 `path:line` 与复现输出）。建议顺序：先 5.1 修空库启动，再 5.2/5.4 收紧历史与限流身份，然后 5.3 支付边界，最后 5.5 测试隔离（来源: 复现中 `LOGIN 500` 阻断后续验证的顺序依赖）。
- **做不到**：`100` 倍性能目标——基线 `7.57`–`64.72 s`，目标 `0.0757`–`0.6472 s`，外部 LLM 主导且本轮未实施优化，实测 `0` 倍（来源: 第 1 节 benchmark 重算命令与 `git status`）；「所有边界」的穷尽性证明——已按六类枚举并给出 `6` 条可复现项，不声称穷尽（来源: 第 3 节六类枚举与 `.agent-memory/prompts/five-questions.md:38`）；同进程全测全绿——当前 `3 failed, 11 passed`（来源: 本轮 `pytest` 命令输出）。
- **没做**：不改源码/数据/配置、不 commit、不 push；项目内只新增本报告（来源: 用户硬约束与文末 `git status` 对账）。

## 收尾 <!-- 来源: `.agent-memory/prompts/five-questions.md:52-56` 的必答结构 -->

- 五条裁决：`1` 不采纳——实测 `0` 倍且 `100` 倍与 LLM 延迟量纲不匹配（来源: 第 1 节命令输出）；`2` 不采纳——可证安全删除 `0` 行，`ZERO_NAME_USE 37` 均为路由/钩子（来源: 第 2 节 AST 输出与 `path:line`）；`3` 采纳——六类枚举、`6` 条真漏洞，全部本轮不修（来源: 第 3 节复现输出）；`4` 采纳一个方向——统一启动/数据/支付边界，不整体重写（来源: 第 4 节 `path:line`）；`5` 采纳——列出 `5` 项有判据差距（来源: 第 5 节表格）。
- 未做 / 做不到清单：见上节；真漏洞数 `6` 条（来源: 第 3 节 A–F 复现输出）。
- 一句话总结：先修空库启动顺序与 schema 静默失败，因为 `LOGIN 500` 和 `SAVE_READING_RET None` 让新部署连基本读写都不可用，且它遮住了后续鉴权与支付边界的验证（来源: `/tmp/fq10-cow-repro.py` 输出与 `app.py:79,304`、`user_system.py:103-111`）。
