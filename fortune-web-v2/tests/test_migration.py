"""Node→Flask 数据迁移脚本测试:合成 Node 库 → dry-run 不写、apply 对账。"""

import json
import sqlite3
import subprocess
import sys
from pathlib import Path

FORTUNE_DIR = Path(__file__).resolve().parent.parent
SCRIPT = FORTUNE_DIR / "scripts" / "migrate_node_to_flask.py"

NODE_DDL = """
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT,
    email TEXT,  -- 测试夹具故意不加 UNIQUE:生产源库有唯一约束,重复邮箱行靠防御逻辑跳过
    password_hash TEXT,
    nickname TEXT,
    role TEXT DEFAULT 'free',
    created_at TEXT DEFAULT (datetime('now')),
    trial_ends_at TEXT,
    pro_ends_at TEXT,
    avatar_url TEXT
);
CREATE TABLE readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    scenario TEXT NOT NULL,
    primary_engine TEXT NOT NULL,
    chart_data TEXT,
    reading TEXT NOT NULL,
    summary TEXT,
    unlocked INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan TEXT NOT NULL,
    status TEXT NOT NULL,
    amount REAL,
    started_at TEXT,
    ends_at TEXT,
    paid_at TEXT,
    mock_txn_id TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE chart_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    chart_type TEXT,
    input_json TEXT,
    output_json TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);
"""

FAKE_HASH = "$2a$10$" + "x" * 53  # bcrypt 形态串(迁移不验密码,只搬运)


def _make_node_db(path: Path) -> None:
    conn = sqlite3.connect(path)
    conn.executescript(NODE_DDL)
    conn.executemany(
        "INSERT INTO users (id, phone, email, password_hash, nickname, role) VALUES (?, ?, ?, ?, ?, ?)",
        [
            (1, "13800000001", "alice@example.com", FAKE_HASH, "Alice", "pro"),  # 可迁
            (2, "13800000002", None, FAKE_HASH, "PhoneOnly", "free"),  # 无邮箱跳过
            (3, None, "carol@example.com", None, "Carol", "free"),  # 无哈希跳过
            (4, None, "alice@example.com", FAKE_HASH, "AliceDup", "free"),  # 重复邮箱跳过
        ],
    )
    conn.executemany(
        "INSERT INTO readings (id, user_id, scenario, primary_engine, chart_data, reading, summary) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            (10, 1, "career", "bazi", '{"year": 1990}', "事业解读正文", "摘要一"),
            (11, 2, "love", "tarot", "{}", "未迁用户的解读", "摘要二"),
        ],
    )
    conn.execute(
        "INSERT INTO subscriptions (id, user_id, plan, status, started_at, ends_at) "
        "VALUES (5, 1, 'monthly', 'active', '2026-01-01', '2026-02-01')"
    )
    conn.execute(
        "INSERT INTO chart_history (id, user_id, chart_type, input_json, output_json) "
        "VALUES (7, 1, 'bazi', '{}', '{}')"
    )
    conn.commit()
    conn.close()


def _run(source: Path, target: Path, *extra: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(SCRIPT), "--source", str(source), "--target", str(target), *extra],
        capture_output=True,
        text=True,
        timeout=30,
    )


def _report(result: subprocess.CompletedProcess) -> dict:
    # 脚本在 JSON 后还打一行 mode,把第一段完整 JSON 对象抠出来
    start = result.stdout.index("{")
    end = result.stdout.index("\nmode:")
    return json.loads(result.stdout[start:end])


def test_dry_run_writes_nothing(tmp_path):
    src, dst = tmp_path / "node.db", tmp_path / "flask.db"
    _make_node_db(src)
    result = _run(src, dst)
    assert result.returncode == 0, result.stdout + result.stderr
    assert not dst.exists()
    report = _report(result)
    assert report["users"] == {
        "source": 4,
        "migrated": 1,
        "skipped_no_email": 1,
        "skipped_no_password_hash": 1,
        "skipped_duplicate_email": 1,
    }
    assert report["readings"]["migrated"] == 1
    assert report["chart_history"]["skipped_by_design"] == 1


def test_apply_migrates_with_id_preserved(tmp_path):
    src, dst = tmp_path / "node.db", tmp_path / "flask.db"
    _make_node_db(src)
    result = _run(src, dst, "--apply")
    assert result.returncode == 0, result.stdout + result.stderr

    conn = sqlite3.connect(dst)
    conn.row_factory = sqlite3.Row
    users = conn.execute("SELECT * FROM users").fetchall()
    assert len(users) == 1
    assert users[0]["id"] == 1 and users[0]["email"] == "alice@example.com"
    assert users[0]["role"] == "pro"
    assert users[0]["password_hash"] == FAKE_HASH

    readings = conn.execute("SELECT * FROM readings").fetchall()
    assert len(readings) == 1
    assert readings[0]["id"] == 10 and readings[0]["user_id"] == 1
    assert readings[0]["liupai"] == "bazi"
    assert readings[0]["response_text"] == "事业解读正文"

    subs = conn.execute("SELECT * FROM subscriptions").fetchall()
    assert len(subs) == 1 and subs[0]["is_active"] == 1 and subs[0]["plan"] == "monthly"
    conn.close()
