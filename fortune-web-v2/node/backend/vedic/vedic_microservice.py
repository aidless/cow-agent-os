"""
vedic_microservice.py — 吠陀占星微服务
基于 vedic-calculator 引擎的 HTTP 包装
"""
import os, sys, json
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs
import traceback

# 添加 vedic 模块路径
VEDIC_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, VEDIC_DIR)

# 初始化 swisseph 星历表路径
import swisseph as swe
EPHE_PATH = os.path.join(VEDIC_DIR, 'ephe')
swe.set_ephe_path(EPHE_PATH)

# 导入核心引擎
try:
    from engine import calculate_full_chart
    ENGINE_OK = True
except Exception as e:
    print(f"❌ Vedic 引擎加载失败: {e}", file=sys.stderr)
    traceback.print_exc(file=sys.stderr)
    ENGINE_OK = False


def cors_headers():
    return {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Content-Type': 'application/json; charset=utf-8',
    }


class VedicHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass  # 静默日志

    def do_OPTIONS(self):
        self.send_response(200)
        for k, v in cors_headers().items():
            self.send_header(k, v)
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/health':
            self.json_response({'status': 'ok', 'engine': 'vedic-calculator', 'loaded': ENGINE_OK})
        elif path == '/info':
            self.json_response({
                'engine': 'vedic-calculator',
                'loaded': ENGINE_OK,
                'ayanamsa': 'True Chitra (Lahiri)',
                'endpoints': ['POST /calculate', 'GET /health'],
            })
        else:
            self.json_response({'error': 'Not Found'}, 404)

    def do_POST(self):
        path = urlparse(self.path).path
        if path == '/calculate':
            self.handle_calculate()
        elif path == '/transit':
            self.handle_transit()
        else:
            self.json_response({'error': 'Not Found'}, 404)

    def handle_calculate(self):
        try:
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length)
            data = json.loads(body.decode('utf-8'))

            year = int(data.get('year'))
            month = int(data.get('month'))
            day = int(data.get('day'))
            hour = int(data.get('hour', 0))
            minute = int(data.get('minute', 0))
            lat = float(data.get('lat', 36.19))      # 默认泰安
            lon = float(data.get('lon', 117.13))     # 默认泰安
            tz_str = data.get('tz', 'Asia/Shanghai')

            chart = calculate_full_chart(year, month, day, hour, minute, lat, lon, tz_str)
            self.json_response({'success': True, 'chart': chart})
        except Exception as e:
            self.json_response({
                'success': False,
                'error': str(e),
                'trace': traceback.format_exc(),
            }, 500)

    def handle_transit(self):
        try:
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length) if content_length > 0 else b'{}'
            data = json.loads(body.decode('utf-8'))
            lagna_sign_idx = int(data.get('lagna_sign_idx', 0))
            moon_sign_idx = int(data.get('moon_sign_idx', 3))
            tz_str = data.get('tz', 'Asia/Shanghai')

            from transit import calc_transit
            transits = calc_transit(lagna_sign_idx, moon_sign_idx, tz_str)
            self.json_response({'success': True, 'transits': transits})
        except Exception as e:
            self.json_response({
                'success': False,
                'error': str(e),
            }, 500)

    def json_response(self, data, status=200):
        self.send_response(status)
        for k, v in cors_headers().items():
            self.send_header(k, v)
        body = json.dumps(data, ensure_ascii=False, default=str).encode('utf-8')
        self.send_header('Content-Length', len(body))
        self.end_headers()
        self.wfile.write(body)


def main():
    port = int(os.environ.get('VEDIC_PORT', 5001))
    server = HTTPServer(('0.0.0.0', port), VedicHandler)
    print(f"🌟 Vedic 微服务已启动: http://0.0.0.0:{port}")
    print(f"   引擎状态: {'✅' if ENGINE_OK else '❌'}")
    print(f"   星历表: {EPHE_PATH}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n🛑 关闭服务")
        server.shutdown()


if __name__ == '__main__':
    main()
