/**
 * 场景化演示文案引擎
 * 按场景选择历数数据，生成「规则讲解」而非断语：系统 prompt 禁止预测/吉凶/决策建议
 */

const axios = require('axios');

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_BASE_URL = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1';
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

// 场景到体系的映射
const SCENARIO_MAPPING = {
  career: {
    primary: 'bazi',
    label: '事业方向',
    prompt: '用户关注事业/工作话题。请讲清楚传统四柱体系里与事业相关的概念是怎么定义的：日主强弱如何判、官杀与食伤指什么、大运流年按什么规则排；说明这是古人的分类模型，不作职业判断，也不给行动建议。'
  },
  love: {
    primary: 'bazi',
    label: '感情缘分',
    prompt: '用户关注情感/婚恋话题。请说明配偶宫（日支）、桃花、配偶十神这些术语的来源与推算规则，以及不同流派对同一命例的分歧；不得判断感情走向、不得给出择偶或复合建议。'
  },
  timing: {
    primary: 'bazi',
    label: '时机选择',
    prompt: '用户关注时间节点话题。请讲解流年、大运、月建的计算规则（从公历到干支的换算与节气分月），并交代传统择时观念的文化背景；不得给出何时应当如何行动的建议。'
  },
  self: {
    primary: 'bazi',
    label: '自我探索',
    prompt: '用户想了解这套体系如何描述人的特质。请说明日主、五行分布、十神组合的定义与推演步骤，并强调它不是现代心理学测评，不能用来判定一个人的能力或方向。'
  },
  random: {
    primary: 'liuyao',
    label: '随机一卦',
    prompt: '系统按公开规则随机生成了一卦。请讲解六爻的成卦规则（三枚铜钱的概率分布、本卦变卦如何形成、世应与六亲如何定位），说明这是随机与规则的演示，不对所问之事作任何判断。'
  }
};

/**
 * 调用排盘引擎获取数据
 */
function getChartData(primary, birthDate, birthTime, gender) {
  let chartData = {};

  if (primary === 'bazi') {
    const chartEngine = require('./chart-engine');
    const result = chartEngine.runChart({
      year: birthDate.year,
      month: birthDate.month,
      day: birthDate.day,
      hour: birthTime.hour || 12,
      minute: birthTime.minute || 0,
      gender: gender || 'male'
    });
    chartData.bazi = {
      siZhu: result.bazi?.siZhu,
      dayMaster: result.bazi?.dayMaster,
      wuXing: result.bazi?.wuXing,
      shiShen: result.bazi?.shiShen,
      dayun: result.bazi?.dayun?.slice(0, 5),
    };
  } else if (primary === 'liuyao') {
    const liuyaoEngine = require('./liuyao-engine');
    chartData.liuyao = liuyaoEngine.divine();
  }

  return chartData;
}

/**
 * 直接调用 DeepSeek API（不走 Express 路由）
 */
async function callDeepSeek(prompt) {
  if (!DEEPSEEK_API_KEY) {
    return '暂未配置 AI 讲解服务，请稍后再试。';
  }

  try {
    const resp = await axios.post(
      `${DEEPSEEK_BASE_URL}/chat/completions`,
      {
        model: DEEPSEEK_MODEL,
        messages: [
          {
            role: 'system',
            content: '你是「泰玄小站」的历法与文化讲解员。任务是讲清楚传统历数模型的规则与文献背景，不做占卜、不预测、不断吉凶、不给决策建议。硬性边界：不得出现"某年会转运/某月不利"一类断语，不得给医疗、投资、婚恋、职业建议，不得提供择日化解改运类操作，引用古籍吉凶宜忌时须标明是古人的观念记录。回答分三段：【依据】引用具体数据点并说明按哪条规则算出；【讲解】解释规则与概念、流派分歧、常见误读；【边界与参照】说明这套传统模型能说明什么、不能说明什么，现实决策应求助医生、法律顾问、专业财务规划等正规渠道。200-400字。末尾固定一句：以上内容为传统文化与历法知识介绍，不构成任何决策建议。'
          },
          { role: 'user', content: prompt }
        ],
        temperature: 0.8,
        max_tokens: 1000,
      },
      {
        headers: {
          'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
          'Content-Type': 'application/json',
        },
        timeout: 60000,
      }
    );

    return resp.data.choices?.[0]?.message?.content || '暂时无法生成讲解，请稍后再试。';
  } catch (err) {
    console.error('[reading-engine] DeepSeek API error:', err.response?.data || err.message);
    return 'AI 讲解暂时不可用，请稍后再试。';
  }
}

/**
 * 主入口：生成场景化解读
 */
async function generateReading({ scenario, birthDate, birthTime, gender, question }, userId) {
  const mapping = SCENARIO_MAPPING[scenario];
  if (!mapping) throw new Error('Invalid scenario: ' + scenario);

  // 1. 获取排盘数据
  const chartData = getChartData(mapping.primary, birthDate, birthTime, gender);

  // 2. 构建 prompt
  let prompt = mapping.prompt + '\n\n';

  if (chartData.bazi) {
    const b = chartData.bazi;
    prompt += `八字四柱：${JSON.stringify(b.siZhu)}\n`;
    prompt += `日主：${JSON.stringify(b.dayMaster)}\n`;
    prompt += `五行分布：${JSON.stringify(b.wuXing)}\n`;
    if (b.dayun) prompt += `近期大运：${JSON.stringify(b.dayun)}\n`;
    prompt += '\n';
  }
  if (chartData.liuyao) {
    prompt += `六爻卦象：${JSON.stringify(chartData.liuyao)}\n\n`;
  }
  if (question) {
    prompt += `用户具体问题：${question}\n\n`;
  }
  prompt += '请给出温暖、有洞察力、实用的解读。';

  // 3. 调用 AI 生成解读
  const reading = await callDeepSeek(prompt);

  // 4. 返回结果
  return {
    scenario,
    scenarioLabel: mapping.label,
    primary: mapping.primary,
    chartData,
    summary: reading.replace(/【.*?】/g, '').trim().substring(0, 80) + '…',
    reading,
    createdAt: new Date().toISOString()
  };
}

module.exports = {
  generateReading,
  SCENARIO_MAPPING
};
