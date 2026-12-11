# Node 生产版（线上运行版）

线上 `wanxiangapp.xyz` 由本目录的 Node/Express 服务提供（PM2 进程 `fortune-web`），
部署在 ECS `/www/wwwroot/fortune-web-v2/`。本目录是 2026-12-11 从线上主机
字节级快照回填：此前该版本只存在于服务器上，仓库里只有旧的 Python 版
（`fortune-web-v2/` 根目录），导致「仓库 ≠ 线上」。

部署由 `/root/deploy/deploy.sh` 完成：稀疏拉取本目录 → rsync 到
`/www/wwwroot/fortune-web-v2/`（排除 `node_modules`/`data`/`.env`）→ `pm2 reload fortune-web`。

注意：`data/`（SQLite 运行库）与 `backend/.env` 属于服务器运行态，不入仓库。
