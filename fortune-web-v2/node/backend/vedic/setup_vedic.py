"""
setup_vedic.py — 一键安装 vedic-calculator 依赖
"""
import subprocess, sys, os

REQUIRED = [
    ("pysweph", ">=2.10.3.5", []),
    ("pytz", ">=2024.1", []),
    ("numpy", "", []),
    ("geocoder", "", []),
    ("geopy", "", []),
    ("requests", "", []),
    ("timezonefinder", "", []),
    ("python-dateutil", "", []),
    ("dashaflow", ">=0.3", ["--no-deps"]),
    ("PyJHora", "==4.8.6", []),
]

def log(msg, level="INFO"):
    icons = {"INFO": "ℹ", "OK": "✓", "WARN": "!", "ERR": "✗"}
    print(f"  {icons.get(level, '·')} {msg}", flush=True)

def main():
    log("开始安装 vedic-calculator 依赖", "INFO")
    for pkg, ver, extra in REQUIRED:
        spec = pkg + ver
        cmd = [sys.executable, "-m", "pip", "install", spec] + extra
        try:
            log(f"安装 {spec} ...", "INFO")
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
            if r.returncode == 0:
                log(f"{pkg} 安装成功", "OK")
            else:
                log(f"{pkg} 失败: {r.stderr[:200]}", "ERR")
        except Exception as e:
            log(f"{pkg} 异常: {e}", "ERR")

    # 复制 .se1 星历文件到 PyJHora
    try:
        import PyJHora, os
        pj_dir = os.path.dirname(PyJHora.__file__)
        ephe_src = os.path.join(os.path.dirname(__file__), 'ephe')
        ephe_dst = os.path.join(pj_dir, 'ephe')
        os.makedirs(ephe_dst, exist_ok=True)
        for f in os.listdir(ephe_src):
            if f.endswith('.se1'):
                src = os.path.join(ephe_src, f)
                dst = os.path.join(ephe_dst, f)
                if not os.path.exists(dst):
                    import shutil
                    shutil.copy(src, dst)
                    log(f"复制星历文件 {f}", "OK")
    except Exception as e:
        log(f"星历文件复制: {e}", "WARN")

    log("依赖安装完成", "OK")

if __name__ == "__main__":
    main()
