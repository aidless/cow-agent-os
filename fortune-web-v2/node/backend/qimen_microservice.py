"""万象 · 奇门遁甲 + 梅花易数 微服务 (端口 5002)

代理调用 metaphysics-steward CLI，通过 --mode json 获取 JSON 结果，
再提取对应的 qimen / meihua 部分返回给 Node.js 后端。
"""
from http.server import HTTPServer, BaseHTTPRequestHandler
import json
import subprocess
import sys
import os

STEWARD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           'metaphysics-steward', 'scripts')
STEWARD_PY = os.path.join(STEWARD_DIR, 'steward.py')


def _call_steward(args: list, timeout: int = 30) -> dict:
    """调用 steward.py CLI 并返回 JSON 结果。

    Args:
        args: 传给 steward.py 的命令行参数列表
        timeout: 超时秒数

    Returns:
        {'success': bool, 'data': dict|None, 'error': str|None}
    """
    cmd = [sys.executable, STEWARD_PY] + args
    try:
        result = subprocess.run(
            cmd,
            cwd=STEWARD_DIR,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        if result.returncode != 0:
            return {
                'success': False,
                'data': None,
                'error': (result.stderr or result.stdout or '未知错误').strip(),
            }
        raw = json.loads(result.stdout)
        return {'success': True, 'data': raw, 'error': None}
    except subprocess.TimeoutExpired:
        return {'success': False, 'data': None, 'error': '排盘超时（30 秒）'}
    except json.JSONDecodeError as e:
        return {
            'success': False,
            'data': None,
            'error': f'JSON 解析失败: {e}',
        }
    except Exception as e:
        return {'success': False, 'data': None, 'error': str(e)}


class Handler(BaseHTTPRequestHandler):
    """HTTP 请求处理器"""

    def _send_json(self, data: dict, status: int = 200) -> None:
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_body(self) -> dict:
        length = int(self.headers.get('Content-Length', 0))
        if length == 0:
            return {}
        return json.loads(self.rfile.read(length))

    def log_message(self, format, *args):
        """简洁日志格式"""
        sys.stderr.write(
            f'[qimen:{self.log_date_time_string()}] '
            f'{self.command} {self.path} → {args[1]}\n'
        )

    def do_OPTIONS(self):
        """CORS 预检"""
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_GET(self):
        if self.path == '/health':
            self._send_json({
                'loaded': os.path.exists(STEWARD_PY),
                'steward_py': STEWARD_PY,
                'modes': ['qimen', 'meihua'],
            })
        else:
            self._send_json({'error': 'Not found'}, 404)

    def do_POST(self):
        if self.path == '/qimen':
            self._handle_qimen()
        elif self.path == '/meihua':
            self._handle_meihua()
        else:
            self._send_json({'error': 'Not found'}, 404)

    def _handle_qimen(self) -> None:
        """奇门遁甲排盘。

        使用 --mode json 输出所有引擎结果，然后提取 qimen 部分。
        """
        body = self._read_body()
        year = int(body.get('year', datetime.now().year))
        month = int(body.get('month', 1))
        day = int(body.get('day', 1))
        hour = int(body.get('hour', 0))
        minute = int(body.get('minute', 0))

        birthdate = f'{year}-{month:02d}-{day:02d} {hour:02d}:{minute:02d}'

        result = _call_steward([
            '--birthdate', birthdate,
            '--sex', '1',
            '--mode', 'json',
        ])

        if not result['success']:
            self._send_json(result, 500)
            return

        qimen_data = result['data'].get('qimen')
        if qimen_data is None:
            self._send_json({
                'success': False,
                'error': '引擎返回中未找到 qimen 数据',
            }, 500)
            return

        self._send_json({
            'success': True,
            'chart': qimen_data,
            'config': result['data'].get('config'),
        })

    def _handle_meihua(self) -> None:
        """梅花易数报数起卦。

        使用 --mode json 输出所有引擎结果，然后提取 meihua 部分。
        """
        body = self._read_body()
        num1 = body.get('num1')
        num2 = body.get('num2')
        num3 = body.get('num3')

        cmd = [sys.executable, STEWARD_PY, '--mode', 'json']
        if num1 is not None and num2 is not None and num3 is not None:
            cmd += ['--numbers', str(int(num1)), str(int(num2)), str(int(num3))]

        try:
            result = subprocess.run(
                cmd,
                cwd=STEWARD_DIR,
                capture_output=True,
                text=True,
                timeout=30,
            )
            if result.returncode != 0:
                self._send_json({
                    'success': False,
                    'error': (result.stderr or result.stdout or '未知错误').strip(),
                }, 500)
                return
            data = json.loads(result.stdout) if result.stdout.strip() else {}
            # 只返回 meihua 部分
            meihua_data = data.get('meihua', data)
        except subprocess.TimeoutExpired:
            self._send_json({'success': False, 'error': '起卦超时（30 秒）'}, 500)
            return
        except json.JSONDecodeError as e:
            self._send_json({'success': False, 'error': f'JSON 解析失败: {e}'}, 500)
            return
        except Exception as e:
            self._send_json({'success': False, 'error': str(e)}, 500)
            return

        self._send_json({'success': True, 'chart': meihua_data})


# 需要在函数体中使用 datetime
from datetime import datetime  # noqa: E402


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5002
    server = HTTPServer(('0.0.0.0', port), Handler)
    print(f'[奇门梅花微服务] http://0.0.0.0:{port}')
    print(f'[steward] {STEWARD_PY}')
    server.serve_forever()
