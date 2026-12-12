#!/usr/bin/env python3
"""Node 版数据库 → Flask 版数据库迁移(切换主线时在停写窗口执行一次)。

用法:
    python scripts/migrate_node_to_flask.py --source <node taixuan.db> --target <flask data.db>
    python scripts/migrate_node_to_flask.py --source <node taixuan.db> --target <flask data.db> --apply

默认 dry-run:只打印计划与计数,不写目标库。--apply 才真正写入。

规则(与 fortune-web-v2/PARITY.md 数据对照一致):
- users:无邮箱(纯手机号/微信用户)、无 password_hash、重复邮箱 → 跳过并计数;
  其余保留原 id 插入(目标库必须为空,除非 --allow-nonempty),role 映射
  admin→admin、pro→pro、其余→user。
- readings(Node) → readings(Flask):保留原 id 与 user_id;只迁已迁移用户的行;
  primary_engine→liupai,reading→response_text,chart_data→form_json,
  summary/scenario→question。
- subscriptions:只迁已迁移用户的行,status='active'→is_active=1。
- chart_history:只计数不迁移(没有解读正文,迁过去只会污染历史列表)。
- usage_records / sms_codes:不迁移(配额计数与验证码都是时效数据)。

注意:Node 密码是 bcryptjs 的 $2a$ 哈希,Flask 侧需装 bcrypt 包才能验:
    pip install bcrypt
未装时 user_system 会走自有 sha256 回退格式,迁移用户的密码将无法登录
(脚本会在报告里警告)。迁移前后请停写两边服务,迁完按报告对账再启动。
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from pathlib import Path

# readings 表结构与 app.py:init_db() 保持一致(改一处同步另一处)
READINGS_DDL = """
CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    liupai TEXT NOT NULL,
    client_ip TEXT,
    question TEXT,
    form_json TEXT,
    response_text TEXT,
    reasoning_text TEXT,
    backend TEXT,
    latency_sec REAL,
    chunk_count INTEGER,
    status TEXT,
    user_id INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
"""

USERS_DDL = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    nickname TEXT,
    avatar_url TEXT,
    role TEXT DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP,
    is_active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan TEXT,
    started_at TIMESTAMP,
    expires_at TIMESTAMP,
    is_active INTEGER DEFAULT 0
);
"""


def _map_role(node_role) -> str:
    if node_role == "admin":
        return "admin"
    if node_role == "pro":
        return "pro"
    return "user"


def plan_and_migrate(source: Path, target: Path, apply: bool, allow_nonempty: bool) -> dict:
    src = sqlite3.connect(source)
    src.row_factory = sqlite3.Row
    report = {
        "apply": apply,
        "users": {
            "source": 0,
            "migrated": 0,
            "skipped_no_email": 0,
            "skipped_no_password_hash": 0,
            "skipped_duplicate_email": 0,
        },
        "readings": {"source": 0, "migrated": 0, "skipped_user_not_migrated": 0},
        "subscriptions": {"source": 0, "migrated": 0, "skipped_user_not_migrated": 0},
        "chart_history": {"source": 0, "skipped_by_design": 0},
        "warnings": [],
    }
    try:
        import bcrypt  # noqa: F401
    except Exception:
        report["warnings"].append(
            "bcrypt package not installed in this environment: migrated "
            "password hashes will not verify until bcrypt is installed on the Flask side"
        )

    # ---- 目标库就绪(仅 apply 时建表写入;dry-run 只读源库规划) ----
    dst = None
    if apply:
        target.parent.mkdir(parents=True, exist_ok=True)
        dst = sqlite3.connect(target)
        dst.row_factory = sqlite3.Row
        dst.executescript(USERS_DDL + READINGS_DDL)
        if not allow_nonempty:
            existing = dst.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
            if existing:
                raise SystemExit(
                    f"target users table is not empty ({existing} rows); "
                    "refusing to migrate (use --allow-nonempty to override)"
                )

    # ---- users ----
    migrated_user_ids: dict[int, int] = {}
    seen_emails: set[str] = set()
    for row in src.execute("SELECT * FROM users ORDER BY id"):
        report["users"]["source"] += 1
        email = (row["email"] or "").strip().lower()
        if not email:
            report["users"]["skipped_no_email"] += 1
            continue
        if not row["password_hash"]:
            report["users"]["skipped_no_password_hash"] += 1
            continue
        if email in seen_emails:
            report["users"]["skipped_duplicate_email"] += 1
            continue
        seen_emails.add(email)
        migrated_user_ids[row["id"]] = row["id"]
        report["users"]["migrated"] += 1
        if dst is not None:
            dst.execute(
                "INSERT INTO users (id, email, password_hash, nickname, avatar_url, role, created_at, is_active) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
                (
                    row["id"],
                    email,
                    row["password_hash"],
                    row["nickname"] or email.split("@")[0],
                    row["avatar_url"],
                    _map_role(row["role"]),
                    row["created_at"],
                ),
            )

    # ---- readings ----
    for row in src.execute("SELECT * FROM readings ORDER BY id"):
        report["readings"]["source"] += 1
        if row["user_id"] not in migrated_user_ids:
            report["readings"]["skipped_user_not_migrated"] += 1
            continue
        report["readings"]["migrated"] += 1
        if dst is not None:
            dst.execute(
                "INSERT INTO readings (id, liupai, question, form_json, response_text, status, user_id, created_at) "
                "VALUES (?, ?, ?, ?, ?, 'ok', ?, ?)",
                (
                    row["id"],
                    row["primary_engine"] or "unknown",
                    row["summary"] or row["scenario"] or "",
                    row["chart_data"],
                    row["reading"],
                    row["user_id"],
                    row["created_at"],
                ),
            )

    # ---- subscriptions ----
    for row in src.execute("SELECT * FROM subscriptions ORDER BY id"):
        report["subscriptions"]["source"] += 1
        if row["user_id"] not in migrated_user_ids:
            report["subscriptions"]["skipped_user_not_migrated"] += 1
            continue
        report["subscriptions"]["migrated"] += 1
        if dst is not None:
            dst.execute(
                "INSERT INTO subscriptions (id, user_id, plan, started_at, expires_at, is_active) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (
                    row["id"],
                    row["user_id"],
                    row["plan"],
                    row["started_at"],
                    row["ends_at"],
                    1 if row["status"] == "active" else 0,
                ),
            )

    # ---- chart_history 只计数 ----
    n = src.execute("SELECT COUNT(*) AS c FROM chart_history").fetchone()["c"]
    report["chart_history"]["source"] = n
    report["chart_history"]["skipped_by_design"] = n

    if dst is not None:
        dst.commit()
        dst.close()
    src.close()
    return report


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(
        description="Migrate Node taixuan.db to Flask data.db (dry-run by default)"
    )
    ap.add_argument("--source", required=True, help="Node SQLite file (taixuan.db)")
    ap.add_argument("--target", required=True, help="Flask SQLite file (data.db)")
    ap.add_argument("--apply", action="store_true", help="actually write (default is dry-run)")
    ap.add_argument(
        "--allow-nonempty", action="store_true", help="allow non-empty target users table"
    )
    args = ap.parse_args(argv)

    source, target = Path(args.source), Path(args.target)
    if not source.is_file():
        print(f"error: source not found: {source}", file=sys.stderr)
        return 2
    report = plan_and_migrate(source, target, args.apply, args.allow_nonempty)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print(f"mode: {'APPLY' if args.apply else 'DRY-RUN (nothing written)'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
