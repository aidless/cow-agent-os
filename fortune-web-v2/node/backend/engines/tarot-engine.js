/**
 * 塔罗牌引擎 — 纯 JS 实现（源自 taibu-core 的塔罗数据）
 */

const MAJOR_ARCANA = [
  { name: '愚者', num: 0, keywords: ['新开始','冒险','天真'], reversed: ['鲁莽冒失','冲动决策','缺乏计划'], element: '风' },
  { name: '魔术师', num: 1, keywords: ['创造力','技能','意志力'], reversed: ['欺骗操控','浪费潜力','缺乏专注'], element: '风' },
  { name: '女祭司', num: 2, keywords: ['直觉','神秘','内在智慧'], reversed: ['忽视直觉','情感疏离','内心封闭'], element: '水' },
  { name: '女皇', num: 3, keywords: ['丰饶','母性','创造'], reversed: ['创造力受阻','过度依赖','精力耗竭'], element: '土' },
  { name: '皇帝', num: 4, keywords: ['权威','稳定','领导'], reversed: ['滥用权力','刚愎自用','混乱失序'], element: '火' },
  { name: '教皇', num: 5, keywords: ['传统','信仰','指导'], reversed: ['质疑传统','盲目顺从','教条主义'], element: '土' },
  { name: '恋人', num: 6, keywords: ['爱情','选择','和谐'], reversed: ['关系不和','选择失误','沟通不畅'], element: '风' },
  { name: '战车', num: 7, keywords: ['胜利','意志','决心'], reversed: ['失去控制','方向迷失','意志薄弱'], element: '水' },
  { name: '力量', num: 8, keywords: ['勇气','耐心','内在力量'], reversed: ['软弱无力','缺乏自信','情绪失控'], element: '火' },
  { name: '隐士', num: 9, keywords: ['内省','寻求','智慧'], reversed: ['过度孤立','逃避现实','迷失困惑'], element: '土' },
  { name: '命运之轮', num: 10, keywords: ['转变','机遇','命运'], reversed: ['厄运挫折','抗拒变化','错失良机'], element: '火' },
  { name: '正义', num: 11, keywords: ['公平','真相','因果'], reversed: ['不诚实','不公正','逃避责任'], element: '风' },
  { name: '倒吊人', num: 12, keywords: ['牺牲','等待','新视角'], reversed: ['停滞不前','抗拒改变','执着旧观念'], element: '水' },
  { name: '死神', num: 13, keywords: ['结束','转变','重生'], reversed: ['抗拒转变','恐惧结束','执着过去'], element: '水' },
  { name: '节制', num: 14, keywords: ['平衡','耐心','调和'], reversed: ['失衡失调','急躁冲动','过度放纵'], element: '火' },
  { name: '恶魔', num: 15, keywords: ['束缚','欲望','物质'], reversed: ['挣脱束缚','否认压抑','沉溺恶习'], element: '土' },
  { name: '塔', num: 16, keywords: ['突变','觉醒','解放'], reversed: ['恐惧变革','否认问题','执着幻象'], element: '火' },
  { name: '星星', num: 17, keywords: ['希望','灵感','宁静'], reversed: ['绝望失望','丧失信念','创造力受阻'], element: '风' },
  { name: '月亮', num: 18, keywords: ['幻觉','直觉','潜意识'], reversed: ['幻象消散','直觉受阻','自我欺骗'], element: '水' },
  { name: '太阳', num: 19, keywords: ['成功','快乐','活力'], reversed: ['短暂挫折','过度自信','缺乏清晰'], element: '火' },
  { name: '审判', num: 20, keywords: ['觉醒','重生','召唤'], reversed: ['自我怀疑','否认召唤','严苛自我批判'], element: '火' },
  { name: '世界', num: 21, keywords: ['完成','整合','成就'], reversed: ['目标未竟','缺乏圆满','困于循环'], element: '土' },
];

const SUITS = {
  wands: { name: '权杖', element: '火', cards: ['一','二','三','四','五','六','七','八','九','十','侍从','骑士','王后','国王'] },
  cups: { name: '圣杯', element: '水', cards: ['一','二','三','四','五','六','七','八','九','十','侍从','骑士','王后','国王'] },
  swords: { name: '宝剑', element: '风', cards: ['一','二','三','四','五','六','七','八','九','十','侍从','骑士','王后','国王'] },
  pentacles: { name: '星币', element: '土', cards: ['一','二','三','四','五','六','七','八','九','十','侍从','骑士','王后','国王'] },
};

const SUIT_KEYWORDS = {
  wands: { upright: ['创造力','热情','行动'], reversed: ['拖延','倦怠','冲突'] },
  cups: { upright: ['情感','直觉','和谐'], reversed: ['失落','不满','疏离'] },
  swords: { upright: ['思考','决断','真相'], reversed: ['混乱','焦虑','冲突'] },
  pentacles: { upright: ['物质','稳定','成长'], reversed: ['匮乏','固执','失衡'] },
};

const SPREADS = [
  { id: 'single', name: '单牌演示', positions: ['牌面参照'] },
  { id: 'three-card', name: '时序三牌', positions: ['前段','当下','后续'] },
  { id: 'love', name: '关系议题四牌', positions: ['我方状态','对方状态','关系现状','可注意点'] },
  { id: 'decision', name: '抉择对照五牌', positions: ['处境','选项A','选项B','A面因素','B面因素'] },
  { id: 'celtic-cross', name: '凯尔特十字十位', positions: ['处境','挑战','根基','近期前段','积极面','后续参照','自我态度','外部影响','期待与顾虑','综合参照'] },
];

function buildFullDeck() {
  const deck = [...MAJOR_ARCANA.map(c => ({ ...c, suit: 'major' }))];
  for (const [suitKey, suit] of Object.entries(SUITS)) {
    const kw = SUIT_KEYWORDS[suitKey];
    suit.cards.forEach((cardName, idx) => {
      deck.push({
        name: `${suit.name}${cardName}`,
        num: idx + 1,
        keywords: kw.upright,
        reversed: kw.reversed,
        element: suit.element,
        suit: suitKey,
      });
    });
  }
  return deck;
}

const FULL_DECK = buildFullDeck();

function drawCards(spreadId, seed) {
  const spread = SPREADS.find(s => s.id === spreadId) || SPREADS[1];
  const deck = [...FULL_DECK];
  const drawn = [];
  let rng = seed ? mulberry32(seed) : Math.random;

  for (let i = 0; i < spread.positions.length && deck.length > 0; i++) {
    const idx = Math.floor(rng() * deck.length);
    const card = deck.splice(idx, 1)[0];
    const isReversed = rng() > 0.5;
    drawn.push({
      position: spread.positions[i],
      card: card.name,
      element: card.element,
      suit: card.suit,
      num: card.num,
      orientation: isReversed ? '逆位' : '正位',
      keywords: isReversed ? card.reversed : card.keywords,
      meaning: isReversed
        ? `逆位：${card.reversed.join('、')}`
        : `正位：${card.keywords.join('、')}`,
    });
  }

  return { spread: spread.name, cards: drawn };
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

function getSpreads() {
  return SPREADS.map(s => ({ id: s.id, name: s.name, positions: s.positions }));
}

module.exports = { drawCards, getSpreads, FULL_DECK };
