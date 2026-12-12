"""check_workspace.py 的行为测试:干净模板过、注入违规必红(两个方向都钉)。

用例矩阵:
- 模板原样复制        -> exit 0(占位符只警告,不算失败)
- 删掉必备文件        -> exit 1 且点名缺哪个
- MEMORY.md 植入假 key -> exit 1 且点名 secret
- AGENT.md 清空       -> exit 1(空文件 + 无 frontmatter)
- 根目录不存在        -> exit 2
"""

import shutil
import subprocess
import sys
from pathlib import Path

TEMPLATE_ROOT = Path(__file__).resolve().parent.parent
CHECKER = TEMPLATE_ROOT / "scripts" / "check_workspace.py"


def _fresh_copy(tmp_path: Path) -> Path:
    dest = tmp_path / "ws"
    shutil.copytree(TEMPLATE_ROOT, dest, ignore=shutil.ignore_patterns("tests", "__pycache__"))
    return dest


def _run(root: Path) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(CHECKER), str(root)],
        capture_output=True,
        text=True,
        timeout=30,
    )


def test_clean_template_passes(tmp_path):
    result = _run(_fresh_copy(tmp_path))
    assert result.returncode == 0, result.stdout + result.stderr


def test_missing_required_file_fails(tmp_path):
    ws = _fresh_copy(tmp_path)
    (ws / "RULE.md").unlink()
    result = _run(ws)
    assert result.returncode == 1
    assert "RULE.md" in result.stdout


def test_planted_secret_fails(tmp_path):
    ws = _fresh_copy(tmp_path)
    fake_key = "sk-" + "a" * 24  # 样式像 OpenAI key,运行时拼接,不在模板文件里留字面量
    with (ws / "MEMORY.md").open("a", encoding="utf-8") as f:
        f.write(f'\nAPI_KEY="{fake_key}"\n')
    result = _run(ws)
    assert result.returncode == 1
    assert "secret" in result.stdout.lower()


def test_emptied_agent_md_fails(tmp_path):
    ws = _fresh_copy(tmp_path)
    (ws / "AGENT.md").write_text("", encoding="utf-8")
    result = _run(ws)
    assert result.returncode == 1


def test_missing_root_is_usage_error(tmp_path):
    result = _run(tmp_path / "no-such-dir")
    assert result.returncode == 2

def test_pem_header_discussion_passes(tmp_path):
    """文档里讨论 PEM 头格式(只提头、无正文)不是泄漏,不应误报。"""
    ws = _fresh_copy(tmp_path)
    header = "-----BEGIN " + "RSA PRIVATE KEY-----"
    with (ws / "MEMORY.md").open("a", encoding="utf-8") as f:
        f.write(f"\n注意旧 PEM 头 {header} 是 PKCS#1 风格,和新头不同。\n")
    result = _run(ws)
    assert result.returncode == 0, result.stdout + result.stderr


def test_real_pem_block_fails(tmp_path):
    """头后面跟一长段 base64 正文 = 真私钥块形态,必须判红。"""
    ws = _fresh_copy(tmp_path)
    header = "-----BEGIN " + "RSA PRIVATE KEY-----"
    body = "QUJDREVGR0hJSktMTU5PUFFSU1RVVldZWVo" * 2  # 70 字符的 base64 形态串
    with (ws / "MEMORY.md").open("a", encoding="utf-8") as f:
        f.write(f"\n{header}\n{body}\n-----END RSA PRIVATE KEY-----\n")
    result = _run(ws)
    assert result.returncode == 1
    assert "PEM" in result.stdout

