"""analytics dashboard 必须鉴权:未登录 401、普通用户 403、管理员 200。

背景:该接口早期无鉴权,任何人都能读站点流量统计。
"""

import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _setup():
    fd, db_path = tempfile.mkstemp(suffix=".db", prefix="taixuan_dashboard_")
    os.close(fd)
    os.unlink(db_path)
    os.environ["TAIXUAN_DB_PATH"] = db_path

    import user_system

    user_system.DB_PATH = db_path
    user_system.init_db()

    import app as app_module

    def unified_get_db():
        import sqlite3

        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        return conn

    app_module.get_db = unified_get_db

    def _test_get_conn():
        import sqlite3

        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        return conn

    user_system.get_conn = _test_get_conn

    # analytics 表(aggregate_dashboard 读取,缺表会走异常分支)
    import analytics

    analytics.init_analytics()

    return user_system, app_module, db_path


user_system, app_module, db_path = _setup()


def setup_function(function):
    # conftest 在每个测试前已恢复全局值;这里重新指向本文件的新临时库
    global user_system, app_module, db_path
    user_system, app_module, db_path = _setup()


def _register(client, email):
    r = client.post("/api/v2/auth/register", json={"email": email, "password": "GoodPass1"})
    assert r.status_code == 200, r.get_json()
    return r.get_json()["access_token"], r.get_json()["user_id"]


def test_dashboard_rejects_anonymous():
    client = app_module.app.test_client()
    r = client.get("/api/v2/analytics/dashboard")
    assert r.status_code == 401, r.get_json()


def test_dashboard_rejects_non_admin():
    client = app_module.app.test_client()
    token, _ = _register(client, "plain@example.com")
    r = client.get("/api/v2/analytics/dashboard", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403, r.get_json()


def test_dashboard_allows_admin():
    client = app_module.app.test_client()
    token, user_id = _register(client, "boss@example.com")
    conn = user_system.get_conn()
    conn.execute("UPDATE users SET role = 'admin' WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()
    r = client.get("/api/v2/analytics/dashboard", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.get_json()
