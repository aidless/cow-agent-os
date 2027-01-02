"use strict";
// 生产服务冒烟测试:真起 server.js(端口 5199),打三个代表性端点后关停。
// 覆盖:首页可达、无鉴权接口正常返回、支付关闭门(paymentsClosed)真的 410、
// 登录拦截真的 401。需要 npm ci 装依赖;better-sqlite3 构造失败则整组 skip
// (本地未装依赖时不算失败,但 CI 装依赖后是硬闸)。
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");

const PORT = 5199;
const BASE = `http://127.0.0.1:${PORT}`;
let child = null;
let started = false;

function depsReady() {
  try {
    const DB = require("better-sqlite3");
    new DB(":memory:").close();
    return true;
  } catch {
    return false;
  }
}

before(async () => {
  if (!depsReady()) return;
  const serverPath = path.join(__dirname, "..", "server.js");
  child = spawn(process.execPath, [serverPath], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: "ignore",
  });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.status === 200) {
        started = true;
        break;
      }
    } catch {
      // 还没起来,继续等
    }
    await new Promise((res) => setTimeout(res, 300));
  }
});

after(() => {
  if (child) child.kill("SIGTERM");
});

test("首页可达", { skip: !depsReady() && "better-sqlite3 unavailable (run npm ci)" }, async () => {
  assert.equal(started, true, "server did not come up within 15s");
  const r = await fetch(`${BASE}/`);
  assert.equal(r.status, 200);
});

test("塔罗牌阵接口无需登录", { skip: !depsReady() && "better-sqlite3 unavailable (run npm ci)" }, async () => {
  const r = await fetch(`${BASE}/api/tarot/spreads`);
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.code, 0);
  assert.ok(Array.isArray(body.data.spreads) && body.data.spreads.length > 0);
});

test("支付关闭门:未开 FEATURE_PAYMENTS 时下单被 410 拒", { skip: !depsReady() && "better-sqlite3 unavailable (run npm ci)" }, async () => {
  const r = await fetch(`${BASE}/api/payment/create-order`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan: "monthly" }),
  });
  assert.equal(r.status, 410);
  const body = await r.json();
  assert.equal(body.code, 4003);
});

test("历史记录未登录被 401 拒", { skip: !depsReady() && "better-sqlite3 unavailable (run npm ci)" }, async () => {
  const r = await fetch(`${BASE}/api/v2/readings`);
  assert.equal(r.status, 401);
});

test("解读接口缺少请求体时返回场景校验错误", { skip: !depsReady() && "better-sqlite3 unavailable (run npm ci)" }, async () => {
  const res = await fetch(`${BASE}/api/v2/reading`, { method: "POST" });
  assert.equal((await res.json()).code, 4220);
});
