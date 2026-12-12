# -*- coding: utf-8 -*-
"""测试隔离:每个测试开始前把被测试文件 import 时改过的全局状态恢复原值。

背景:phase2-7 的测试在模块 import 时就执行 _setup(),把
user_system.DB_PATH / get_conn、app.get_db、TAIXUAN_DB_PATH 等改成自己
的临时库。单进程跑全套时后 import 的文件会覆盖先运行的测试所需状态,
导致互相干扰(2026-12 前全量单跑 43 红、逐文件跑只有约 30 红)。

做法:
1. 本文件在所有测试模块之前被导入,在这里快照 pristine 全局值;
2. 每个测试的 setup 阶段(hook 先于模块的 setup_function/setUp)恢复它们;
3. 各 phase 文件用 setup_function 在每个测试前重新指向自己的临时库。

这样 `pytest tests/` 单进程全量跑与逐文件跑结果一致。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import pytest  # noqa: E402

import app as _app_module  # noqa: E402
import user_system as _user_system  # noqa: E402

_PRISTINE = {
    "user_db_path": _user_system.DB_PATH,
    "lockout_max": _user_system.LOCKOUT_MAX_ATTEMPTS,
    "get_conn": _user_system.get_conn,
    "app_get_db": _app_module.get_db,
    "app_db_path": _app_module.DB_PATH,
}
_ENV_KEYS = ("TAIXUAN_DB_PATH", "TAIXUAN_LOCKOUT_MAX_ATTEMPTS")
_ENV_SNAPSHOT = {k: os.environ[k] for k in _ENV_KEYS if k in os.environ}


def _restore_pristine():
    _user_system.DB_PATH = _PRISTINE["user_db_path"]
    _user_system.LOCKOUT_MAX_ATTEMPTS = _PRISTINE["lockout_max"]
    _user_system.get_conn = _PRISTINE["get_conn"]
    _app_module.get_db = _PRISTINE["app_get_db"]
    _app_module.DB_PATH = _PRISTINE["app_db_path"]
    for key in _ENV_KEYS:
        if key in _ENV_SNAPSHOT:
            os.environ[key] = _ENV_SNAPSHOT[key]
        else:
            os.environ.pop(key, None)


@pytest.hookimpl(wrapper=True)
def pytest_runtest_setup(item):
    # 用 wrapper:先恢复全局值,再让默认流程执行
    # 模块的 setup_function / TestCase.setUp(它们会重新指向各自的临时库)。
    _restore_pristine()
    yield
