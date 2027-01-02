/**
 * 万象 v2.1 — 主后端
 * 6 Tab: 八字紫微 / 吠陀占星 / 塔罗 / 六爻 / 合盘 / AI 问答
 * 吠陀部分代理到 Python 微服务 (5001)
 * v2.1: 加入用户系统（Free / Trial / Pro）+ 配额 + 支付
 */
const express = require('express');
const path = require('path');
const cors = require('cors');
const axios = require('axios');
const rateLimit = require('express-rate-limit');
require('dotenv').config({ path: path.join(__dirname, '.env') });

// 引擎
const { runChart, formatBaziSummary, formatZiweiSummary } = require('./engines/chart-engine');
const { drawCards, getSpreads } = require('./engines/tarot-engine');
const { divine } = require('./engines/liuyao-engine');
const { handleChat, clearSession } = require('./engines/ai-engine');

// v2.1 新增
require('./db'); // 触发初始化
const userEngine = require('./engines/user-engine');
const verifyCodeEngine = require('./engines/verifycode-engine');
const quotaEngine = require('./engines/quota-engine');
const paymentEngine = require('./engines/payment-engine');
const { authOptional, authRequired, quotaGuard, send, getClientIp } = require('./engines/auth-middleware');

// 个人主体不提供任何收费服务：支付/订阅路由默认全部关闭（FEATURE_PAYMENTS=1 才放行）
const FEATURE_PAYMENTS = process.env.FEATURE_PAYMENTS === '1';
function paymentsClosed(req, res, next) {
  if (FEATURE_PAYMENTS) return next();
  return send(res, 4003, null, '本站为个人学习与文化演示，不提供任何付费服务', 410);
}
const { ROLE, ACTION } = quotaEngine;

const app = express();
const PORT = process.env.PORT || 3000;
const VEDIC_URL = process.env.VEDIC_URL || 'http://127.0.0.1:5001';
const QIMEN_URL = process.env.QIMEN_URL || 'http://127.0.0.1:5002';

// 隐藏框架指纹
app.disable('x-powered-by');

// CORS: 允许本站 + 营销页域名；Production 改为具体域名
app.use(cors({
  origin: ['http://47.98.106.182:3000', 'http://localhost:3000'],
  methods: ['GET', 'POST'],
  credentials: true,
}));

// auth 路由全局速率限制（10次/分钟/IP，在 body 解析之前）
app.use('/api/auth', rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  handler: (req, res) => res.status(429).json({ code: 429, message: '请求过于频繁，请 1 分钟后重试' }),
  standardHeaders: false,
  legacyHeaders: false,
}));

app.use(express.json());
// Express 5 leaves the body undefined for requests the parser skips.
// Keep the Express 4 empty-object contract for the existing API validators.
app.use('/api', (req, res, next) => {
  if (req.body === undefined) req.body = {};
  next();
});

// ── 安全响应头 ──
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' https://*.qq.com https://*.weiyun.com https://res.wx.qq.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' http://*:* https://*:* ws://*:*; img-src 'self' data: blob: https:; media-src 'self' data: blob:; frame-src 'self' https://*.qq.com https://open.weixin.qq.com;");
  next();
});

app.use(express.static(path.join(__dirname, '..', 'public')));

// 鉴权：所有请求都先解析 token（不强制）
app.use(authOptional);

// ════════════════════════════════════════════════
//  v2.0 · 场景化解读 API（小程序专用）
// ════════════════════════════════════════════════

const readingEngine = require('./engines/reading-engine');

// 生成场景化解读
app.post('/api/v2/reading', authOptional, async (req, res) => {
  try {
    const { scenario, birthDate, birthTime, gender, question } = req.body;
    
    // 参数校验
    const validScenarios = ['career', 'love', 'timing', 'self', 'random'];
    if (!validScenarios.includes(scenario)) {
      return send(res, 4220, null, '无效的场景');
    }
    
    if (!birthDate || !birthDate.year || !birthDate.month || !birthDate.day) {
      return send(res, 4220, null, '请提供完整的出生日期');
    }
    
    // 生成解读
    const userId = req.user?.userId || getClientIp(req);
    const result = await readingEngine.generateReading(
      { scenario, birthDate, birthTime, gender, question },
      userId
    );
    
    // 存储到数据库（如果有用户）
    let readingId = null;
    if (req.user?.userId) {
      const db = require('./db').db;
      const stmt = db.prepare(`
        INSERT INTO readings (user_id, scenario, primary_engine, chart_data, reading, summary, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const info = stmt.run(
        req.user.userId,
        scenario,
        result.primary,
        JSON.stringify(result.chartData),
        result.reading,
        result.summary,
        new Date().toISOString()
      );
      readingId = info.lastInsertRowid;
    }
    
    return send(res, 0, {
      id: readingId,
      ...result
    }, 'ok');
  } catch (e) {
    console.error('[/api/v2/reading]', e);
    return send(res, 5000, null, '生成解读失败: ' + e.message);
  }
});

// 获取历史记录
app.get('/api/v2/readings', authRequired, (req, res) => {
  try {
    const db = require('./db').db;
    const readings = db.prepare(`
      SELECT id, scenario, primary_engine, reading, summary, created_at
      FROM readings WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 50
    `).all(req.user.userId);
    
    return send(res, 0, readings, 'ok');
  } catch (e) {
    console.error('[/api/v2/readings]', e);
    return send(res, 5000, null, '获取历史失败');
  }
});

// 获取单个解读
app.get('/api/v2/reading/:id', authRequired, (req, res) => {
  try {
    const db = require('./db').db;
    const reading = db.prepare(`
      SELECT * FROM readings WHERE id = ? AND user_id = ?
    `).get(req.params.id, req.user.userId);
    
    if (!reading) {
      return send(res, 4040, null, '解读不存在');
    }
    
    return send(res, 0, reading, 'ok');
  } catch (e) {
    console.error('[/api/v2/reading/:id]', e);
    return send(res, 5000, null, '获取解读失败');
  }
});

// ════════════════════════════════════════════════
//  v2.1 · 认证 API（含速率限制）
// ════════════════════════════════════════════════

// 发送验证码
app.post('/api/auth/send-code', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!userEngine.isValidPhone(userEngine.normalizePhone(phone))) {
      return send(res, 4220, null, '手机号格式不正确');
    }
    const ph = userEngine.normalizePhone(phone);
    const result = await verifyCodeEngine.generate(ph);
    // Mock 模式：直接返回验证码方便联调（生产应删掉 mock_code）
    return send(res, 0, {
      mock_code: result.code,
      expires_in: verifyCodeEngine.EXPIRE_SECONDS,
      cooldown: result.cooldown,
    }, '验证码已发送（控制台 / mock_code 字段）');
  } catch (e) {
    if (e.cooldown) {
      return send(res, 4220, { cooldown: e.cooldown }, e.message);
    }
    console.error('[/api/auth/send-code]', e);
    return send(res, 5000, null, e.message || '发送失败');
  }
});

// 注册
app.post('/api/auth/register', async (req, res) => {
  try {
    const { phone, code, password, nickname } = req.body;
    const result = await userEngine.register({ phone, code, password, nickname });
    if (!result.ok) {
      return send(res, result.code || 4220, null, result.message);
    }
    return send(res, 0, {
      token: result.token,
      user: result.user,
    }, '注册成功，欢迎加入万象');
  } catch (e) {
    console.error('[/api/auth/register]', e);
    return send(res, 5000, null, e.message || '注册失败');
  }
});

// 登录
app.post('/api/auth/login', async (req, res) => {
  try {
    const { phone, password } = req.body;
    const result = await userEngine.login({ phone, password });
    if (!result.ok) {
      return send(res, result.code || 4220, null, result.message);
    }
    return send(res, 0, {
      token: result.token,
      user: result.user,
    }, '登录成功');
  } catch (e) {
    console.error('[/api/auth/login]', e);
    return send(res, 5000, null, e.message || '登录失败');
  }
});

// 退出登录（前端清 token 即可，此端点仅返回成功）
app.post('/api/auth/logout', (req, res) => {
  return send(res, 0, null, '已退出登录');
});

// ── 微信小程序一键登录 ──
app.post('/api/auth/wx-login', async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) return send(res, 4220, null, '缺少 code 参数');
    
    // 调用微信接口换取 openid（需要 AppID + AppSecret）
    // 生产环境必须替换为真实 AppID/Secret
    const WX_APPID = process.env.WX_APPID || '';
    const WX_SECRET = process.env.WX_SECRET || '';
    
    if (!WX_APPID || !WX_SECRET) {
      // Mock 模式：微信审核未通过时用虚拟 openid
      const mockOpenid = 'wx_' + code.slice(-8);
      const user = await userEngine.findOrCreateByOpenid(mockOpenid);
      const token = userEngine.signToken({ userId: user.id, role: user.role });
      return send(res, 0, { token, user }, '微信登录成功（Mock）');
    }
    
    const wxResp = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
      params: { appid: WX_APPID, secret: WX_SECRET, js_code: code, grant_type: 'authorization_code' },
      timeout: 5000,
    });
    
    if (wxResp.data.errcode) {
      return send(res, 5000, null, '微信登录失败: ' + wxResp.data.errmsg);
    }
    
    const openid = wxResp.data.openid;
    const user = await userEngine.findOrCreateByOpenid(openid);
    const token = userEngine.issueToken(user);
    return send(res, 0, { token, user }, '微信登录成功');
  } catch (e) {
    console.error('[/api/auth/wx-login]', e);
    return send(res, 5000, null, e.message || '微信登录失败');
  }
});

// ════════════════════════════════════════════════
//  v2.1 · 支付 / 订阅 API
// ════════════════════════════════════════════════

app.post('/api/payment/create-order', paymentsClosed, authRequired, async (req, res) => {
  try {
    const { plan } = req.body;
    const result = await paymentEngine.createOrder(req.userId, plan);
    if (!result.ok) {
      return send(res, result.code || 4220, null, result.message);
    }
    return send(res, 0, result.data, '订单已创建');
  } catch (e) {
    console.error('[/api/payment/create-order]', e);
    return send(res, 5000, null, e.message || '创建订单失败');
  }
});

app.post('/api/payment/mock-pay', paymentsClosed, authRequired, async (req, res) => {
  try {
    const { orderId } = req.body;
    const result = await paymentEngine.mockPay(orderId, req.userId);
    if (!result.ok) {
      return send(res, result.code || 4220, null, result.message);
    }
    return send(res, 0, result.data, '支付成功，欢迎升级 Pro');
  } catch (e) {
    console.error('[/api/payment/mock-pay]', e);
    return send(res, 5000, null, e.message || '支付失败');
  }
});

app.get('/api/payment/subscription', paymentsClosed, authRequired, async (req, res) => {
  try {
    const result = await paymentEngine.getActive(req.userId);
    if (!result.ok) return send(res, 4220, null, result.message);
    return send(res, 0, result.data, 'ok');
  } catch (e) {
    return send(res, 5000, null, e.message);
  }
});

app.post('/api/payment/cancel', paymentsClosed, authRequired, async (req, res) => {
  try {
    const { orderId } = req.body;
    const result = await paymentEngine.cancel(orderId, req.userId);
    if (!result.ok) return send(res, result.code || 4220, null, result.message);
    return send(res, 0, result.data, '订单已取消');
  } catch (e) {
    return send(res, 5000, null, e.message);
  }
});

// ════════════════════════════════════════════════
//  v2.1 · 用户中心 API
// ════════════════════════════════════════════════

app.get('/api/user/me', authRequired, async (req, res) => {
  try {
    // 重新读取一次保证角色最新
    const user = await userEngine.getById(req.userId);
    if (!user) return send(res, 4100, null, '用户不存在');
    return send(res, 0, user, 'ok');
  } catch (e) {
    return send(res, 5000, null, e.message);
  }
});

app.get('/api/user/quota', async (req, res) => {
  try {
    const user = req.user;
    const userId = user ? user.id : `ip:${getClientIp(req)}`;
    const role = user ? user.role : 'anonymous';
    const limit = {
      ai: quotaEngine.getLimit(role, 'ai'),
      chart: quotaEngine.getLimit(role, 'chart'),
    };
    const used = {
      ai: await quotaEngine.getUsage(userId, 'ai'),
      chart: await quotaEngine.getUsage(userId, 'chart'),
    };
    const remaining = {
      ai: limit.ai === Infinity ? 'unlimited' : Math.max(0, limit.ai - used.ai),
      chart: limit.chart === Infinity ? 'unlimited' : Math.max(0, limit.chart - used.chart),
    };
    // limit 中 Infinity → 'unlimited' 避免 JSON 序列化为 null
    const limitSafe = {
      ai: limit.ai === Infinity ? 'unlimited' : limit.ai,
      chart: limit.chart === Infinity ? 'unlimited' : limit.chart,
    };
    return send(res, 0, {
      role,
      userId: user ? user.id : null,
      isAnonymous: !user,
      limit: limitSafe,
      used,
      remaining,
    }, 'ok');
  } catch (e) {
    console.error('[/api/user/quota]', e);
    return send(res, 5000, null, e.message);
  }
});

// ════════════════════════════════════════════════
//  排盘接口（带配额守卫）
// ════════════════════════════════════════════════

// ── 八字紫微排盘 ──
app.post('/api/bazi', quotaGuard('chart'), (req, res) => {
  try {
    const { year, month, day, hour, minute, gender, isLunar, timeZone } = req.body;
    if (!year || !month || !day || hour === undefined || minute === undefined || !gender) {
      return send(res, 4220, null, '缺少必要参数: year, month, day, hour, minute, gender');
    }
    if (year < 1900 || year > 2100) return send(res, 4220, null, '年份应在 1900-2100');
    if (month < 1 || month > 12) return send(res, 4220, null, '月份应在 1-12');
    if (day < 1 || day > 31) return send(res, 4220, null, '日期应在 1-31');
    if (hour < 0 || hour > 23) return send(res, 4220, null, '小时应在 0-23');
    if (minute < 0 || minute > 59) return send(res, 4220, null, '分钟应在 0-59');
    const chart = runChart({ year, month, day, hour, minute, gender, isLunar, timeZone });
    res.json({
      code: 0,
      data: {
        bazi: formatBaziSummary(chart),
        ziwei: formatZiweiSummary(chart),
        raw: chart,
      },
      message: 'ok',
    });
  } catch (e) {
    console.error('[/api/bazi]', e);
    return send(res, 5000, null, '排盘失败: ' + e.message);
  }
});

// ── 塔罗演示（牌面重排抽样，计入 chart 配额）──
app.post('/api/tarot', quotaGuard('chart'), (req, res) => {
  try {
    const { spreadId, seed } = req.body;
    const result = drawCards(spreadId || 'three-card', seed);
    res.json({ code: 0, data: result, message: 'ok' });
  } catch (e) {
    return send(res, 5000, null, '抽牌失败: ' + e.message);
  }
});

app.get('/api/tarot/spreads', (req, res) => {
  res.json({ code: 0, data: { spreads: getSpreads() }, message: 'ok' });
});

// ── 六爻演示（铜钱成卦规则抽样，计入 chart 配额）──
app.post('/api/liuyao', quotaGuard('chart'), (req, res) => {
  try {
    const { question } = req.body;
    const result = divine(question);
    res.json({ code: 0, data: result, message: 'ok' });
  } catch (e) {
    return send(res, 5000, null, '起卦失败: ' + e.message);
  }
});

// ── 吠陀占星 ──
app.post('/api/vedic/calculate', quotaGuard('chart'), async (req, res) => {
  try {
    const { year, month, day, hour, minute, lat, lon, tz } = req.body;
    if (!year || !month || !day) {
      return send(res, 4220, null, '缺少必要参数: year, month, day');
    }
    if (year < 1900 || year > 2100) return send(res, 4220, null, '年份应在 1900-2100');
    if (month < 1 || month > 12) return send(res, 4220, null, '月份应在 1-12');
    if (day < 1 || day > 31) return send(res, 4220, null, '日期应在 1-31');
    if (lat !== undefined && (isNaN(lat) || lat < -90 || lat > 90)) return send(res, 4220, null, '纬度应在 -90 到 90');
    if (lon !== undefined && (isNaN(lon) || lon < -180 || lon > 180)) return send(res, 4220, null, '经度应在 -180 到 180');
    const r = await axios.post(`${VEDIC_URL}/calculate`, {
      year, month, day,
      hour: hour || 0,
      minute: minute || 0,
      lat: lat || 36.19,
      lon: lon || 117.13,
      tz: tz || 'Asia/Shanghai',
    }, { timeout: 60000 });
    res.json(r.data);
  } catch (e) {
    console.error('[/api/vedic/calculate]', e.message);
    res.status(500).json({
      code: 5000,
      data: null,
      message: '吠陀引擎调用失败: ' + e.message,
    });
  }
});

app.post('/api/vedic/transit', async (req, res) => {
  try {
    const { lagna_sign_idx, moon_sign_idx, tz } = req.body;
    const r = await axios.post(`${VEDIC_URL}/transit`, {
      lagna_sign_idx: lagna_sign_idx || 0,
      moon_sign_idx: moon_sign_idx || 3,
      tz: tz || 'Asia/Shanghai',
    }, { timeout: 30000 });
    res.json(r.data);
  } catch (e) {
    res.status(500).json({ code: 5000, data: null, message: '过运计算失败: ' + e.message });
  }
});

app.get('/api/vedic/health', async (req, res) => {
  try {
    const r = await axios.get(`${VEDIC_URL}/health`, { timeout: 5000 });
    res.json({ code: 0, data: { vedic_engine: r.data }, message: 'ok' });
  } catch (e) {
    res.json({ code: 5000, data: null, message: 'Vedic 微服务未运行' });
  }
});

// ── 奇门遁甲 + 梅花易数 (代理到 Python 微服务 5002) ──
app.post('/api/qimen', quotaGuard('chart'), async (req, res) => {
  try {
    const r = await axios.post(`${QIMEN_URL}/qimen`, req.body, { timeout: 30000 });
    res.json(r.data);
  } catch (e) {
    console.error('[/api/qimen]', e.message);
    res.status(500).json({ code: 5000, data: null, message: '奇门排盘失败: ' + e.message });
  }
});

app.post('/api/meihua', async (req, res) => {
  try {
    const r = await axios.post(`${QIMEN_URL}/meihua`, req.body, { timeout: 30000 });
    res.json(r.data);
  } catch (e) {
    res.status(500).json({ code: 5000, data: null, message: '梅花起卦失败: ' + e.message });
  }
});

app.get('/api/qimen/health', async (req, res) => {
  try {
    const r = await axios.get(`${QIMEN_URL}/health`, { timeout: 5000 });
    res.json({ code: 0, data: { qimen_engine: r.data }, message: 'ok' });
  } catch (e) {
    res.json({ code: 5000, data: null, message: '奇门微服务未运行' });
  }
});

// ── 合盘（双排盘 = 2 次配额）──
app.post('/api/synastry', quotaGuard('chart', 2), async (req, res) => {
  try {
    const { personA, personB } = req.body;
    if (!personA || !personB) {
      return send(res, 4220, null, '需要 personA 和 personB 两个人的出生信息');
    }
    const [rA, rB] = await Promise.all([
      axios.post(`${VEDIC_URL}/calculate`, personA, { timeout: 60000 }),
      axios.post(`${VEDIC_URL}/calculate`, personB, { timeout: 60000 }),
    ]);
    if (!rA.data.success || !rB.data.success) {
      return send(res, 5000, null, '排盘失败');
    }
    const chartA = rA.data.chart;
    const chartB = rB.data.chart;
    const synastry = analyzeSynastry(chartA, chartB);
    res.json({
      code: 0,
      data: {
        personA: { input: personA, summary: summarizeChart(chartA) },
        personB: { input: personB, summary: summarizeChart(chartB) },
        synastry,
      },
      message: 'ok',
    });
  } catch (e) {
    return send(res, 5000, null, '合盘分析失败: ' + e.message);
  }
});

function summarizeChart(chart) {
  return {
    lagna: chart.lagna?.sign || '?',
    lagnaDeg: chart.lagna?.deg_str || '',
    moonSign: chart.planets?.Moon?.sign || '?',
    moonNakshatra: chart.planets?.Moon?.nakshatra?.name || '?',
    moonLord: chart.planets?.Moon?.nakshatra?.lord || '?',
    dk: chart.karakas?.dk_7k || '?',
    ak: chart.karakas?.['7k']?.[0]?.[1] || '?',
    currentDasha: chart.dashas?.find(d => d.is_current)?.planet || '?',
    savTotal: chart.sav ? Object.values(chart.sav).reduce((a, b) => a + b, 0) : 0,
  };
}

function analyzeSynastry(a, b) {
  const moonA = a.planets.Moon;
  const moonB = b.planets.Moon;
  const lagnaA = a.lagna;
  const lagnaB = b.lagna;

  const moonDist = (moonB.sign_idx - moonA.sign_idx + 12) % 12;
  const moonDistFromBtoA = (12 - moonDist) % 12;
  const taraAtoB = (moonDist % 9) + 1;
  const taraBtoA = (moonDistFromBtoA % 9) + 1;
  const taraGoodAtoB = [1, 3, 5, 7].includes(taraAtoB);
  const taraGoodBtoA = [1, 3, 5, 7].includes(taraBtoA);

  const lagnaAtoB = (lagnaB.sign_idx - lagnaA.sign_idx + 12) % 12 + 1;
  const lagnaBtoA = (lagnaA.sign_idx - lagnaB.sign_idx + 12) % 12 + 1;

  const dkA = a.karakas?.dk_7k;
  const dkB = b.karakas?.dk_7k;

  const currentDashaA = a.dashas?.find(d => d.is_current)?.planet;
  const currentDashaB = b.dashas?.find(d => d.is_current)?.planet;

  return {
    moonConnection: {
      A_moon: `${moonA.sign} ${moonA.nakshatra?.name}`,
      B_moon: `${moonB.sign} ${moonB.nakshatra?.name}`,
      taraAtoB: { value: taraAtoB, favorable: taraGoodAtoB, note: taraAtoB === 6 || taraAtoB === 8 || taraAtoB === 4 ? '不稳定' : '稳定' },
      taraBtoA: { value: taraBtoA, favorable: taraGoodBtoA, note: taraBtoA === 6 || taraBtoA === 8 || taraBtoA === 4 ? '不稳定' : '稳定' },
    },
    lagnaOverlay: {
      A_lagna_in_B: `${lagnaAtoB}宫 (${lagnaAtoB === 1 ? '命宫' : lagnaAtoB === 7 ? '对宫' : '中'})`,
      B_lagna_in_A: `${lagnaBtoA}宫 (${lagnaBtoA === 1 ? '命宫' : lagnaBtoA === 7 ? '对宫' : '中'})`,
    },
    dashaSync: {
      A_current: currentDashaA,
      B_current: currentDashaB,
      sync: currentDashaA === currentDashaB ? '同频' : '不同步',
    },
    karakas: { A_DK: dkA, B_DK: dkB },
    summary: {
      emotionalHarmony: taraGoodAtoB && taraGoodBtoA ? 'high' : (taraGoodAtoB || taraGoodBtoA ? 'medium' : 'low'),
      attraction: lagnaAtoB === 1 || lagnaAtoB === 5 || lagnaAtoB === 7 || lagnaAtoB === 9 ? 'strong' : 'moderate',
      timing: currentDashaA === currentDashaB ? 'aligned' : 'diverging',
    },
  };
}

// ── 首页 ──
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.get('/landing', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'landing.html'));
});

app.get('/about', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'about.html'));
});

app.get('/privacy', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'privacy.html'));
});

// ── AI 历数讲解问答（带配额守卫）──
app.post('/api/ai/chat', quotaGuard('ai'), async (req, res) => {
  await handleChat(req, res);
});

app.post('/api/ai/clear', (req, res) => {
  const { sessionId } = req.body;
  const ok = clearSession(sessionId || 'default');
  res.json({ code: 0, data: { cleared: ok }, message: 'ok' });
});

app.get('/api/ai/status', (req, res) => {
  res.json({
    code: 0,
    data: {
      configured: !!process.env.DEEPSEEK_API_KEY,
    },
    message: 'ok',
  });
});

// 启动时扫一次过期订阅
setTimeout(() => {
  try { paymentEngine.expireSweep(); } catch (e) {}
}, 5000);
// 每 10 分钟扫一次
setInterval(() => {
  try { paymentEngine.expireSweep(); } catch (e) {}
}, 10 * 60 * 1000);

// 未匹配的路径兜底：接口回 JSON，页面回素纸风 404
app.use((req, res) => {
  if (req.path.indexOf('/api/') === 0) return send(res, 4100, null, '接口不存在', 404);
  res.status(404).sendFile(path.join(__dirname, '..', 'public', '404.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`泰玄小站 H5 服务: http://0.0.0.0:${PORT}`);
  console.log(`Vedic 微服务: ${VEDIC_URL}`);
  console.log(`数据库: data/taixuan.db (WAL)`);
});
