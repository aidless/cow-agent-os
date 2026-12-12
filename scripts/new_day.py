#!/usr/bin/env python3
"""创建当天的每日记忆文件 memory/YYYY-MM-DD.md(已存在则不覆盖)。

用法:
    python scripts/new_day.py [YYYY-MM-DD] [工作区根目录]

不带日期默认今天;不带根目录默认脚本上一级目录。
模板来源:memory/ 目录下的 YYYY-MM-DD.md 示例文件(复制后改名);
没有示例文件时用内置最小骨架。已存在当天文件时打印路径直接退出(0),
不覆盖已有内容。
"""

from __future__ import annotations

import re
import sys
from datetime import date
from pathlib import Path

SKELETON = """# {date} 每日记忆

## 今天做了什么

- 

## 证据在哪

- 

## 明天接什么

- 
"""

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def main(argv: list[str]) -> int:
    args = argv[1:]
    day = date.today().isoformat()
    root = Path(__file__).resolve().parent.parent
    if args and DATE_RE.match(args[0]):
        day = args[0]
        args = args[1:]
    elif args and not args[0].startswith("-"):
        print(f"error: bad date format (want YYYY-MM-DD): {args[0]}", file=sys.stderr)
        return 2
    if args:
        root = Path(args[0]).expanduser()
    if not root.is_dir():
        print(f"error: workspace root does not exist: {root}", file=sys.stderr)
        return 2

    memory_dir = root / "memory"
    memory_dir.mkdir(parents=True, exist_ok=True)
    target = memory_dir / f"{day}.md"
    if target.exists():
        print(f"exists: {target}")
        return 0

    example = memory_dir / "YYYY-MM-DD.md"
    if example.is_file():
        content = example.read_text(encoding="utf-8")
    else:
        content = SKELETON.format(date=day)
    target.write_text(content, encoding="utf-8")
    print(f"created: {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
