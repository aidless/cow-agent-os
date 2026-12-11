/* ============================================
   万象 v2.1 — 奇门遁甲 + 梅花易数 前端逻辑
   ============================================ */

// ════════════════════════════════════════════════
//  奇门遁甲
// ════════════════════════════════════════════════

/** 提交奇门遁甲排盘 */
async function submitQimen() {
  setLoading('qimen', true);
  try {
    const body = {
      year: +val('q-year'),
      month: +val('q-month'),
      day: +val('q-day'),
      hour: +val('q-hour'),
      minute: +val('q-minute'),
      lon: +val('q-lon') || 116.4,
    };
    const r = await fetch('/api/qimen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = await r.json();
    if (d.success) {
      renderQimen(d.chart);
    } else {
      errMsg('qimen', d.error || '排盘失败');
    }
  } catch (e) {
    errMsg('qimen', e.message);
  } finally {
    setLoading('qimen', false);
  }
}

/** 渲染奇门遁甲盘 — 解析 render 字符串为 CSS Grid 九宫格 */
function renderQimen(chart) {
  if (!chart || !chart.render) {
    setResult('qimen', '<div class="error-msg">⚠ 引擎未返回渲染结果</div>');
    return;
  }

  const lines = chart.render.split('\n');
  let title = '';
  let zhiFu = '';
  let zhiShi = '';
  const cellLines = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('奇门遁甲')) {
      title = trimmed;
    } else if (trimmed.startsWith('值符:')) {
      // 解析 "值符: 冲星  值使: 伤门"
      const mFu = trimmed.match(/值符:\s*(\S+)/);
      const mShi = trimmed.match(/值使:\s*(\S+)/);
      if (mFu) zhiFu = mFu[1];
      if (mShi) zhiShi = mShi[1];
    } else if (
      trimmed.includes('│') &&
      !trimmed.startsWith('┌') &&
      !trimmed.startsWith('├') &&
      !trimmed.startsWith('└')
    ) {
      cellLines.push(trimmed);
    }
  }

  // cellLines alternate: stars[0..2], ganzhi[0..2]
  const starsRows = [];
  const ganzhiRows = [];
  for (let i = 0; i < cellLines.length; i++) {
    const cells = cellLines[i]
      .split('│')
      .map(function (c) { return c.trim(); })
      .filter(function (c) { return c.length > 0; });
    if (cells.length === 3) {
      if (i % 2 === 0) {
        starsRows.push(cells);
      } else {
        ganzhiRows.push(cells);
      }
    }
  }

  // 标题行（含局数）
  let html = '<div class="result-card">';
  html += '<div class="result-title">🀄 奇门遁甲盘</div>';
  html += '<div class="qimen-header-title">' + escapeHtml(title) + '</div>';
  html +=
    '<div class="qimen-header-meta">值符: ' +
    escapeHtml(zhiFu) +
    '　值使: ' +
    escapeHtml(zhiShi) +
    '</div>';

  // 九宫格
  html += '<div class="qimen-grid">';
  for (var row = 0; row < 3; row++) {
    for (var col = 0; col < 3; col++) {
      html += '<div class="qimen-cell">';
      html +=
        '<div class="stars">' +
        escapeHtml((starsRows[row] || [])[col] || '') +
        '</div>';
      html +=
        '<div class="ganzhi">' +
        escapeHtml((ganzhiRows[row] || [])[col] || '') +
        '</div>';
      html += '</div>';
    }
  }
  html += '</div>';

  // 解读
  if (chart.summary) {
    html +=
      '<div class="qimen-summary"><h3>📋 解读</h3><pre>' +
      escapeHtml(String(chart.summary)) +
      '</pre></div>';
  }

  html += '</div>';
  setResult('qimen', html);
}


// ════════════════════════════════════════════════
//  梅花易数
// ════════════════════════════════════════════════

/** 提交梅花易数起卦 */
async function submitMeihua() {
  setLoading('meihua', true);
  try {
    var n1 = val('m-n1').trim();
    var n2 = val('m-n2').trim();
    var n3 = val('m-n3').trim();

    var body = {};
    if (n1 !== '' && n2 !== '' && n3 !== '') {
      body.num1 = +n1;
      body.num2 = +n2;
      body.num3 = +n3;
    }

    var r = await fetch('/api/meihua', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    var d = await r.json();
    if (d.success) {
      renderMeihua(d.chart);
    } else {
      errMsg('meihua', d.error || '起卦失败');
    }
  } catch (e) {
    errMsg('meihua', e.message);
  } finally {
    setLoading('meihua', false);
  }
}

/** 八卦符号映射 */
var TRIGRAM_SYMBOLS = {
  '乾': '☰', '兑': '☱', '离': '☲', '震': '☳',
  '巽': '☴', '坎': '☵', '艮': '☶', '坤': '☷',
};

/** 渲染梅花易数卦象 — 三张卦象卡片（本卦/互卦/变卦） */
function renderMeihua(chart) {
  if (!chart) {
    setResult('meihua', '<div class="error-msg">⚠ 引擎未返回结果</div>');
    return;
  }

  // 兼容旧格式：如果有 original_gua / transformed_gua 走旧渲染
  if ((chart.original_gua || chart.transformed_gua) && !chart.original) {
    renderMeihuaLegacy(chart);
    return;
  }

  // 新格式：original / mutual / changed 结构化数据
  if (!chart.original) {
    setResult('meihua', '<div class="error-msg">⚠ 引擎未返回卦象数据</div>');
    return;
  }

  var guas = [
    { key: 'original', label: '📌 本卦', data: chart.original },
    { key: 'mutual', label: '🔄 互卦', data: chart.mutual },
    { key: 'changed', label: '➡ 变卦', data: chart.changed },
  ];

  var ti = chart.ti;
  var yong = chart.yong;
  var movingLine = chart.moving_line;

  var html = '<div class="result-card">';
  html += '<div class="result-title">🌸 梅花易数卦象</div>';
  html += '<div class="meihua-cards">';

  for (var i = 0; i < guas.length; i++) {
    var g = guas[i];
    if (!g.data) continue;

    // 体卦判断：上卦或下卦是体卦
    var isTi =
      ti && (g.data.upper === ti || g.data.lower === ti);
    var upperSym = TRIGRAM_SYMBOLS[g.data.upper] || g.data.upper;
    var lowerSym = TRIGRAM_SYMBOLS[g.data.lower] || g.data.lower;

    html += '<div class="meihua-card' + (isTi ? ' ti' : '') + '">';
    html += '<div class="name">' + escapeHtml(g.data.name) + '</div>';
    html +=
      '<div class="trigram">' +
      escapeHtml(upperSym) +
      '<br>' +
      escapeHtml(lowerSym) +
      '</div>';
    html +=
      '<div class="sub">上' +
      escapeHtml(g.data.upper) +
      ' · 下' +
      escapeHtml(g.data.lower) +
      '</div>';

    // 体用标注
    if (ti && yong) {
      var tags = [];
      if (g.data.upper === ti || g.data.lower === ti) {
        tags.push('<span class="ti-badge">体</span>');
      }
      if (g.data.upper === yong || g.data.lower === yong) {
        tags.push('<span class="yong-badge">用</span>');
      }
      if (tags.length > 0) {
        html += '<div class="tiyong-tags">' + tags.join(' ') + '</div>';
      }
    }

    // 动爻标注（仅本卦显示）
    if (movingLine && g.key === 'original') {
      html +=
        '<div class="moving-line-badge">动爻 · 第' +
        movingLine +
        '爻</div>';
    }

    html += '</div>';
  }

  html += '</div>';

  // 体用关系说明
  if (ti && yong) {
    html += '<div class="meihua-tiyong">';
    html +=
      '<span class="ti-label">体卦: ' +
      escapeHtml(ti) +
      '（我）</span>';
    html +=
      '<span class="yong-label">用卦: ' +
      escapeHtml(yong) +
      '（事）</span>';
    html += '</div>';
  }

  // 解读
  if (chart.summary) {
    html +=
      '<div class="meihua-summary"><h3>📋 卦辞解读</h3><pre>' +
      escapeHtml(String(chart.summary)) +
      '</pre></div>';
  }

  html += '</div>';
  setResult('meihua', html);
}

/** 旧格式梅花易数渲染（兼容回退） */
function renderMeihuaLegacy(chart) {
  var html = '<div class="result-card">';
  html += '<div class="result-title">🌸 梅花易数卦象</div>';

  if (chart.render) {
    html +=
      '<pre class="meihua-render">' +
      escapeHtml(String(chart.render)) +
      '</pre>';
  }

  html += '<div class="meihua-guas">';
  if (chart.original_gua) {
    html +=
      '<div class="gua-card"><h4>📌 本卦</h4><pre>' +
      escapeHtml(String(chart.original_gua)) +
      '</pre></div>';
  }
  if (chart.interactive_gua) {
    html +=
      '<div class="gua-card"><h4>🔄 互卦</h4><pre>' +
      escapeHtml(String(chart.interactive_gua)) +
      '</pre></div>';
  }
  if (chart.transformed_gua) {
    html +=
      '<div class="gua-card"><h4>➡ 变卦</h4><pre>' +
      escapeHtml(String(chart.transformed_gua)) +
      '</pre></div>';
  }
  html += '</div>';

  if (chart.summary) {
    html +=
      '<div class="meihua-summary"><h3>📋 卦辞解读</h3><pre>' +
      escapeHtml(String(chart.summary)) +
      '</pre></div>';
  }

  html += '</div>';
  setResult('meihua', html);
}


// ════════════════════════════════════════════════
//  工具函数
// ════════════════════════════════════════════════

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
