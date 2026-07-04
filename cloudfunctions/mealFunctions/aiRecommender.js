/**
 * 大模型推荐封装
 *
 * 职责：
 * 1. 调用第三方 LLM API（OpenAI 兼容协议，DeepSeek 等）
 * 2. 超时控制（12 秒）
 * 3. 错误兜底（返回 null，调用方走规则引擎）
 * 4. 响应解析与字段校验
 *
 * 环境变量（云函数控制台配置）：
 * - LLM_API_KEY：必填，未配置视为不可用
 * - LLM_BASE_URL：默认 https://api.deepseek.com/v1
 * - LLM_MODEL：默认 deepseek-chat
 */

const https = require('https');
const { URL } = require('url');

const TIMEOUT_MS = 12000;
const MAX_CANDIDATES = 30;

/**
 * 精简候选菜字段，控制 prompt 体积
 */
function trimCandidates(candidates) {
  return candidates.slice(0, MAX_CANDIDATES).map(c => ({
    id: c._id,
    name: c.name,
    ingredients: (c.ingredients || []).map(i => `${i.name}${i.amount ? i.amount + (i.unit || '') : ''}`),
    mealType: c.mealType,
    tasteTags: c.tasteTags || [],
    healthTags: c.healthTags || [],
    prepMinutes: c.prepMinutes || 0,
    cookMinutes: c.cookMinutes || 0,
    difficulty: c.difficulty || 1,
    servings: c.servings || 2,
    tools: c.tools || [],
    coverage: Math.round((c.coverage || 0) * 100) / 100,
    missing: c.missingIngredients || [],
  }));
}

/**
 * 构造 prompt
 */
function buildPrompt(context, trimmedCandidates) {
  const { servings, mealType, healthGoal, tastes, allergies, fridgeNames, expiringNames, recentNames } = context;

  return `你是「食安小栈」的智能菜谱推荐助手。请根据用户信息，从候选菜谱中选出最适合的 3 道菜（1 主推 + 2 备选）。

【用户信息】
- 用餐人数：${servings} 人
- 餐次：${mealType}（breakfast/lunch/dinner）
- 健康目标：${healthGoal}（light=轻食/balance=均衡/filling=饱腹/muscle=增肌）
- 口味偏好：${(tastes && tastes.length) ? tastes.join('、') : '未指定'}
- 忌口：${(allergies && allergies.length) ? allergies.join('、') : '无'}
- 冰箱现有食材（${fridgeNames.length} 种）：${fridgeNames.join('、') || '无'}
- 临期食材（建议优先用掉）：${(expiringNames && expiringNames.length) ? expiringNames.join('、') : '无'}
- 近 3 天已做过（建议降权）：${(recentNames && recentNames.length) ? recentNames.join('、') : '无'}

【候选菜谱】（共 ${trimmedCandidates.length} 道，已过滤耗时>用户上限和忌口冲突）
${JSON.stringify(trimmedCandidates)}

【输出要求】严格 JSON，不要任何额外文字或 markdown 标记
{
  "primary": {
    "recipeId": "<候选菜 id>",
    "reason": "≤40 字中文推荐理由，结合冰箱食材、人数、口味",
    "highlights": ["亮点1", "亮点2"]
  },
  "alternatives": [
    { "recipeId": "...", "reason": "≤30 字简短理由" },
    { "recipeId": "...", "reason": "≤30 字简短理由" }
  ]
}

【约束】
- recipeId 必须从候选菜 id 中选择，不要自创
- 临期食材在某道菜里用到的，必须优先
- 理由不要套话，要体现具体场景`;
}

/**
 * 用 https 模块发起 POST 请求，带超时
 */
function httpsPost(urlString, headers, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const payload = JSON.stringify(body);

    const req = https.request(
      {
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...headers,
        },
        timeout: timeoutMs,
      },
      (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(data);
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${data.slice(0, 200)}`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Request timeout'));
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

/**
 * 解析 AI 响应，校验字段，过滤非法 recipeId
 *
 * @returns {{primary, alternatives} | null} 解析失败返回 null
 */
function parseAndValidate(content, candidateIds) {
  if (!content || typeof content !== 'string') return null;

  // 提取 JSON（容忍模型偶尔包 ```json ... ``` 或前后有空白）
  const trimmed = content.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;

  let parsed;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch (e) {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;

  const idSet = new Set(candidateIds);
  const isValidId = (id) => id && idSet.has(id);

  const primary = parsed.primary;
  if (!primary || !isValidId(primary.recipeId)) return null;

  const primaryOut = {
    recipeId: primary.recipeId,
    reason: typeof primary.reason === 'string' ? primary.reason.slice(0, 60) : '为您推荐',
    highlights: Array.isArray(primary.highlights)
      ? primary.highlights.filter(h => typeof h === 'string').slice(0, 2)
      : [],
  };

  const rawAlts = Array.isArray(parsed.alternatives) ? parsed.alternatives : [];
  const alternatives = [];
  const seen = new Set([primaryOut.recipeId]);

  for (const alt of rawAlts) {
    if (alternatives.length >= 2) break;
    if (!alt || !isValidId(alt.recipeId) || seen.has(alt.recipeId)) continue;
    alternatives.push({
      recipeId: alt.recipeId,
      reason: typeof alt.reason === 'string' ? alt.reason.slice(0, 40) : '备选推荐',
    });
    seen.add(alt.recipeId);
  }

  if (alternatives.length === 0) return null;

  return { primary: primaryOut, alternatives };
}

/**
 * 顶层入口：调用大模型获取推荐结果
 *
 * @param {Object} context 用户上下文
 * @param {Array} candidates 候选菜（已含 _id, coverage, missingIngredients）
 * @returns {Promise<{primary, alternatives} | null>}
 */
async function recommendWithAI(context, candidates) {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return null;

  const baseUrl = process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
  const model = process.env.LLM_MODEL || 'deepseek-chat';

  if (candidates.length === 0) return null;

  const candidateIds = candidates.map(c => c._id);
  const trimmed = trimCandidates(candidates);
  const prompt = buildPrompt(context, trimmed);

  try {
    const raw = await httpsPost(
      `${baseUrl}/chat/completions`,
      { Authorization: `Bearer ${apiKey}` },
      {
        model,
        messages: [
          { role: 'system', content: '你是严格遵守指令输出 JSON 的助手，不要输出任何额外文字。' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
        response_format: { type: 'json_object' },
      },
      TIMEOUT_MS
    );

    const body = JSON.parse(raw);
    const content = body?.choices?.[0]?.message?.content;
    if (!content) return null;

    return parseAndValidate(content, candidateIds);
  } catch (e) {
    console.warn('[aiRecommender] LLM call failed:', e.message);
    return null;
  }
}

module.exports = {
  recommendWithAI,
};