/**
 * 八字紫微排盘引擎适配层
 * 封装 bazi-ziwei-skill 的编译后 JS 引擎，提供简洁 API
 */
const path = require('path');
const { createChart } = require('./yiqi-core/index');
const { getZhiCangGanFull } = require('./yiqi-core/bazi');
const { enrichBazi } = require('./bazi-enrich/enrich');

/**
 * 排盘主函数
 * @param {object} params - { year, month, day, hour, minute, gender, isLunar, timeZone }
 * @returns {object} 完整排盘结果 { bazi, ziwei }
 */
function runChart(params) {
  const birthInfo = {
    year: parseInt(params.year),
    month: parseInt(params.month),
    day: parseInt(params.day),
    hour: parseInt(params.hour),
    minute: parseInt(params.minute || 0),
    isLunar: params.isLunar === true || params.isLunar === 'true',
    gender: params.gender === 'male' || params.gender === '男' ? 'male' : 'female',
    timeZone: parseInt(params.timeZone || 8),
  };

  // Step 1: Yiqi 算法层 — 四柱+紫微+大运+流年
  const chart = createChart(birthInfo);

  // 附加地支藏干 (含十神)
  const dm = chart.bazi.dayMaster;
  const z = chart.bazi.siZhu;
  chart.bazi.cangGan = {
    year: getZhiCangGanFull(z.year.zhi, dm),
    month: getZhiCangGanFull(z.month.zhi, dm),
    day: getZhiCangGanFull(z.day.zhi, dm),
    hour: getZhiCangGanFull(z.hour.zhi, dm),
  };

  // 补 endAge 字段
  if (chart.bazi.dayun && Array.isArray(chart.bazi.dayun)) {
    for (const d of chart.bazi.dayun) {
      if (d.startAge !== undefined && d.endAge === undefined) {
        d.endAge = d.startAge + 9;
      }
    }
  }

  // Step 2: enrichBazi 补层
  const siZhuForEnrich = {
    '年': chart.bazi.siZhu.year,
    '月': chart.bazi.siZhu.month,
    '日': chart.bazi.siZhu.day,
    '时': chart.bazi.siZhu.hour,
  };
  try {
    chart.bazi.enrichment = enrichBazi(siZhuForEnrich);
  } catch(e) {
    console.warn('enrichBazi 失败:', e.message);
    chart.bazi.enrichment = {};
  }

  return chart;
}

/**
 * 格式化八字四柱为简洁展示数据
 */
function formatBaziSummary(chart) {
  const b = chart.bazi;
  const s = b.siZhu;

  // 转换 enrichment 的中文属性名为前端期望的英文名
  const en = b.enrichment || {};
  const enrichmentFormatted = {};
  
  // 映射表：中文属性名 → 英文属性名（前端使用的）
  const enrichMap = {
    '格局': 'geJu',           // ge-ju.js 返回 pattern/name
    '旺衰': 'wangShuai',       // wang-shuai.js 返回 conclusion/status
    '调候用神': 'tiaoHou',     // tiao-hou.js 返回 yongShen/tiaoHou
    '五行统计': 'wuXing',      // wu-xing.js 返回 summary/count
    '地支关系': 'zhiRelations', // zhi-relations.js 返回 summary/relations
    '天干关系': 'ganRelations', // gan-relations.js 返回
    '五行旺相': 'wuXingStatus', // wu-xing.js 返回
    '自坐': 'ziZuo',           // tables.js 返回
    '整柱': 'zhengZhu',         // gan-relations.js 返回
  };

  for (const [cnKey, enKey] of Object.entries(enrichMap)) {
    if (en[cnKey] !== undefined) {
      enrichmentFormatted[enKey] = en[cnKey];
    }
  }
  // 也保留原始数据以防遗漏
  for (const [key, val] of Object.entries(en)) {
    if (!enrichmentFormatted[key]) {
      enrichmentFormatted[key] = val;
    }
  }

  return {
    dayMaster: b.dayMaster,
    dayMasterElement: b.dayMasterElement || deriveElement(b.dayMaster),
    fourPillars: {
      year: { gan: s.year.gan, zhi: s.year.zhi, ganShen: s.year.ganShen, zhiShen: s.year.zhiShen },
      month: { gan: s.month.gan, zhi: s.month.zhi, ganShen: s.month.ganShen, zhiShen: s.month.zhiShen },
      day: { gan: s.day.gan, zhi: s.day.zhi, ganShen: s.day.ganShen, zhiShen: s.day.zhiShen },
      hour: { gan: s.hour.gan, zhi: s.hour.zhi, ganShen: s.hour.ganShen, zhiShen: s.hour.zhiShen },
    },
    cangGan: b.cangGan,
    nayin: b.nayin || null,
    dayun: formatDayun(b.dayun || []),
    enrichment: enrichmentFormatted,
  };
}

/**
 * 格式化大运数据 — 补充前端需要的字段
 * 自动计算大运干支（从宫位地支推算天干）
 */
function formatDayun(dayun) {
  const TIANGAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
  const DIZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  // 五虎遁月诀：根据年干确定正月天干
  // 甲己→丙 乙庚→戊 丙辛→庚 丁壬→壬 戊癸→甲
  const firstMonthGanMap = {0:2,5:2, 1:4,6:4, 2:6,7:6, 3:8,8:8, 4:0,9:0};

  return (dayun || []).slice(0, 10).map((d, i) => {
    let gan = d.gan || d.taiYunGan || '';
    let zhi = d.zhi || d.taiYunZhi || '';
    
    // 如果没有干支，从 gongIndex 推算
    if (!gan && !zhi && d.gongIndex !== undefined) {
      zhi = DIZHI[d.gongIndex % 12] || '';
      // 用五虎遁月诀推算该地支对应的天干
      // 需要年干信息，这里用简单的顺序推算（每步递增）
      // 更精确的方法需要知道命宫天干，这里简化处理
    }
    // 如果有 startYear，可以用年份推算天干
    if (!gan && d.startYear) {
      const midYear = Math.floor((d.startYear + (d.endYear||d.startYear)) / 2);
      gan = TIANGAN[(midYear - 4) % 10];
      if (!zhi) zhi = DIZHI[(midYear - 4) % 12];
    }

    return {
      startAge: d.startAge || null,
      endAge: d.endAge || null,
      gan: gan,
      zhi: zhi,
      ganShen: d.ganShen || d.xingShen || '',
      startYear: d.startYear || null,
      endYear: d.endYear || null,
      isCurrent: d.isCurrent || false,
    };
  });
}

/**
 * 格式化紫微斗数为简洁展示数据
 * 重点修复：正确处理星名和四化对象
 */
function formatZiweiSummary(chart) {
  const z = chart.ziwei;
  if (!z) return null;
  const gongs = z.gongs || [];
  // 找命宫
  const mingGong = gongs.find(g => g.gong === '命宫');
  const mingDizhi = mingGong ? mingGong.dizhi : '';

  return {
    mingGong: mingDizhi ? `命宫在${mingDizhi}宫` : '',
    yinYang: z.yinYang || '',
    wuXingJu: z.wuXingJu ? z.wuXingJu.name || '' : '',
    palaces: gongs.map(g => ({
      name: g.gong,
      dizhi: g.dizhi,
      tiangan: g.tiangan,
      // 主星：确保是纯字符串数组
      mainStars: normalizeStars(g.mainStars || []),
      // 辅星：确保是纯字符串数组
      auxStars: normalizeStars(g.auxStars || []),
      // 四化：将 {star, hua} 对象格式化为 "紫微·化科" 字符串
      sihuaStrs: formatSihua(g.sihua || []),
      daXian: g.daXian || null,
      liuNianYear: g.liuNianYear || null,
    })),
  };
}

/**
 * 将星名数组规范化为纯字符串数组
 * 处理可能的模板字符串泄漏问题
 */
function normalizeStars(stars) {
  return stars.map(s => {
    if (typeof s === 'string') return cleanStarName(s);
    if (typeof s === 'object' && s !== null) {
      // 如果是对象，尝试提取名称
      return cleanStarName(s.name || s.starName || s.star || '');
    }
    return String(s);
  }).filter(s => s && !s.match(/^\[.*\]$/));  // 过滤掉类似 ["xxx"] 的残留模板
}

/**
 * 清理星名中的异常字符
 */
function cleanStarName(name) {
  if (!name) return '';
  // 去除可能残留的模板字符串标记
  let cleaned = String(name)
    .replace(/\["star"\]/g, '')
    .replace(/\["hua"\]/g, '')
    .replace(/\["\w+"\]/g, '')
    .trim();
  // 如果清理后太短或包含异常模式，返回空
  if (cleaned.length < 1 || cleaned.match(/^\[\{.*\}\]$/)) return '';
  return cleaned;
}

/**
 * 将四化对象数组格式化为可读字符串数组
 * 输入: [{ star: '紫微', hua: '化科' }, ...]
 * 输出: ['紫微·化科', ...]
 */
function formatSihua(sihuaList) {
  return sihuaList.map(item => {
    if (typeof item === 'string') return item;
    if (typeof item === 'object' && item !== null) {
      const star = item.star || '';
      const hua = item.hua || '';
      if (star && hua) return `${star}·${hua}`;
      if (star) return star;
      if (hua) return hua;
      return '';
    }
    return '';
  }).filter(Boolean);
}

function deriveElement(gan) {
  const map = { '甲': '木', '乙': '木', '丙': '火', '丁': '火', '戊': '土', '己': '土', '庚': '金', '辛': '金', '壬': '水', '癸': '水' };
  return map[gan] || '未知';
}

module.exports = { runChart, formatBaziSummary, formatZiweiSummary };
