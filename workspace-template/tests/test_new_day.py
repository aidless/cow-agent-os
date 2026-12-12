"""new_day.py:建当日记忆文件,不覆盖已有,日期格式坏了拒收。"""

import shutil
import subprocess
import sys
from pathlib import Path

TEMPLATE_ROOT = Path(__file__).resolve().parent.parent
NEW_DAY = TEMPLATE_ROOT / "scripts" / "new_day.py"


def _fresh_copy(tmp_path: Path) -> Path:
    dest = tmp_path / "ws"
    shutil.copytree(TEMPLATE_ROOT, dest, ignore=shutil.ignore_patterns("tests", "__pycache__"))
    copied_script = dest / "scripts" / "new_day.py"
    return dest, copied_script


def _run(script: Path, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(script), *args],
        capture_output=True,
        text=True,
        timeout=30,
    )


def test_creates_day_file_from_example(tmp_path):
    _ws, script = _fresh_copy(tmp_path)
    result = _run(script, "2026-12-12", str(tmp_path / "ws"))
    assert result.returncode == 0, result.stdout + result.stderr
    created = tmp_path / "ws" / "memory" / "2026-12-12.md"
    assert created.is_file()
    assert "今天做了什么" in created.read_text(encoding="utf-8")


def test_existing_day_file_not_overwritten(tmp_path):
    ws, script = _fresh_copy(tmp_path)
    target = ws / "memory" / "2026-12-12.md"
    target.write_text("哨兵内容不要动\n", encoding="utf-8")
    result = _run(script, "2026-12-12", str(ws))
    assert result.returncode == 0
    assert target.read_text(encoding="utf-8") == "哨兵内容不要动\n"


def test_bad_date_rejected(tmp_path):
    _ws, script = _fresh_copy(tmp_path)
    result = _run(script, "2026/12/12", str(tmp_path / "ws"))
    assert result.returncode == 2
