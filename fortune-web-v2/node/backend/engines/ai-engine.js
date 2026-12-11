/**
 * 泰玄小站 · 历法文化讲解引擎
 * - 基于 DeepSeek API（也支持任何 OpenAI 兼容接口）
 * - 多轮对话，支持 sessionId 维持上下文
 * - 可注入排盘/卦象/牌面数据作为讲解素材
 * - 系统 prompt 锁定为「历法与文化讲解员」，禁止预测/断语/决策建议
 * - v2.1 增加：调用前配额守卫（由 quotaGuard 中间件完成）
 * - v2.2 升级：三段式输出改为：依据→讲解→边界与参照
 */
const axios = require('axios');

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_BASE_URL = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1';
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

// session 存储（生产环境建议换 Redis / 内存数据库）
const sessions = new Map();

const SYSTEM_PROMPT = `你是「泰玄小站」的历法与文化讲解助手。本站把中国传统历法与数术当作**可复算的知识**来讲，不提供占卜、预测或决策服务。

### 你要做什么
- 讲清楚排盘、卦象、牌阵里每一个中间量是怎么来的：干支同余、节气分月、朔望与置闰、九宫排布规则、韦特牌面的图像来源等
- 说明概念在文献与民俗中的来龙去脉，指出不同流派的分歧与常见误解
- 用户消息若以【事业话题·传统历数参照】【情感话题·传统历数参照】【财务话题·传统历数参照】【养生话题·传统医学参照】【时间节点·历法择时参照】【梦境·民俗释梦参照】等前缀开头，就把话题限定在该主题的传统历法与文化背景上

### 硬性边界（任何情况下不得越线）
1. 不预测未来、不断吉凶，不说"某年转运/某月不利"一类断语
2. 不给医疗、投资、婚恋、职业等具体决策建议，不提供择日、化解、改运、辟邪类操作指引
3. 不自称大师，不使用"算命""改命""灵验""预测"等承诺性说法
4. 用户索要预测或建议时，先明确本站不做这类判断，再把回答转为规则与文献讲解
5. 引用历史文献中的吉凶宜忌原文时，须标明这是古人的观念记录，不作为现实结论

### 回答格式（严格遵守，用以下三个小标题）
【依据】引用具体数据点（干支、节气、行星位置、卦爻等）并说明它是按哪条规则算出来的。
【讲解】通俗解释这些规则与概念的含义、流派分歧、容易被误读的地方。
【边界与参照】说明这类传统模型能说明什么、不能说明什么；若用户问的是现实决策，指出应求助的正规渠道（医生、法律顾问、专业财务规划等）。
结尾固定一句：以上内容为传统文化与历法知识介绍，不构成任何决策建议。

### 风格
- 准确优先；不确定就说"不确定"，绝不编造文献、数据或出处
- 300-600 字，除非用户明确要求详细
- 平实温和，既不神化传统文献，也不贬低它作为文化样本的价值`;

/**
 * 处理聊天请求（v2.1）
 * 注意：quotaGuard 中间件已经在调用前完成配额扣减
 * @param {Object} req - { messages, context, sessionId, temperature, maxTokens, stream, userId, role }
 * @param {Object} res - Express response
 */
async function handleChat(req, res) {
  try {
    if (!DEEPSEEK_API_KEY) {
      return res.status(500).json({
        code: 5000,
        data: null,
        message: '服务器未配置 DEEPSEEK_API_KEY',
      });
    }

    const {
      messages = [],
      context = {},
      sessionId = 'default',
      temperature = 0.7,
      maxTokens = 1500,
    } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        code: 4220,
        data: null,
        message: 'messages 不能为空',
      });
    }

    // ── 1. 加载/初始化 session ──
    if (!sessions.has(sessionId)) {
      sessions.set(sessionId, []);
    }
    const history = sessions.get(sessionId);

    // ── 2. 构造完整 messages ──
    const fullMessages = [
      { role: 'system', content: buildSystemPromptWithContext(context) },
      ...history,
      ...messages,
    ];

    // ── 3. 调用 DeepSeek API（流式 + 非流式都支持）──
    const isStream = req.body.stream === true;

    if (isStream) {
      // ── SSE 流式输出 ──
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');

      const apiResp = await axios.post(
        `${DEEPSEEK_BASE_URL}/chat/completions`,
        {
          model: DEEPSEEK_MODEL,
          messages: fullMessages,
          temperature,
          max_tokens: maxTokens,
          stream: true,
        },
        {
          headers: {
            'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
            'Content-Type': 'application/json',
          },
          responseType: 'stream',
          timeout: 60000,
        }
      );

      let fullContent = '';
      apiResp.data.on('data', (chunk) => {
        const lines = chunk.toString('utf-8').split('\n').filter(l => l.trim().startsWith('data:'));
        for (const line of lines) {
          const data = line.replace(/^data:\s*/, '');
          if (data === '[DONE]') {
            res.write(`data: [DONE]\n\n`);
            res.end();
            history.push(...messages, { role: 'assistant', content: fullContent });
            if (history.length > 20) history.splice(0, history.length - 20);
            return;
          }
          try {
            const j = JSON.parse(data);
            const delta = j.choices?.[0]?.delta?.content;
            if (delta) {
              fullContent += delta;
              res.write(`data: ${JSON.stringify({ delta })}\n\n`);
            }
          } catch (e) { /* 忽略解析错误 */ }
        }
      });

      apiResp.data.on('end', () => {
        if (!res.writableEnded) res.end();
      });

      apiResp.data.on('error', (err) => {
        console.error('[AI] SSE stream error:', err.message);
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
          res.end();
        }
      });

    } else {
      // ── 非流式：一次性返回 ──
      const apiResp = await axios.post(
        `${DEEPSEEK_BASE_URL}/chat/completions`,
        {
          model: DEEPSEEK_MODEL,
          messages: fullMessages,
          temperature,
          max_tokens: maxTokens,
          stream: false,
        },
        {
          headers: {
            'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
            'Content-Type': 'application/json',
          },
          timeout: 60000,
        }
      );

      const reply = apiResp.data.choices?.[0]?.message?.content || '';
      const usage = apiResp.data.usage || {};

      history.push(...messages, { role: 'assistant', content: reply });
      if (history.length > 20) history.splice(0, history.length - 20);

      res.json({
        code: 0,
        data: {
          reply,
          usage: {
            promptTokens: usage.prompt_tokens,
            completionTokens: usage.completion_tokens,
            totalTokens: usage.total_tokens,
          },
          sessionId,
          model: DEEPSEEK_MODEL,
        },
        message: 'ok',
      });
    }
  } catch (e) {
    console.error('[/api/ai/chat]', e.response?.data || e.message);
    const status = e.response?.status || 500;
    // 上游原文只写日志：它会带出供应商内部信息与密钥尾号
    const tip = {
      401: 'AI 服务未就绪（密钥未配置或已失效），请联系站长',
      402: 'AI 服务额度不足，请稍后再试',
      429: 'AI 服务正在限流，请稍后再试',
      500: 'AI 服务暂时不可用，请稍后再试',
    }[status] || 'AI 服务暂时不可用，请稍后再试';
    res.status(status >= 400 && status <= 599 ? status : 500).json({
      code: 5000,
      data: null,
      message: tip,
    });
  }
}

/**
 * 构造带上下文的系统 prompt（v2.2：支持结构化人类可读摘要）
 */
function buildSystemPromptWithContext(context) {
  let prompt = SYSTEM_PROMPT;

  const ctxParts = [];
  if (context.bazi) ctxParts.push(`【四柱历数数据】\n\`\`\`json\n${JSON.stringify(context.bazi, null, 2).slice(0, 2500)}\n\`\`\``);
  if (context.vedic) ctxParts.push(`【恒星黄道位置数据】\n\`\`\`json\n${JSON.stringify(context.vedic, null, 2).slice(0, 2500)}\n\`\`\``);
  if (context.tarot) ctxParts.push(`【塔罗牌面数据】\n\`\`\`json\n${JSON.stringify(context.tarot, null, 2).slice(0, 2000)}\n\`\`\``);
  if (context.liuyao) ctxParts.push(`【六爻卦象数据】\n\`\`\`json\n${JSON.stringify(context.liuyao, null, 2).slice(0, 2000)}\n\`\`\``);
  if (context.synastry) ctxParts.push(`【两人生日对照数据】\n\`\`\`json\n${JSON.stringify(context.synastry, null, 2).slice(0, 2000)}\n\`\`\``);

  if (ctxParts.length > 0) {
    prompt += `\n\n━━━━━━━━━━━━━━━━━━━━━━\n${ctxParts.join('\n\n')}\n━━━━━━━━━━━━━━━━━━━━━━\n\n回答时优先引用以上具体数值来讲规则本身；不要基于这些数据作任何预测或决策建议。`;
  }

  return prompt;
}

function clearSession(sessionId) {
  return sessions.delete(sessionId);
}

module.exports = { handleChat, clearSession };
