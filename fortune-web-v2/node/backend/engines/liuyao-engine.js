/**
 * 六爻成卦规则引擎（演示用）— 纯 JS 实现
 * 基于传统六爻起卦法：铜钱法（三枚铜钱掷六次）
 */

const BAGUA = {
  '111': { name: '乾', symbol: '☰', element: '金', nature: '天' },
  '000': { name: '坤', symbol: '☷', element: '土', nature: '地' },
  '100': { name: '震', symbol: '☳', element: '木', nature: '雷' },
  '010': { name: '坎', symbol: '☵', element: '水', nature: '水' },
  '001': { name: '艮', symbol: '☶', element: '土', nature: '山' },
  '011': { name: '巽', symbol: '☴', element: '木', nature: '风' },
  '101': { name: '离', symbol: '☲', element: '火', nature: '火' },
  '110': { name: '兑', symbol: '☱', element: '金', nature: '泽' },
};

const TIAN_GAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const DI_ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
const WU_XING_GAN = { '甲':'木','乙':'木','丙':'火','丁':'火','戊':'土','己':'土','庚':'金','辛':'金','壬':'水','癸':'水' };
const WU_XING_ZHI = { '子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火','午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水' };

const LIU_QIN = { '木':'比劫','火':'食伤','土':'财','金':'官鬼','水':'印' };

// 64卦名
const GUA_NAMES = [
  '乾为天','坤为地','屯','蒙','需','讼','师','比',
  '小畜','履','泰','否','同人','大有','谦','豫',
  '随','蛊','临','观','噬嗑','贲','剥','复',
  '无妄','大畜','颐','大过','坎为水','离为火','咸','恒',
  '遁','大壮','晋','明夷','家人','睽','蹇','解',
  '损','益','夬','姤','萃','升','困','井',
  '革','鼎','震为雷','艮为山','渐','归妹','丰','旅',
  '巽为风','兑为泽','涣','节','中孚','小过','既济','未济'
];

function getGuaName(lower, upper) {
  // lower/upper are 3-bit strings bottom-to-top
  const lowerIdx = parseInt(lower.split('').reverse().join(''), 2);
  const upperIdx = parseInt(upper.split('').reverse().join(''), 2);
  const idx = lowerIdx * 8 + upperIdx;
  return GUA_NAMES[idx] || '未知卦';
}

function divine(question) {
  const now = new Date();
  const seed = now.getTime() + (question || '').length;

  // 掷铜钱六次，从下往上
  let lines = [];
  let rng = mulberry32(seed);

  for (let i = 0; i < 6; i++) {
    let coins = 0;
    for (let j = 0; j < 3; j++) {
      coins += rng() > 0.5 ? 3 : 2;
    }
    // 6=老阴(动), 7=少阳, 8=少阴, 9=老阳(动)
    let yao;
    if (coins === 6) yao = { value: 0, changing: true, name: '老阴' };
    else if (coins === 7) yao = { value: 1, changing: false, name: '少阳' };
    else if (coins === 8) yao = { value: 0, changing: false, name: '少阴' };
    else yao = { value: 1, changing: true, name: '老阳' };
    lines.push(yao);
  }

  // 原卦 (本卦)
  const originalBits = lines.map(l => String(l.value)).join('');
  const lowerOriginal = originalBits.slice(0, 3).split('').reverse().join('');
  const upperOriginal = originalBits.slice(3, 6).split('').reverse().join('');
  const originalGua = getGuaName(lowerOriginal, upperOriginal);

  // 变卦
  const changedBits = lines.map(l => l.changing ? String(1 - l.value) : String(l.value)).join('');
  const lowerChanged = changedBits.slice(0, 3).split('').reverse().join('');
  const upperChanged = changedBits.slice(3, 6).split('').reverse().join('');
  const changedGua = getGuaName(lowerChanged, upperChanged);

  // 日辰 (当前天干地支 — 简化版)
  const dayGanZhi = getDayGanZhi(now);

  // 六亲排定 (简化:以日干定六亲)
  const dayGan = dayGanZhi[0];
  const dayElement = WU_XING_GAN[dayGan] || '土';
  const palaceElement = dayElement;

  // 各爻六亲
  const yaoDetails = lines.map((l, i) => {
    const yaoElement = i < 3
      ? BAGUA[lowerOriginal]?.element
      : BAGUA[upperOriginal]?.element;
    let relation;
    if (yaoElement === palaceElement) relation = '比劫';
    else if (isGenerating(palaceElement, yaoElement)) relation = '食伤';
    else if (isGenerating(yaoElement, palaceElement)) relation = '印';
    else if (isOvercoming(palaceElement, yaoElement)) relation = '财';
    else if (isOvercoming(yaoElement, palaceElement)) relation = '官鬼';
    else relation = '比劫';

    return {
      position: ['初爻','二爻','三爻','四爻','五爻','上爻'][i],
      yinYang: l.value === 1 ? '阳' : '阴',
      changing: l.changing,
      name: l.name,
      element: yaoElement,
      liuQin: relation,
    };
  });

  // 世应 (简化:以卦序定)
  const shiYao = 2; // 简化
  const yingYao = (shiYao + 3) % 6;

  return {
    question: question || '心诚则灵',
    time: now.toISOString(),
    dayGanZhi: dayGanZhi,
    originalGua: {
      name: originalGua,
      lower: BAGUA[lowerOriginal],
      upper: BAGUA[upperOriginal],
    },
    changedGua: {
      name: changedGua,
      lower: BAGUA[lowerChanged],
      upper: BAGUA[upperChanged],
    },
    yaoDetails: yaoDetails,
    changingYao: lines.map((l, i) => l.changing ? i : -1).filter(i => i >= 0),
    shiYao: ['初爻','二爻','三爻','四爻','五爻','上爻'][shiYao],
    yingYao: ['初爻','二爻','三爻','四爻','五爻','上爻'][yingYao],
  };
}

function getDayGanZhi(date) {
  // 简化的干支日计算 (基准: 1900-01-31 = 甲子日)
  const base = new Date(1900, 0, 31);
  const diff = Math.floor((date - base) / 86400000);
  const ganIdx = ((diff % 10) + 10) % 10;
  const zhiIdx = ((diff % 12) + 12) % 12;
  return TIAN_GAN[ganIdx] + DI_ZHI[zhiIdx];
}

function isGenerating(a, b) {
  const gen = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' };
  return gen[a] === b;
}

function isOvercoming(a, b) {
  const over = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };
  return over[a] === b;
}

function mulberry32(a) {
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

module.exports = { divine };
