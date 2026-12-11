/* ============================================
   万象 v2 — 前端主逻辑
   5 Tab 切换 + 各模块 API 调用 + 渲染
   ============================================ */

const TIANGAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const DIZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
const WUXING_GAN = {'甲':'木','乙':'木','丙':'火','丁':'火','戊':'土','己':'土','庚':'金','辛':'金','壬':'水','癸':'水'};
const WUXING_ZHI = {'子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火','午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水'};
const SIGNS_EN = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const SIGNS_CN = ['白羊','金牛','双子','巨蟹','狮子','处女','天秤','天蝎','射手','摩羯','水瓶','双鱼'];
const SIGN_LORD = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
const SIGN_LORD_CN = ['火星','金星','水星','月亮','太阳','水星','金星','火星','木星','土星','土星','木星'];

// ── Nav 切换 ──
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('panel-' + btn.dataset.panel).classList.add('active');
  });
});

// ════════════════════════════════════════════════
//  城市搜索选择器 — 通用模块
// ════════════════════════════════════════════════
//
// 城市输入框ID → 经纬度+时区输入框ID 的映射
const CITY_FIELDS_MAP = {
  'v':  { lat: 'v-lat',  lon: 'v-lon',  tz: 'v-tz'  },   // 吠陀
  'sa': { lat: 'sa-lat', lon: 'sa-lon', tz: 'sa-tz' },   // 合盘 A
  'sb': { lat: 'sb-lat', lon: 'sb-lon', tz: 'sb-tz' },   // 合盘 B
};

function setupCitySelector(prefix) {
  const cityInput = document.getElementById(`${prefix}-city`);
  const dropdown = document.getElementById(`${prefix}-city-dropdown`);
  const clearBtn = document.getElementById(`${prefix}-city-clear`);
  if (!cityInput || !dropdown) return;

  // 渲染下拉选项
  function renderOptions(query) {
    const q = (query || '').trim().toLowerCase();
    let matches = CITY_DATABASE;
    if (q) {
      matches = CITY_DATABASE.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.pinyin.toLowerCase().includes(q)
      ).slice(0, 20);
    } else {
      matches = CITY_DATABASE.slice(0, 15);
    }
    if (matches.length === 0) {
      dropdown.innerHTML = `<div class="city-empty">未找到匹配城市</div>`;
      return;
    }
    dropdown.innerHTML = matches.map(c => `
      <div class="city-option" data-city='${JSON.stringify(c)}'>
        <span class="co-name">${c.name}</span>
        <span class="co-coord">${c.lat.toFixed(2)}°N, ${c.lon.toFixed(2)}°E</span>
      </div>
    `).join('');
  }

  // 显示下拉
  function showDropdown() {
    renderOptions(cityInput.value);
    dropdown.classList.add('active');
  }

  // 隐藏下拉
  function hideDropdown() {
    dropdown.classList.remove('active');
  }

  // 选中城市
  function selectCity(city) {
    cityInput.value = city.name;
    const fields = CITY_FIELDS_MAP[prefix];
    if (fields) {
      const latEl = document.getElementById(fields.lat);
      const lonEl = document.getElementById(fields.lon);
      const tzEl = document.getElementById(fields.tz);
      if (latEl) latEl.value = city.lat.toFixed(4);
      if (lonEl) lonEl.value = city.lon.toFixed(4);
      if (tzEl && city.tz) {
        // 时区兼容处理
        const opt = Array.from(tzEl.options).find(o => o.value === city.tz);
        if (opt) tzEl.value = city.tz;
      }
    }
    hideDropdown();
  }

  // 事件绑定
  cityInput.addEventListener('focus', showDropdown);
  cityInput.addEventListener('input', () => renderOptions(cityInput.value));
  cityInput.addEventListener('blur', () => {
    setTimeout(hideDropdown, 200);  // 延迟以便点击选项
  });

  dropdown.addEventListener('mousedown', (e) => {
    const opt = e.target.closest('.city-option');
    if (opt) {
      e.preventDefault();
      selectCity(JSON.parse(opt.dataset.city));
    }
  });

  // 清空按钮
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      cityInput.value = '';
      cityInput.focus();
    });
  }

  // 热门城市快速选择
  document.querySelectorAll(`.qp[data-target="${prefix}"]`).forEach(btn => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.city;
      const city = CITY_DATABASE.find(c => c.name === name);
      if (city) selectCity(city);
    });
  });

  // 吠陀页面 (v 前缀) 的热门按钮没有 data-target
  document.querySelectorAll(`.qp[data-city]`).forEach(btn => {
    if (btn.dataset.target) return;  // 跳过 sa/sb 的
    if (prefix !== 'v') return;
    btn.addEventListener('click', () => {
      const name = btn.dataset.city;
      const city = CITY_DATABASE.find(c => c.name === name);
      if (city) selectCity(city);
    });
  });
}

// 初始化所有城市选择器
document.addEventListener('DOMContentLoaded', () => {
  setupCitySelector('v');
  setupCitySelector('sa');
  setupCitySelector('sb');
});
// 如果 DOMContentLoaded 已经触发
if (document.readyState !== 'loading') {
  setupCitySelector('v');
  setupCitySelector('sa');
  setupCitySelector('sb');
}

// ════════════════════════════════════════════════
//  通用工具
// ════════════════════════════════════════════════
// (TIANGAN/DIZHI/WUXING 等常量已在文件顶部声明)

// ── 工具函数 ──
function val(id) {
  const el = document.getElementById(id);
  if (!el) {
    console.warn(`元素 #${id} 不存在`);
    return '';
  }
  return el.value;
}

function el(html) { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }

function setLoading(panelId, on) {
  document.getElementById('loading-' + panelId)?.classList.toggle('active', on);
  document.getElementById('btn-' + panelId)?.setAttribute('disabled', on ? 'true' : 'false');
}

function setResult(panelId, html) { document.getElementById('result-' + panelId).innerHTML = html; }

function errMsg(panelId, msg) {
  setResult(panelId, `<div class="error-msg">⚠ ${msg}</div>`);
  console.error(`[${panelId}]`, msg);
}

// ── v2.1：统一 fetch（自动带 JWT + 错误处理） ──
async function authedFetch(url, opts = {}) {
  if (!window.txAuth) {
    return fetch(url, opts);
  }
  return window.txAuth.apiFetch(url, opts);
}

function handleApiError(panelId, err) {
  if (err && err.code === 4029) {
    // 配额超限：弹付费墙
    if (window.txPaywall) {
      window.txPaywall.open(panelId === 'ai' ? 'ai' : 'chart');
    }
    errMsg(panelId, '今日额度已用完，请升级 Pro 解锁无限次 ✨');
    // 刷新配额显示
    if (window.txUserCenter) window.txUserCenter.refreshQuota();
    return;
  }
  if (err && err.code === 4001) {
    errMsg(panelId, '请先登录');
    if (window.txAuth) window.txAuth.open();
    return;
  }
  errMsg(panelId, (err && err.message) || '请求失败');
  if (window.txUserCenter) window.txUserCenter.refreshQuota();
}

// ── 输入校验 ──
function validateBirthInput(y, m, d, h, mi) {
  if (!y || y < 1900 || y > 2100) return '年份应在 1900-2100 之间';
  if (!m || m < 1 || m > 12) return '月份应在 1-12 之间';
  if (!d || d < 1 || d > 31) return '日期应在 1-31 之间';
  // 检查日期是否合法（考虑闰年）
  const testDate = new Date(y, m - 1, d);
  if (testDate.getFullYear() !== y || testDate.getMonth() !== m - 1 || testDate.getDate() !== d) {
    return `${y}年${m}月没有${d}日`;
  }
  if (h === '' || h < 0 || h > 23) return '小时应在 0-23 之间';
  if (mi === '' || mi < 0 || mi > 59) return '分钟应在 0-59 之间';
  return null;
}

function validateLatLon(lat, lon) {
  if (isNaN(lat) || lat < -90 || lat > 90) return '纬度应在 -90 到 90 之间';
  if (isNaN(lon) || lon < -180 || lon > 180) return '经度应在 -180 到 180 之间';
  return null;
}

// ── 暂存最近一次各模块的结果，供 AI 问答注入上下文 ──
window.__LAST_RESULTS__ = { bazi: null, vedic: null, tarot: null, liuyao: null, synastry: null };
function saveResultToContext(type, data) {
  if (window.__LAST_RESULTS__ && type in window.__LAST_RESULTS__) {
    window.__LAST_RESULTS__[type] = data;
  }
}

function signToCn(sign) {
  if (!sign) return '?';
  const i = SIGNS_EN.indexOf(sign);
  return i >= 0 ? SIGNS_CN[i] : sign;
}
function lordToCn(lord) {
  if (!lord) return '?';
  const map = {Sun:'太阳', Moon:'月亮', Mars:'火星', Mercury:'水星', Jupiter:'木星', Venus:'金星', Saturn:'土星', Rahu:'罗睺', Ketu:'计都'};
  return map[lord] || lord;
}

// ════════════════════════════════════════════════
//  1. 吠陀占星
// ════════════════════════════════════════════════
async function submitVedic() {
  const year = +val('v-year'), month = +val('v-month'), day = +val('v-day');
  const hour = +val('v-hour'), minute = +val('v-minute');
  const lat = parseFloat(val('v-lat')), lon = parseFloat(val('v-lon'));

  // 输入校验
  const v1 = validateBirthInput(year, month, day, hour, minute);
  if (v1) return errMsg('vedic', v1);
  const v2 = validateLatLon(lat, lon);
  if (v2) return errMsg('vedic', v2);

  const body = {
    year, month, day, hour, minute,
    lat, lon,
    tz: val('v-tz'),
  };
  setLoading('vedic', true);
  setResult('vedic', '');

  try {
    const d = await authedFetch('/api/vedic/calculate', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body)
    });
    if (d && d.success) renderVedic(d.chart);
    else errMsg('vedic', d?.error || d?.message || '排盘失败');
  } catch (e) {
    handleApiError('vedic', e);
  } finally {
    setLoading('vedic', false);
    if (window.txUserCenter) window.txUserCenter.refreshQuota();
  }
}

function renderVedic(chart) {
  let h = '';

  // 1. 身份概览
  const lagna = chart.lagna;
  const moon = chart.planets.Moon;
  const sun = chart.planets.Sun;
  const ayanamsa = chart.ayanamsa?.toFixed(4) || '?';
  const currentDasha = chart.dashas?.find(d => d.is_current);

  h += `<div class="result-card">
    <div class="result-title">身份概览 · Identity</div>
    <div class="vedic-identity">
      <div class="vi-card lagna">
        <div class="vi-label">上升 Lagna</div>
        <div class="vi-value">${signToCn(lagna.sign)}</div>
        <div class="vi-sub">${lagna.deg_str} · ${lagna.nakshatra?.name || ''}</div>
      </div>
      <div class="vi-card">
        <div class="vi-label">月亮 Moon</div>
        <div class="vi-value">${signToCn(moon.sign)}</div>
        <div class="vi-sub">${moon.deg_str} · ${moon.nakshatra?.name || ''} (Pada ${moon.nakshatra?.pada})</div>
      </div>
      <div class="vi-card">
        <div class="vi-label">太阳 Sun</div>
        <div class="vi-value">${signToCn(sun.sign)}</div>
        <div class="vi-sub">${sun.deg_str} · ${sun.house}宫</div>
      </div>
    </div>
    <div class="info-grid" style="margin-top:12px">
      <div class="info-item"><div class="label">Ayanamsa</div><div class="value">True Chitra ${ayanamsa}°</div></div>
      <div class="info-item"><div class="label">当前大运</div><div class="value">${currentDasha ? `${currentDasha.planet} (${currentDasha.start} ~ ${currentDasha.end})` : '—'}</div></div>
      <div class="info-item"><div class="label">月相</div><div class="value">${chart.moon_phase?.waxing ? '盈月' : '亏月'} (距日 ${chart.moon_phase?.sun_moon_diff || '?'}°)</div></div>
      <div class="info-item"><div class="label">DST</div><div class="value">${chart.dst_info?.is_dst ? '是' : '否'} · UTC${chart.dst_info?.utc_offset || '?'}</div></div>
    </div>
  </div>`;

  // 2. 行星表（含 Shadbala）
  h += `<div class="result-card">
    <div class="result-title">行星位置 · 9 Grahas</div>
    <div class="vedic-planets">`;
  const planetOrder = ['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn','Rahu','Ketu'];
  for (const name of planetOrder) {
    const p = chart.planets[name];
    if (!p) continue;
    const r = p.retrograde ? '<span class="retro">(R)</span>' : '';
    const shadbala = chart.shadbala?.[name];
    const sbPct = shadbala?.strength_pct;
    const sbClass = sbPct >= 150 ? 'class-strong' : (sbPct >= 100 ? 'class-medium' : 'class-weak');
    const sbLabel = shadbala?.classification || '';
    h += `<div class="planet-row">
      <div class="p-name">${lordToCn(name)}${r}</div>
      <div class="p-pos">${p.deg_str}<span class="sign">${signToCn(p.sign)}</span></div>
      <div class="p-detail">${p.nakshatra?.name || ''} · 落${p.house}宫</div>
      <div class="p-house">${p.house}H</div>
      <div class="p-shadbala ${sbClass}">
        <div class="strength">${sbPct ? sbPct + '%' : '—'}</div>
        <div class="class-label">${sbLabel}</div>
      </div>
    </div>`;
  }
  h += `</div></div>`;

  // 3. SAV 八字总能量分布
  if (chart.sav) {
    h += `<div class="result-card">
      <div class="result-title">Ashtakavarga · SAV 八字能量</div>
      <div class="result-subtitle">Sarvashtakavarga 总分（= 337）· 每星座累积分</div>
      <div class="sav-grid">`;
    const total = Object.values(chart.sav).reduce((a, b) => a + b, 0);
    for (let i = 0; i < 12; i++) {
      const sign = SIGNS_EN[i];
      const v = chart.sav[sign] || 0;
      const cls = v >= 32 ? 'high' : (v <= 25 ? 'low' : '');
      h += `<div class="sav-cell ${cls}"><div class="sign">${SIGNS_CN[i]}</div><div class="val">${v}</div></div>`;
    }
    h += `</div>
      <p style="text-align:center;color:var(--text-dim);font-size:0.75rem;margin-top:10px">
        总计 ${total} · <span style="color:var(--jade)">绿色 ≥32 (富裕)</span> · <span style="color:var(--vermillion)">红色 ≤25 (匮乏)</span>
      </p>
    </div>`;
  }

  // 4. Chara Karakas (7K)
  if (chart.karakas?.['7k']) {
    h += `<div class="result-card">
      <div class="result-title">Chara Karakas · 7K 角色定位</div>
      <div class="karakas-list">`;
    const kMap = {'AK':'自我', 'AmK':'事业', 'BK':'兄弟/朋友', 'MK':'母亲', 'PK':'子女/恋爱', 'GK':'子女', 'DK':'配偶'};
    for (const [k, planet, deg] of chart.karakas['7k']) {
      h += `<div class="karaka-item">
        <div class="k-name">${k} (${kMap[k] || k})</div>
        <div class="k-planet">${lordToCn(planet)}</div>
      </div>`;
    }
    h += `</div>
      <p style="text-align:center;color:var(--text-dim);font-size:0.75rem;margin-top:8px">
        DK (配偶指示星): <span style="color:var(--rose)">${lordToCn(chart.karakas.dk_7k)}</span> · 8K: ${lordToCn(chart.karakas.dk_8k)}
      </p>
    </div>`;
  }

  // 5. Vimsottari Dasha
  if (chart.dashas?.length) {
    h += `<div class="result-card">
      <div class="result-title">Vimsottari Dasha · 9 大运</div>
      <div class="result-subtitle">Vimshottari 120 年大运周期（KN Rao Parashari 体系）</div>
      <div class="dasha-timeline">`;
    for (const d of chart.dashas.slice(0, 9)) {
      h += `<div class="dasha-block ${d.is_current ? 'current' : ''}">
        <div class="dasha-planet">${lordToCn(d.planet)}</div>
        <div class="dasha-years">${d.years}年</div>
        <div class="dasha-period">${d.start}<br>~ ${d.end}</div>
      </div>`;
    }
    h += `</div></div>`;
  }

  // 6. 分盘概览 (D9 + D10)
  if (chart.d9 || chart.d10) {
    h += `<div class="result-card">
      <div class="result-title">分盘概览 · Divisional Charts</div>
      <div class="info-grid">`;
    if (chart.d9) {
      const d9Lagna = chart.d9['Lagna']?.[0];
      h += `<div class="info-item"><div class="label">D9 Navamsha (灵魂)</div><div class="value">${signToCn(d9Lagna)} · ${lordToCn(SIGN_LORD[SIGNS_EN.indexOf(d9Lagna)])}</div></div>`;
    }
    if (chart.d10) {
      const d10Lagna = chart.d10['Lagna']?.[0];
      h += `<div class="info-item"><div class="label">D10 Dashamsha (事业)</div><div class="value">${signToCn(d10Lagna)} · ${lordToCn(SIGN_LORD[SIGNS_EN.indexOf(d10Lagna)])}</div></div>`;
    }
    if (chart.d4) {
      const d4Lagna = chart.d4['Lagna']?.[0];
      h += `<div class="info-item"><div class="label">D4 财产宫</div><div class="value">${signToCn(d4Lagna)}</div></div>`;
    }
    if (chart.d5) {
      const d5Lagna = chart.d5['Lagna']?.[0];
      h += `<div class="info-item"><div class="label">D5 创造力</div><div class="value">${signToCn(d5Lagna)}</div></div>`;
    }
    h += `</div>`;
    // Vargottama 列表
    if (chart.vargottama) {
      const vList = Object.entries(chart.vargottama).filter(([k, v]) => v).map(([k]) => lordToCn(k));
      if (vList.length) {
        h += `<p style="margin-top:10px;font-size:0.78rem;color:var(--text-dim)">
          <span style="color:var(--gold-light)">Vargottama (本命+D9同座, 力量倍增):</span> ${vList.join('、')}
        </p>`;
      }
    }
    h += `</div>`;
  }

  // 7. 过运
  if (chart.transits) {
    h += `<div class="result-card">
      <div class="result-title">当前过运 · Current Transits</div>
      <div class="info-grid">`;
    for (const p of ['Saturn','Jupiter','Rahu','Ketu']) {
      const t = chart.transits[p];
      if (t) {
        h += `<div class="info-item"><div class="label">${lordToCn(p)}</div><div class="value">${signToCn(t.sign)} · 落${t.house}宫</div></div>`;
      }
    }
    h += `<div class="info-item"><div class="label">Sade Sati</div><div class="value">${chart.transits.sade_sati === 'inactive' ? '未激活' : chart.transits.sade_sati}</div></div>`;
    if (chart.transits.double_transit_houses?.length) {
      h += `<div class="info-item"><div class="label">土木双过运激活</div><div class="value">${chart.transits.double_transit_houses.join('、')}宫</div></div>`;
    }
    h += `</div></div>`;
  }

  // 8. 宫主表
  if (chart.house_lords) {
    h += `<div class="result-card">
      <div class="result-title">12 宫主表 · House Lords</div>
      <div class="info-grid">`;
    for (let i = 1; i <= 12; i++) {
      const hl = chart.house_lords[i];
      if (hl) {
        h += `<div class="info-item"><div class="label">${i}宫 · ${signToCn(hl.sign)}</div><div class="value">${lordToCn(hl.lord)} (${hl.domain || ''})</div></div>`;
      }
    }
    h += `</div></div>`;
  }

  setResult('vedic', h);
  saveResultToContext('vedic', chart);
}


// ════════════════════════════════════════════════
//  2. 八字紫微
// ════════════════════════════════════════════════
async function submitBazi() {
  const year = +val('b-year'), month = +val('b-month'), day = +val('b-day');
  const hour = +val('b-hour'), minute = +val('b-minute');
  const v = validateBirthInput(year, month, day, hour, minute);
  if (v) return errMsg('bazi', v);

  const body = {
    year, month, day, hour, minute,
    gender: val('b-gender'), isLunar: val('b-lunar'),
  };
  setLoading('bazi', true);
  setResult('bazi', '');
  try {
    const d = await authedFetch('/api/bazi', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body) });
    if (d && d.bazi) renderBazi({ ...d, bazi: d.bazi, ziwei: d.ziwei, raw: d.raw });
    else errMsg('bazi', (d && (d.error || d.message)) || '排盘失败');
  } catch (e) { handleApiError('bazi', e); }
  finally { setLoading('bazi', false); if (window.txUserCenter) window.txUserCenter.refreshQuota(); }
}

function renderBazi(d) {
  const b = d.bazi, z = d.ziwei;
  const p = b.fourPillars;
  let h = '';

  // 日主
  h += `<div class="result-card"><div class="result-title">日主信息</div>
    <div class="bazi-pillars" style="grid-template-columns:1fr">
      <div class="pillar">
        <div class="pillar-label">日主</div>
        <div class="pillar-gan">${b.dayMaster}</div>
        <div class="pillar-element">${WUXING_GAN[b.dayMaster] || '?'}命</div>
      </div>
    </div></div>`;

  // 四柱
  h += `<div class="result-card"><div class="result-title">四柱八字</div>
    <div class="bazi-pillars">
      <div class="pillar"><div class="pillar-label">年柱</div><div class="pillar-gan">${p.year.gan}</div><div class="pillar-zhi">${p.year.zhi}</div><div class="pillar-shen">${p.year.ganShen || ''}</div><div class="pillar-element">${WUXING_GAN[p.year.gan] || ''}·${WUXING_ZHI[p.year.zhi] || ''}</div></div>
      <div class="pillar"><div class="pillar-label">月柱</div><div class="pillar-gan">${p.month.gan}</div><div class="pillar-zhi">${p.month.zhi}</div><div class="pillar-shen">${p.month.ganShen || ''}</div><div class="pillar-element">${WUXING_GAN[p.month.gan] || ''}·${WUXING_ZHI[p.month.zhi] || ''}</div></div>
      <div class="pillar"><div class="pillar-label">日柱</div><div class="pillar-gan">${p.day.gan}</div><div class="pillar-zhi">${p.day.zhi}</div><div class="pillar-shen">日主</div><div class="pillar-element">${WUXING_GAN[p.day.gan] || ''}·${WUXING_ZHI[p.day.zhi] || ''}</div></div>
      <div class="pillar"><div class="pillar-label">时柱</div><div class="pillar-gan">${p.hour.gan}</div><div class="pillar-zhi">${p.hour.zhi}</div><div class="pillar-shen">${p.hour.ganShen || ''}</div><div class="pillar-element">${WUXING_GAN[p.hour.gan] || ''}·${WUXING_ZHI[p.hour.zhi] || ''}</div></div>
    </div></div>`;

  // 格局
  const en = b.enrichment || {};
  const geJu = en.geJu || en['格局'];
  const wangShuai = en.wangShuai || en['旺衰'];
  const tiaoHou = en.tiaoHou || en['调候用神'];
  const wuXing = en.wuXing || en['五行统计'];
  const zhiRelations = en.zhiRelations || en['地支关系'];
  h += `<div class="result-card"><div class="result-title">格局分析</div><div class="info-grid">`;
  if (geJu) h += `<div class="info-item"><div class="label">格局</div><div class="value">${geJu.pattern || geJu.name || geJu.primary || JSON.stringify(geJu).slice(0,80)}</div></div>`;
  if (wangShuai) h += `<div class="info-item"><div class="label">旺衰</div><div class="value">${wangShuai.conclusion || wangShuai.verdict || wangShuai.status || JSON.stringify(wangShuai).slice(0,80)}</div></div>`;
  if (tiaoHou) h += `<div class="info-item"><div class="label">调候用神</div><div class="value">${Array.isArray(tiaoHou) ? tiaoHou.join(' ') : (tiaoHou.yongShen || tiaoHou.tiaoHou || JSON.stringify(tiaoHou).slice(0,80))}</div></div>`;
  if (wuXing) h += `<div class="info-item"><div class="label">五行统计</div><div class="value">${wuXing.summary || JSON.stringify(wuXing).slice(0,100)}</div></div>`;
  if (zhiRelations) {
    const relArr = zhiRelations.summary || zhiRelations.relations || [];
    const relStr = Array.isArray(relArr) ? relArr.join('，') : JSON.stringify(zhiRelations).slice(0,100);
    h += `<div class="info-item"><div class="label">地支关系</div><div class="value">${relStr || '—'}</div></div>`;
  }
  h += `</div></div>`;

  // 大运
  if (b.dayun?.length) {
    h += `<div class="result-card"><div class="result-title">大运走势</div><div class="dayun-list">`;
    b.dayun.forEach(dy => {
      const isCurrent = dy.isCurrent;
      h += `<div class="dayun-item${isCurrent ? ' current' : ''}">
        <div class="dayun-age">${dy.startAge || ''}~${dy.endAge || ''}岁</div>
        <div class="dayun-ganzhi">${dy.gan || ''}${dy.zhi || ''}</div>
        <div class="dayun-shen">${dy.ganShen || ''}</div>
      </div>`;
    });
    h += `</div></div>`;
  }

  // 紫微
  if (z?.palaces?.length) {
    h += `<div class="result-card"><div class="result-title">紫微斗数 · 十二宫</div>`;
    if (z.mingGong) h += `<div style="text-align:center;margin-bottom:8px;color:var(--gold-light);font-size:0.9rem">${z.mingGong}</div>`;
    if (z.yinYang || z.wuXingJu) h += `<div style="text-align:center;margin-bottom:12px;color:var(--text-dim);font-size:0.75rem">${z.yinYang || ''} ${z.wuXingJu ? '· ' + z.wuXingJu : ''}</div>`;
    h += `<div class="ziwei-grid">`;
    z.palaces.forEach(pal => {
      const isMing = pal.name === '命宫';
      const allStars = [...(pal.mainStars || []), ...(pal.auxStars || [])].filter(s => s);
      const sihuaList = pal.sihuaStrs || [];
      const sihuaStr = sihuaList.length ? ' <span class="sihua">' + sihuaList.join(' ') + '</span>' : '';
      h += `<div class="ziwei-cell${isMing ? ' ming' : ''}">
        <div class="ziwei-name">${pal.name || ''} ${pal.dizhi || ''}</div>
        <div class="ziwei-stars">${allStars.join(' ') || '—'}${sihuaStr}</div>
      </div>`;
    });
    h += `</div></div>`;
  }

  setResult('bazi', h);
  saveResultToContext('bazi', d);
}


// ════════════════════════════════════════════════
//  3. 塔罗
// ════════════════════════════════════════════════
let currentSpread = 'three-card';
async function loadSpreads() {
  try {
    const r = await fetch('/api/tarot/spreads');
    const d = await r.json();
    const spreads = d.data ? d.data.spreads : d.spreads;
    const c = document.getElementById('tarot-spreads');
    if (!spreads) return;
    c.innerHTML = spreads.map(s => `<div class="spread-opt${s.id === currentSpread ? ' active' : ''}" data-id="${s.id}">${s.name} (${s.positions.length}张)</div>`).join('');
    c.querySelectorAll('.spread-opt').forEach(o => {
      o.addEventListener('click', () => {
        c.querySelectorAll('.spread-opt').forEach(x => x.classList.remove('active'));
        o.classList.add('active');
        currentSpread = o.dataset.id;
      });
    });
  } catch (e) { console.error(e); }
}
loadSpreads();

async function submitTarot() {
  const question = val('tarot-question');
  const seed = question ? question.split('').reduce((a, c) => a + c.charCodeAt(0), 0) + Date.now() : Date.now();
  setLoading('tarot', true);
  setResult('tarot', '');
  try {
    const d = await authedFetch('/api/tarot', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ spreadId: currentSpread, seed }) });
    if (d && d.spread) renderTarot(d, question);
    else errMsg('tarot', (d && (d.error || d.message)) || '抽牌失败');
  } catch (e) { handleApiError('tarot', e); }
  finally { setLoading('tarot', false); }
}

function renderTarot(d, question) {
  let h = `<div class="result-card"><div class="result-title">${d.spread}</div>`;
  if (question) h += `<p style="text-align:center;color:var(--text-dim);font-size:0.8rem;margin-bottom:16px">问: ${question}</p>`;
  h += `<div class="tarot-cards">`;
  d.cards.forEach(c => {
    const isRev = c.orientation === '逆位';
    h += `<div class="tarot-card">
      <div class="card-pos">${c.position}</div>
      <div class="card-name">${c.card}</div>
      <div class="card-orient ${isRev ? 'reversed' : 'upright'}">${c.orientation}</div>
      <div class="card-keywords">${c.keywords.join(' · ')}</div>
      <div class="card-element">${c.element || ''} ${c.suit === 'major' ? '大阿卡纳' : c.suit || ''}</div>
    </div>`;
  });
  h += `</div></div>`;

  // 智能解析面板
  h += renderTarotInterpretation(d, question);

  setResult('tarot', h);
  saveResultToContext('tarot', d);
}

// ════════════════════════════════════════════════
//  塔罗智能解析引擎
// ════════════════════════════════════════════════

// 22张大阿卡纳核心主题映射
const MAJOR_ARCANA_THEMES = {
  '愚者': { theme: '新开始', energy: 'pure', aspect: 'creative' },
  '魔术师': { theme: '创造力', energy: 'active', aspect: 'manifestation' },
  '女祭司': { theme: '直觉', energy: 'receptive', aspect: 'mystery' },
  '皇后': { theme: '丰饶', energy: 'abundant', aspect: 'nurturing' },
  '皇帝': { theme: '权威', energy: 'structured', aspect: 'order' },
  '教皇': { theme: '传统', energy: 'wisdom', aspect: 'guidance' },
  '恋人': { theme: '关系', energy: 'harmonic', aspect: 'choice' },
  '战车': { theme: '胜利', energy: 'dynamic', aspect: 'willpower' },
  '力量': { theme: '勇气', energy: 'gentle_power', aspect: 'inner_strength' },
  '隐者': { theme: '内省', energy: 'introspective', aspect: 'wisdom_search' },
  '命运之轮': { theme: '转折', energy: 'cyclical', aspect: 'change' },
  '正义': { theme: '平衡', energy: 'fair', aspect: 'truth' },
  '倒吊人': { theme: '牺牲', energy: 'suspended', aspect: 'perspective_shift' },
  '死神': { theme: '终结', energy: 'transformative', aspect: 'ending_beginning' },
  '节制': { theme: '调和', energy: 'balanced', aspect: 'integration' },
  '恶魔': { theme: '束缚', energy: 'shadow', aspect: 'attachment' },
  '塔': { theme: '突变', energy: 'destructive', aspect: 'revelation' },
  '星星': { theme: '希望', energy: 'inspirational', aspect: 'healing' },
  '月亮': { theme: '幻象', energy: 'subconscious', aspect: 'intuition_warning' },
  '太阳': { theme: '成功', energy: 'radiant', aspect: 'joy' },
  '审判': { theme: '觉醒', energy: 'renewing', aspect: 'rebirth' },
  '世界': { theme: '圆满', energy: 'integrated', aspect: 'completion' },
};

// 四元素能量映射
const ELEMENT_MAP = {
  '火': { quality: '行动 · 热情 · 创造力', polarity: 'yang' },
  '水': { quality: '情感 · 直觉 · 流动', polarity: 'yin' },
  '风': { quality: '思维 · 沟通 · 逻辑', polarity: 'yang' },
  '土': { quality: '物质 · 稳定 · 实践', polarity: 'yin' },
  '光': { quality: '精神 · 觉知 · 觉醒', polarity: 'yang' },
  '暗': { quality: '潜识 · 阴影 · 内省', polarity: 'yin' },
};

// 花色能量映射
const SUIT_THEMES = {
  'wands':     { name: '权杖', theme: '行动力 · 事业 · 创造力', element: '火' },
  'cups':      { name: '圣杯', theme: '情感 · 关系 · 心灵', element: '水' },
  'swords':    { name: '宝剑', theme: '思维 · 决策 · 沟通', element: '风' },
  'pentacles': { name: '星币', theme: '物质 · 工作 · 身体', element: '土' },
  'major':     { name: '大阿卡纳', theme: '灵魂课题 · 生命主题', element: '光' },
};

// 数字含义
const NUMBER_MEANINGS = {
  0: '无限潜能', 1: '新起点', 2: '平衡与选择', 3: '创造与成长', 4: '稳定与结构',
  5: '冲突与变化', 6: '和谐与回溯', 7: '内省与挑战', 8: '力量与掌控',
  9: '完成与智慧', 10: '周期顶点', 11: '意志力', 12: '新的视角',
  13: '转化', 14: '平衡', 21: '圆满', 22: '超越'
};

function renderTarotInterpretation(d, question) {
  const cards = d.cards;
  const uprightCount = cards.filter(c => c.orientation === '正位').length;
  const reversedCount = cards.length - uprightCount;
  const reversedRatio = reversedCount / cards.length;

  // 计算元素分布
  const elementCount = {};
  const suitCount = {};
  let majorCount = 0;
  cards.forEach(c => {
    const el = c.element || '未知';
    elementCount[el] = (elementCount[el] || 0) + 1;
    const suit = c.suit || 'unknown';
    suitCount[suit] = (suitCount[suit] || 0) + 1;
    if (suit === 'major') majorCount++;
  });

  // 主要花色
  const dominantSuit = Object.entries(suitCount).sort((a, b) => b[1] - a[1])[0];
  const dominantElement = Object.entries(elementCount).sort((a, b) => b[1] - a[1])[0];
  const suitTheme = SUIT_THEMES[dominantSuit?.[0]] || SUIT_THEMES.major;
  const elementTheme = ELEMENT_MAP[dominantElement?.[0]] || ELEMENT_MAP.光;

  // 主题
  const themes = cards.map(c => MAJOR_ARCANA_THEMES[c.card]?.theme).filter(Boolean);
  const uniqueThemes = [...new Set(themes)];

  // 核心关键词
  const allKeywords = cards.flatMap(c => c.keywords || []);

  // ─── 1. 整体能量与主题 ───
  const energyLevel = uprightCount > reversedCount
    ? { label: '阳性能量主导', desc: '正位牌数量较多，能量向外扩展，事情发展较为顺畅，倾向于显化与表达。', class: 'pos' }
    : uprightCount < reversedCount
      ? { label: '阴性能量主导', desc: '逆位牌较多，能量内收，提示内省、调整与蛰伏的时期，需要慢下来反思。', class: 'neg' }
      : { label: '能量平衡', desc: '正逆位各半，阴阳调和，事物处于平衡转折点，外在行动与内在反思并重。', class: 'neu' };

  // ─── 2. 核心主题 ───
  const themeText = uniqueThemes.length > 0
    ? `本次牌阵汇聚了 <em>${uniqueThemes.join('、')}</em> 三大主题。${uniqueThemes.includes('新开始') ? '<strong>这是新循环开启的征兆</strong>，适合把握时机。' : ''}${uniqueThemes.includes('希望') || uniqueThemes.includes('成功') ? '整体能量偏向积极，结果有乐观的暗示。' : ''}${uniqueThemes.includes('终结') || uniqueThemes.includes('突变') ? '牌阵中有<strong>强烈转折的信号</strong>，旧有结构正在瓦解。' : ''}`
    : `本次牌阵以<em>${suitTheme.theme}</em>为主线，揭示你当前关注的领域。`;

  // ─── 3. 牌阵走向分析 ───
  let trajectory = '';
  if (cards.length >= 3) {
    const firstCard = cards[0];
    const lastCard = cards[cards.length - 1];
    const firstUpright = firstCard.orientation === '正位';
    const lastUpright = lastCard.orientation === '正位';

    if (!firstUpright && lastUpright) {
      trajectory = `牌阵从<strong>困惑的开端</strong>走向<em>清晰的结局</em>，这是一个<strong>由阴转阳、由暗入明</strong>的过程。`;
    } else if (firstUpright && !lastUpright) {
      trajectory = `牌阵从<strong>明朗的开局</strong>过渡到<em>需要调整的收尾</em>，提示不要掉以轻心，最后阶段需要更谨慎。`;
    } else if (firstUpright && lastUpright) {
      trajectory = `牌阵从<strong>正位起点</strong>到<em>正位终点</em>，整个过程是稳定上扬的趋势，结果趋于正向。`;
    } else {
      trajectory = `牌阵两端均出现逆位，提示整个过程中有<em>持续的内在功课</em>需要完成，难以一蹴而就。`;
    }
  }

  // ─── 4. 元素平衡分析 ───
  const elementAnalysis = Object.keys(elementCount).length > 1
    ? `本次牌阵出现 <strong>${Object.keys(elementCount).length} 种元素</strong>，${dominantElement?.[0]}元素最为突出（${dominantElement?.[1]}张），代表${elementTheme.quality}的能量占主导。`
    : `牌阵元素较为单一（<strong>${dominantElement?.[0]}</strong>），能量集中在${elementTheme.quality}的领域，建议有意识补充其他元素以达平衡。`;

  // ─── 5. 行动建议 ───
  let advice = '';
  if (energyLevel.class === 'pos') {
    advice = `<strong>顺势而为</strong>——当前能量流向有利，适合<em>主动出击、推进项目、表达自我</em>。但要留意不要因为顺利而掉以轻心。`;
  } else if (energyLevel.class === 'neg') {
    advice = `<strong>沉淀反思</strong>——逆位的能量提示<em>不要急于求成，先调整内在状态</em>。建议回顾过去 3 个月的决策，找出需要修正的地方。`;
  } else {
    advice = `<strong>保持觉知</strong>——平衡的能量需要<em>更细致的观察与选择</em>。在做重要决定时多听取不同视角，避免偏听偏信。`;
  }

  // ─── 6. 终极一句话总结 ───
  let summary = '';
  if (question) {
    summary = `关于"<strong>${question}</strong>"，`;
  }
  if (reversedRatio > 0.6) {
    summary += `牌阵给出<em style="color:var(--vermillion-light)">谨慎调整</em>的信号：当前不是强力推进的时候，先稳住阵脚再做打算。`;
  } else if (reversedRatio < 0.3) {
    summary += `牌阵呈现<em style="color:var(--jade)">积极推动</em>的态势：方向正确，时机成熟，可以放心前行。`;
  } else {
    summary += `牌阵呈现<em style="color:var(--gold-light)">有进有退</em>的状态：把握好节奏，顺势的部分快走，逆势的部分缓行。`;
  }

  // ─── HTML 渲染 ───
  let html = `<div class="tarot-interpretation">
    <div class="ti-header">
      <span class="ti-icon">✦</span>
      <span class="ti-title">牌阵智能解析</span>
      <span class="ti-subtitle">基于韦特体系 + 元素平衡 + 牌阵动力学</span>
    </div>

    <div class="ti-section theme">
      <div class="ti-section-label"><span class="ti-emoji">⚡</span>整体能量</div>
      <div class="ti-text">${energyLevel.label}：${energyLevel.desc}</div>
      <div class="ti-aspects">
        <div class="ti-aspect"><div class="ti-aspect-label">正位</div><div class="ti-aspect-value pos">${uprightCount}</div></div>
        <div class="ti-aspect"><div class="ti-aspect-label">逆位</div><div class="ti-aspect-value neg">${reversedCount}</div></div>
        <div class="ti-aspect"><div class="ti-aspect-label">总张数</div><div class="ti-aspect-value">${cards.length}</div></div>
        <div class="ti-aspect"><div class="ti-aspect-label">主元素</div><div class="ti-aspect-value neu">${dominantElement?.[0] || '—'}</div></div>
      </div>
    </div>

    <div class="ti-section energy">
      <div class="ti-section-label"><span class="ti-emoji">🎯</span>核心主题</div>
      <div class="ti-text">${themeText}</div>
      <div class="ti-text" style="margin-top:8px">${elementAnalysis}</div>
    </div>`;

  if (trajectory) {
    html += `<div class="ti-section outlook">
      <div class="ti-section-label"><span class="ti-emoji">🌊</span>牌阵走向</div>
      <div class="ti-text">${trajectory}</div>
    </div>`;
  }

  html += `<div class="ti-section advice">
      <div class="ti-section-label"><span class="ti-emoji">💡</span>行动建议</div>
      <div class="ti-text">${advice}</div>
    </div>

    <div class="ti-summary-box">
      ${summary}
    </div>
  </div>`;

  return html;
}


// ════════════════════════════════════════════════
//  4. 六爻
// ════════════════════════════════════════════════
async function submitLiuyao() {
  const question = val('liuyao-question') || '心诚则灵';
  setLoading('liuyao', true);
  setResult('liuyao', '');
  try {
    const d = await authedFetch('/api/liuyao', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ question }) });
    if (d && d.originalGua) renderLiuyao(d);
    else errMsg('liuyao', (d && (d.error || d.message)) || '起卦失败');
  } catch (e) { handleApiError('liuyao', e); }
  finally { setLoading('liuyao', false); }
}

function renderLiuyao(d) {
  const o = d.originalGua, c = d.changedGua;
  let h = `<div class="result-card liuyao-result"><div class="result-title">六爻卦象</div>`;
  if (d.question && d.question !== '心诚则灵') h += `<p style="color:var(--text-dim);font-size:0.8rem;margin-bottom:12px">问: ${d.question}</p>`;
  h += `<div style="font-size:0.75rem;color:var(--text-dim);margin-bottom:8px">日辰: ${d.dayGanZhi}</div>`;
  h += `<div style="margin-bottom:16px">
    <div style="font-size:0.75rem;color:var(--text-dim);margin-bottom:4px">本卦</div>
    <div class="liuyao-gua-name">${o.name}</div>
    <div class="liuyao-gua-symbols">${o.upper.symbol}${o.lower.symbol}</div>
    <div style="font-size:0.7rem;color:var(--text-dim)">${o.upper.nature}上 ${o.lower.nature}下 · ${o.upper.element}/${o.lower.element}</div>
  </div>`;
  h += `<div style="margin:16px 0">`;
  for (let i = d.yaoDetails.length - 1; i >= 0; i--) {
    const yao = d.yaoDetails[i];
    const isYang = yao.yinYang === '阳';
    h += `<div class="liuyao-yao">
      <span class="yao-info">${yao.position} · ${yao.liuQin} · ${yao.name}${yao.changing ? ' · 动' : ''}</span>
      <div class="yao-line ${isYang ? '' : 'broken'} ${yao.changing ? 'changing' : ''}"></div>
    </div>`;
  }
  h += `</div>`;
  h += `<div style="font-size:0.75rem;color:var(--text-dim);margin:12px 0">世爻: ${d.shiYao} · 应爻: ${d.yingYao}</div>`;
  if (d.changingYao?.length > 0) {
    h += `<div class="liuyao-change">
      <div style="color:var(--gold-light);margin-bottom:6px">变卦: ${c.name}</div>
      <div>${c.upper.symbol}${c.lower.symbol} · ${c.upper.nature}上 ${c.lower.nature}下</div>
      <div style="margin-top:6px">动爻位置: ${d.changingYao.map(i => ['初爻','二爻','三爻','四爻','五爻','上爻'][i]).join('、')}</div>
    </div>`;
  }
  h += `</div>`;
  setResult('liuyao', h);
  saveResultToContext('liuyao', d);
}


// ════════════════════════════════════════════════
//  5. 合盘
// ════════════════════════════════════════════════
async function submitSynastry() {
  // 校验
  const aY = +val('sa-year'), aM = +val('sa-month'), aD = +val('sa-day');
  const aH = +val('sa-hour'), aMi = +val('sa-minute');
  const bY = +val('sb-year'), bM = +val('sb-month'), bD = +val('sb-day');
  const bH = +val('sb-hour'), bMi = +val('sb-minute');

  const vA = validateBirthInput(aY, aM, aD, aH, aMi);
  if (vA) return errMsg('synastry', 'A 盘: ' + vA);
  const vB = validateBirthInput(bY, bM, bD, bH, bMi);
  if (vB) return errMsg('synastry', 'B 盘: ' + vB);

  const aLat = parseFloat(val('sa-lat')), aLon = parseFloat(val('sa-lon'));
  const bLat = parseFloat(val('sb-lat')), bLon = parseFloat(val('sb-lon'));
  if (validateLatLon(aLat, aLon)) return errMsg('synastry', 'A 城市经纬度无效');
  if (validateLatLon(bLat, bLon)) return errMsg('synastry', 'B 城市经纬度无效');

  const personA = {
    year: aY, month: aM, day: aD, hour: aH, minute: aMi,
    lat: aLat, lon: aLon, tz: val('sa-tz') || 'Asia/Shanghai',
  };
  const personB = {
    year: bY, month: bM, day: bD, hour: bH, minute: bMi,
    lat: bLat, lon: bLon, tz: val('sb-tz') || 'Asia/Shanghai',
  };

  setLoading('synastry', true);
  setResult('synastry', '');

  try {
    const d = await authedFetch('/api/synastry', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ personA, personB }) });
    if (d && d.synastry) renderSynastry(d);
    else errMsg('synastry', (d && (d.error || d.message)) || '合盘失败');
  } catch (e) { handleApiError('synastry', e); }
  finally { setLoading('synastry', false); if (window.txUserCenter) window.txUserCenter.refreshQuota(); }
}

function renderSynastry(d) {
  const a = d.personA.summary;
  const b = d.personB.summary;
  const s = d.synastry;

  let h = `<div class="result-card">
    <div class="result-title">双方命盘速览</div>
    <div class="syn-grid">
      <div class="syn-person a">
        <span class="syn-name">A</span>
        <div class="syn-item"><span class="label">上升:</span><span class="value">${a.lagna} ${a.lagnaDeg}</span></div>
        <div class="syn-item"><span class="label">月亮:</span><span class="value">${a.moonSign} · ${a.moonNakshatra}</span></div>
        <div class="syn-item"><span class="label">月主:</span><span class="value">${a.moonLord}</span></div>
        <div class="syn-item"><span class="label">DK:</span><span class="value">${lordToCn(a.dk)}</span></div>
        <div class="syn-item"><span class="label">大运:</span><span class="value">${lordToCn(a.currentDasha)}</span></div>
      </div>
      <div class="syn-person b">
        <span class="syn-name">B</span>
        <div class="syn-item"><span class="label">上升:</span><span class="value">${b.lagna} ${b.lagnaDeg}</span></div>
        <div class="syn-item"><span class="label">月亮:</span><span class="value">${b.moonSign} · ${b.moonNakshatra}</span></div>
        <div class="syn-item"><span class="label">月主:</span><span class="value">${b.moonLord}</span></div>
        <div class="syn-item"><span class="label">DK:</span><span class="value">${lordToCn(b.dk)}</span></div>
        <div class="syn-item"><span class="label">大运:</span><span class="value">${lordToCn(b.currentDasha)}</span></div>
      </div>
    </div>
  </div>`;

  // 月亮连接
  h += `<div class="result-card">
    <div class="result-title">月亮连接 · Moon Bond</div>
    <div class="info-grid">
      <div class="info-item"><div class="label">A 看 B (Tara)</div><div class="value">${s.moonConnection.taraAtoB.value} / 9 · ${s.moonConnection.taraAtoB.note}</div></div>
      <div class="info-item"><div class="label">B 看 A (Tara)</div><div class="value">${s.moonConnection.taraBtoA.value} / 9 · ${s.moonConnection.taraBtoA.note}</div></div>
    </div>
    <div class="result-subtitle" style="margin-top:10px">Tara = 月亮跨盘距离，1/3/5/7 为吉，6/8/4 不稳定</div>
  </div>`;

  // 上升落宫
  h += `<div class="result-card">
    <div class="result-title">上升落宫 · Lagna Overlay</div>
    <div class="info-grid">
      <div class="info-item"><div class="label">A 上升在 B 盘</div><div class="value">${s.lagnaOverlay.A_lagna_in_B}</div></div>
      <div class="info-item"><div class="label">B 上升在 A 盘</div><div class="value">${s.lagnaOverlay.B_lagna_in_A}</div></div>
    </div>
  </div>`;

  // 大运同步
  h += `<div class="result-card">
    <div class="result-title">大运同步 · Dasha Sync</div>
    <div class="info-grid">
      <div class="info-item"><div class="label">A 当前大运</div><div class="value">${lordToCn(s.dashaSync.A_current)}</div></div>
      <div class="info-item"><div class="label">B 当前大运</div><div class="value">${lordToCn(s.dashaSync.B_current)}</div></div>
      <div class="info-item"><div class="label">同步状态</div><div class="value">${s.dashaSync.sync}</div></div>
    </div>
  </div>`;

  // 配偶指示星
  h += `<div class="result-card">
    <div class="result-title">DK 配偶指示星</div>
    <div class="info-grid">
      <div class="info-item"><div class="label">A 配偶指示星 (DK)</div><div class="value">${lordToCn(s.karakas.A_DK)}</div></div>
      <div class="info-item"><div class="label">B 配偶指示星 (DK)</div><div class="value">${lordToCn(s.karakas.B_DK)}</div></div>
    </div>
  </div>`;

  // 六维矩阵
  h += `<div class="result-card">
    <div class="result-title">六维综合 · Synastry Matrix</div>
    <div class="result-subtitle">不给单一总分, 多维度独立评估</div>
    <div class="syn-matrix">
      <div class="syn-dim"><div class="dim-name">情绪安全</div><div class="dim-val ${s.summary.emotionalHarmony}">${s.summary.emotionalHarmony === 'high' ? '高' : s.summary.emotionalHarmony === 'medium' ? '中' : '低'}</div></div>
      <div class="syn-dim"><div class="dim-name">吸引与亲密</div><div class="dim-val ${s.summary.attraction}">${s.summary.attraction === 'strong' ? '强' : '中'}</div></div>
      <div class="syn-dim"><div class="dim-name">时机同步</div><div class="dim-val ${s.summary.timing}">${s.summary.timing === 'aligned' ? '同步' : '错位'}</div></div>
    </div>
  </div>`;

  setResult('synastry', h);
  saveResultToContext('synastry', d);
}

// ════════════════════════════════════════════════
//  6. AI 历数问答（DeepSeek）
// ════════════════════════════════════════════════
const AI_SESSION_ID = 'txg_' + Math.random().toString(36).slice(2, 10);
let aiBusy = false;
let aiCurrentMode = 'auto';

function aiSetMode(mode, btn) {
  aiCurrentMode = mode;
  document.querySelectorAll('.ai-mode-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

// 启动时检查 AI 状态
fetch('/api/ai/status').then(r => r.json()).then(s => {
  const el = document.getElementById('ai-status');
  if (!el) return;
  if (s.configured) {
    el.innerHTML = `<span style="color:var(--gold-light)">● 已连接</span> · ${s.model}`;
  } else {
    el.innerHTML = `<span style="color:#e74c3c">● 未配置 API Key</span> · 请在 backend/.env 设置 DEEPSEEK_API_KEY`;
  }
}).catch(e => {
  const el = document.getElementById('ai-status');
  if (el) el.textContent = '● 连接失败';
});

function aiQuickAsk(q) {
  document.getElementById('ai-input').value = q;
  aiSend();
}

async function aiClearSession() {
  if (!confirm('确定要清空当前对话吗？')) return;
  try {
    await fetch('/api/ai/clear', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ sessionId: AI_SESSION_ID })
    });
    document.getElementById('ai-chat-box').innerHTML = `
      <div class="ai-welcome">
        <div class="ai-welcome-icon">🤖</div>
        <h3>对话已清空</h3>
        <p>欢迎继续向我提问 🌟</p>
      </div>`;
  } catch (e) {
    alert('清空失败: ' + e.message);
  }
}

function aiBuildContext() {
  const ctx = {};
  const r = window.__LAST_RESULTS__;

  if (document.getElementById('ai-ctx-bazi')?.checked && r.bazi) {
    const b = r.bazi;
    ctx.bazi = {
      日主: b.dayMaster || '?',
      四柱: `年柱${b.fourPillars?.year?.gan||'?'}${b.fourPillars?.year?.zhi||'?'} 月柱${b.fourPillars?.month?.gan||'?'}${b.fourPillars?.month?.zhi||'?'} 日柱${b.fourPillars?.day?.gan||'?'}${b.fourPillars?.day?.zhi||'?'} 时柱${b.fourPillars?.hour?.gan||'?'}${b.fourPillars?.hour?.zhi||'?'}`,
      大运: (b.dayun||[]).slice(0,3).map(d => `${d.gan||''}${d.zhi||''}(${d.startAge}-${d.endAge}岁)`).join(' → '),
    };
    if (b.enrichment) {
      ctx.bazi.格局 = b.enrichment.geJu?.pattern || '';
      ctx.bazi.旺衰 = b.enrichment.wangShuai?.conclusion || '';
      ctx.bazi.调候 = b.enrichment.tiaoHou?.yongShen || '';
    }
  }

  if (document.getElementById('ai-ctx-vedic')?.checked && r.vedic) {
    const v = r.vedic;
    ctx.vedic = {
      上升: `${v.lagna?.sign||'?'} ${v.lagna?.deg_str||''} (${v.lagna?.nakshatra?.name||''})`,
      行星: (v.planets||{}),
      月亮宿: v.planets?.Moon?.nakshatra?.name || '?',
      Dasha: (v.dashas||[]).filter(d=>d.is_current).map(d=>`${d.planet} ${d.start}~${d.end}`).join(', '),
      SAV总分: v.sav ? Object.values(v.sav).reduce((a,b)=>a+b,0) : '?',
    };
  }

  if (document.getElementById('ai-ctx-tarot')?.checked && r.tarot) {
    ctx.tarot = { 牌阵: r.tarot.spread||'', 牌面: (r.tarot.cards||[]).map(c => `${c.card} ${c.orientation}(${c.position})`) };
  }

  if (document.getElementById('ai-ctx-liuyao')?.checked && r.liuyao) {
    ctx.liuyao = r.liuyao;
  }

  if (document.getElementById('ai-ctx-synastry')?.checked && r.synastry) {
    ctx.synastry = r.synastry;
  }

  return ctx;
}

function aiAppendMsg(role, content) {
  const box = document.getElementById('ai-chat-box');
  // 首次发言前移除欢迎语
  if (box.querySelector('.ai-welcome')) {
    box.innerHTML = '';
  }
  const div = document.createElement('div');
  div.className = 'ai-msg ' + role;
  const avatar = role === 'user' ? '我' : 'AI';
  div.innerHTML = `
    <div class="avatar">${avatar}</div>
    <div>
      <div class="bubble">${content}</div>
    </div>`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  return div;
}

function aiFormatMarkdown(text) {
  // 简易 Markdown 渲染：粗体 + 行内代码 + 代码块 + 换行
  return text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/```([\s\S]*?)```/g, '<pre>$1</pre>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

async function aiSend() {
  if (aiBusy) return;
  const input = document.getElementById('ai-input');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  aiBusy = true;
  const btn = document.getElementById('ai-send-btn');
  btn.disabled = true;

  // 显示用户消息
  aiAppendMsg('user', aiFormatMarkdown(text));

  // 显示 AI 占位
  const aiMsgEl = aiAppendMsg('assistant', '<span class="thinking">思考中…</span>');

  try {
    const ctx = aiBuildContext();

    // 分析维度前缀
    const modePrefix = {
      auto: '', career: '[事业话题·传统历数参照] ', love: '[情感话题·传统历数参照] ',
      wealth: '[财务话题·传统历数参照] ', health: '[养生话题·传统医学参照] ',
      timing: '[时间节点·历法择时参照] ', dream: '[梦境·民俗释梦参照] '
    };
    const contextMsg = aiCurrentMode !== 'auto' ? (modePrefix[aiCurrentMode] || '') + text : text;

    const d = await authedFetch('/api/ai/chat', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        messages: [{ role: 'user', content: contextMsg }],
        context: ctx,
        sessionId: AI_SESSION_ID,
        temperature: 0.7,
        maxTokens: 1500,
      })
    });
    if (d && d.reply) {
      aiMsgEl.querySelector('.bubble').innerHTML = aiFormatMarkdown(d.reply);
      // 显示 token 用量（轻量提示）
      if (d.usage && d.usage.totalTokens) {
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = `📊 ${d.usage.totalTokens} tokens · ${d.model || 'deepseek-chat'}`;
        aiMsgEl.querySelector('.bubble').parentNode.appendChild(meta);
      }
    } else {
      aiMsgEl.querySelector('.bubble').innerHTML = `<span style="color:#e74c3c">⚠ ${(d && d.message) || '请求失败'}</span>`;
    }
  } catch (e) {
    if (e && e.code === 4029) {
      aiMsgEl.querySelector('.bubble').innerHTML = '<span style="color:var(--color-warn)">⚠ 今日 AI 额度已用完，升级 Pro 解锁无限次</span>';
      if (window.txPaywall) window.txPaywall.open('ai');
    } else if (e && e.code === 4001) {
      aiMsgEl.querySelector('.bubble').innerHTML = '<span style="color:var(--color-warn)">⚠ 请先登录</span>';
      if (window.txAuth) window.txAuth.open();
    } else {
      aiMsgEl.querySelector('.bubble').innerHTML = `<span style="color:#e74c3c">⚠ ${(e && e.message) || '网络错误'}</span>`;
    }
  } finally {
    aiBusy = false;
    btn.disabled = false;
    document.getElementById('ai-chat-box').scrollTop = 99999;
    if (window.txUserCenter) window.txUserCenter.refreshQuota();
  }
}

// Enter 发送 / Shift+Enter 换行
document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('ai-input');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        aiSend();
      }
    });
  }
});

// ═══ 示例演示 + 新手引导 ═══
function loadDemo(type) {
  const demos = {
    celebrity: { tab: 'vedic', year: 1962, month: 6, day: 22, hour: 21, minute: 15, lat: 22.27, lon: 114.17, tz: 'Asia/Hong_Kong' },
    bazi: { tab: 'bazi', year: 2000, month: 1, day: 1, hour: 12, minute: 0 },
    vedic: { tab: 'vedic', year: 2000, month: 1, day: 1, hour: 12, minute: 0, lat: 39.9, lon: 116.4, tz: 'Asia/Shanghai' },
    tarot: { tab: 'tarot' },
  };
  const d = demos[type]; if (!d) return;
  document.querySelector('[data-panel=\"'+d.tab+'\"]')?.click();
  if (d.tab === 'bazi') {
    document.getElementById('b-year').value = d.year; document.getElementById('b-month').value = d.month; document.getElementById('b-day').value = d.day; document.getElementById('b-hour').value = d.hour; document.getElementById('b-minute').value = d.minute;
    submitBazi();
  } else if (d.tab === 'vedic') {
    document.getElementById('v-year').value = d.year; document.getElementById('v-month').value = d.month; document.getElementById('v-day').value = d.day; document.getElementById('v-hour').value = d.hour; document.getElementById('v-minute').value = d.minute;
    if (d.lat) { document.getElementById('v-lat').value = d.lat; document.getElementById('v-lon').value = d.lon; document.getElementById('v-tz').value = d.tz; }
    submitVedic();
  } else if (d.tab === 'tarot') { submitTarot(); }
  setTimeout(() => { var rc = document.querySelector('.result-card'); if (rc) rc.scrollIntoView({ behavior: 'smooth' }); }, 800);
}
function closeGuide() { document.getElementById('guideOverlay').classList.add('hidden'); localStorage.setItem('guide_seen', '1'); }

