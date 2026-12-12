#!/usr/bin/env python3
"""工作区一键体检:只做三类机器能判的事——结构完整、无明文密钥、非空。

用法:
    python scripts/check_workspace.py [工作区根目录]

不带参数时默认体检脚本所在目录的上一级(scripts/ 的父目录)。

退出码:
    0  通过(可以有警告,比如占位符未填完)
    1  硬性失败:缺必备文件/目录、文件几乎为空、疑似明文密钥、AGENT.md 无 frontmatter
    2  路径不存在或不是目录

只依赖标准库。密钥检测是启发式(样式匹配),目的是拦住手滑把 key 粘进
Markdown,其余"看起来像密钥"的误报请在文档里改用「环境变量名」指代,
不要写示例明文。
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

REQUIRED_FILES = [
    "AGENT.md",
    "RULE.md",
    "WORKFLOW.md",
    "MEMORY.md",
    "USER.md",
    "AGENT_HISTORY.md",
]
REQUIRED_DIRS = ["memory", "scripts"]

# (正则, 标签) —— 命中即硬失败。在文档里引用这些模式本身时注意避开字面量。
SECRET_PATTERNS = [
    (re.compile(r"sk-[A-Za-z0-9_\-]{16,}"), "OpenAI-style API key (sk-...)"),
    (re.compile(r"AKIA[0-9A-Z]{16}"), "AWS access key id"),
    (
        re.compile(r"(?i)(api[_-]?key|secret|password)\s*[:=]\s*['\"][^'\"{}\s]{12,}['\"]"),
        "assigned credential literal",
    ),
]
PLACEHOLDER_RE = re.compile(r"\{\{[A-Z0-9_]+\}\}")
# PEM 私钥块:头之后仅隔空白跟一长段 base64(真块形态)。只提头不带正文的文档文本不命中。
PEM_RE = re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----\s+[A-Za-z0-9+/=]{40,}")
MIN_LINES = 3


def _scan_file(path: Path, root: Path, fails: list, placeholder_count: int) -> int:
    rel = path.relative_to(root).as_posix()
    try:
        text = path.read_text(encoding="utf-8", errors="ignore")
    except OSError as e:
        fails.append(f"{rel}: cannot read ({e})")
        return placeholder_count
    if len([ln for ln in text.splitlines() if ln.strip()]) < MIN_LINES:
        fails.append(f"{rel}: essentially empty (<{MIN_LINES} non-empty lines)")
    for m in PEM_RE.finditer(text):
        lineno = text.count("\n", 0, m.start()) + 1
        fails.append(f"{rel}:{lineno}: suspected secret (PEM private key block)")
    for lineno, line in enumerate(text.splitlines(), 1):
        for pat, label in SECRET_PATTERNS:
            for _m in pat.finditer(line):
                # 占位符与脱敏写法不算泄漏:{{...}} 或 *** 开头的掩码值
                if "{{" in _m.group(0) or "***" in _m.group(0):
                    continue
                fails.append(f"{rel}:{lineno}: suspected secret ({label})")
    return placeholder_count + len(PLACEHOLDER_RE.findall(text))


def check(root: Path) -> tuple[list, list]:
    fails: list[str] = []
    warns: list[str] = []

    for name in REQUIRED_FILES:
        if not (root / name).is_file():
            fails.append(f"missing required file: {name}")
    for name in REQUIRED_DIRS:
        if not (root / name).is_dir():
            fails.append(f"missing required directory: {name}/")

    scan_targets: list[Path] = [root / n for n in REQUIRED_FILES if (root / n).is_file()]
    memory_dir = root / "memory"
    if memory_dir.is_dir():
        scan_targets += sorted(memory_dir.glob("*.md"))

    placeholders = 0
    for fp in scan_targets:
        placeholders = _scan_file(fp, root, fails, placeholders)

    agent_md = root / "AGENT.md"
    if agent_md.is_file():
        head = agent_md.read_text(encoding="utf-8", errors="ignore").lstrip()
        if not head.startswith("---"):
            fails.append("AGENT.md: missing YAML frontmatter (---)")

    if placeholders:
        warns.append(
            f"{placeholders} unfilled {{{{PLACEHOLDER}}}} remain — template not personalized yet"
        )
    return fails, warns


def main(argv: list[str]) -> int:
    if len(argv) > 2:
        print("usage: check_workspace.py [workspace_root]", file=sys.stderr)
        return 2
    if len(argv) == 2:
        root = Path(argv[1]).expanduser()
    else:
        root = Path(__file__).resolve().parent.parent
    if not root.is_dir():
        print(
            f"error: workspace root does not exist or is not a directory: {root}", file=sys.stderr
        )
        return 2

    fails, warns = check(root)
    for w in warns:
        print(f"[WARN] {w}")
    for f in fails:
        print(f"[FAIL] {f}")
    print(f"check_workspace: {root} — {len(fails)} failed, {len(warns)} warning(s)")
    if fails:
        print("RESULT: FAIL")
        return 1
    print("RESULT: OK")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
