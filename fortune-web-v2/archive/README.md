# archive — 过时部署脚本(勿运行)

| 文件 | 原用途 | 归档理由 |
|---|---|---|
| `deploy_v121.sh` | 2026-07-13 把 ECS 从 v1.2.0 一次性升到 v1.2.1 | 一次性迁移脚本,已执行完毕;还从旧仓库 `aidless/taixuan-web` 拉文件,照跑会拉错东西 |
| `deploy_v121_to_v20.sh` | 2026-07-13 v1.2.1 → v2.0 一键升级 | 同上,已被 `../deploy_ecs.sh` 取代 |

现役部署走 `../deploy_ecs.sh`(Node 生产版的实际部署走 ECS 上的
`/root/deploy/deploy.sh`,见 `../node/README.md`)。本目录只留历史记录,
`memory/2026-07-13.md` 等历史文档里对这些路径的引用是当时的记录,不回改。
