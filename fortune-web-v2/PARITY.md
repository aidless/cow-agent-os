# 功能对照：Flask 版 vs Node 版（2026-12-12 核实）

> 结论先行：**两版接口路径、数据模型、产品形态都不一样，不是同一套 API 的两种实现。**
> Flask 版 = 表单提交 → LLM 直接生成解读（8 派表单页 + reading 接口）；
> Node 版 = 排盘计算 API 按派拆分 + AI 对话分离（`/api/ai/chat`），且带配额体系。
> 切换主线等于换前端 + 迁数据 + 补缺口，不是改个进程命令。

线上 `wanxiangapp.xyz` 跑 Node 版（PM2，ECS 部署脚本按 `node/` 路径拉取，见 node/README.md）；
Flask 版是仓库里有完整测试与 CI 的版本。支付在 Node 版默认关闭（个人学习站，
`FEATURE_PAYMENTS!=1` 时返回 410「不提供付费服务」），Flask 版的订阅/支付链路在生产口径下尚未启用。

## 路由对照

| 功能 | Flask（`app.py`，35 条路由） | Node（`node/backend/server.js`） | 差异要点 |
|---|---|---|---|
| 首页/落地 | `GET /`、`GET /liupai/<name>`（8 派表单页） | `GET /`、`/landing`、`/about`、静态 `public/` | Node 无表单页路由，排盘走 API |
| 解读生成 | `POST /api/v2/liupai/<name>/reading`、`.../reading_stream`（SSE 流式） | `POST /api/v2/reading`（统一）+ 分派计算：`/api/bazi`、`/api/tarot`、`/api/liuyao`、`/api/vedic/calculate`、`/api/vedic/transit`、`/api/qimen`、`/api/meihua`、`/api/synastry`（合盘） | 形态完全不同；Flask 有 SSE 流式，Node 未见流式解读 |
| AI 对话 | 无（只有一次性解读） | `POST /api/ai/chat`、`/api/ai/clear`、`GET /api/ai/status` | Node 独有 |
| 历史记录 | `GET /api/v2/history`、`.../history/<id>`（登录只看自己/匿名看公开） | `GET /api/v2/readings`、`GET /api/v2/reading/:id`（均需登录） | 路径与可见性规则不同 |
| 注册/登录 | `POST /api/v2/auth/{register,login,logout}`、`GET .../me` | `POST /api/auth/{register,login,logout}`、`GET /api/user/me` | 路径不同；Node 额外有 `send-code` 邮箱验证码、`wx-login` 微信登录，Flask 无 |
| 密码找回 | `POST /api/v2/auth/{forgot,reset}` + `/forgot`、`/reset` 页 | 未见对应路由 | Flask 独有 |
| 收藏 | `GET/POST/DELETE /api/v2/favorites` | 未见收藏路由（只有历史记录） | Flask 独有，切换需补 |
| 订阅/支付 | `/api/v2/subscribe/{plans,checkout,mock_confirm,webhook,return,status,cancel}`（mock 可跑、Alipay/Stripe 可切真实） | `/api/payment/{create-order,mock-pay,subscription,cancel}`，全部被 `paymentsClosed` 门控，默认 410 关闭 | 生产口径：Node 关付费；Flask 的真支付未在生产启用 |
| 配额 | 无用户配额，只有 IP 限流（每分钟 N 次，数据库计数） | `quotaGuard` 按角色动作限次 + `GET /api/user/quota` | Node 独有配额体系（免费层/订阅层） |
| 健康检查 | `GET /healthz`、`GET /api/v2/version` | `GET /api/vedic/health`、`/api/qimen/health`、`/api/ai/status` | 无统一 `/healthz`，探活要改 |
| 统计 | `GET /api/v2/stats`、`GET /api/v2/analytics/dashboard`（管理员） | 未见公开统计接口 | Flask 独有 |
| 页面 | `/login /register /me /subscribe /privacy /terms` | 静态页为主（index/landing/about/privacy/culture/calendar/tools） | 前端整体不同 |

## 数据对照

| | Flask | Node |
|---|---|---|
| 库文件 | 单个 SQLite（`TAIXUAN_DB_PATH`，默认 `data.db`） | Node `db.js` 的 SQLite（`data/` 目录，部署时排除不入仓） |
| 主要表 | users / sessions / favorites / subscriptions / password_resets / login_attempts / payment_orders / readings / visits / events | users / sms_codes / usage_records / subscriptions / chart_history / readings |
| 互通 | 两边 schema 与路径都不同，**不能直连共用一个库文件**；切换需写迁移（至少 users/password_hash 格式、readings 字段都要核） | |

## 切换前阻塞项（切到 Flask 为主线时逐项处理）

1. **前端整体替换**：接口路径全不同（上表），不存在"只换后端"的切换。
2. **补 Node 独有功能或明确砍掉**：邮箱验证码、微信登录、配额体系、合盘（synastry）、
   AI 对话、吠陀 transit——Flask 侧都没有，要么补要么在产品上声明放弃。
3. **补 Flask 独有功能到 Node（反向切换时）**：收藏、密码找回、SSE 流式解读、统一 `/healthz`。
4. **数据迁移**：用户表（密码哈希算法两边不同：Flask bcrypt/sha256 回退、Node bcryptjs）
   与历史解读记录需要一次性迁移脚本，切换窗口内要停写或双写。
5. **支付开关决策**：Node 生产默认关付费是产品决定（个人学习站）；若切 Flask 后要开付费，
   走 `payments` 订单表 + webhook 的已测链路，不要用 mock 模式上生产。
6. **探活与部署**：ECS 部署脚本按 `node/` 路径拉取并 `pm2 reload`；切 Flask 要换成
   新的部署脚本（gunicorn/supervisor）并改探活地址，旧脚本保留回滚。

在以上完成前，结论不变：**生产保 Node（不动目录名、不动部署脚本），仓库主线保 Flask（保测试与 CI）**。
