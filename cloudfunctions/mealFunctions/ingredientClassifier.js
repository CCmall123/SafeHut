/**
 * 大模型食材分类与保质期识别
 *
 * 职责：
 * 1. 当本地词典未命中时，调用 LLM 推断食材的 category/bestDays/shelfDays
 * 2. 超时控制（8 秒，比推荐场景更短）
 * 3. 错误兜底：返回 DEFAULT
 *
 * 环境变量复用 aiRecommender 的同一套：
 * - LLM_API_KEY
 * - LLM_BASE_URL（默认 DeepSeek）
 * - LLM_MODEL（默认 deepseek-chat）
 *
 * 注意：词典已能覆盖 90%+ 常见食材，AI 仅是兜底，命中率低
 */

const https = require('https');
const { URL } = require('url');
const { lookup, DEFAULT, CATEGORIES } = require('./ingredientKnowledge');

const TIMEOUT_MS = 8000;

const VALID_CATEGORIES = Object.keys(CATEGORIES).join('/');

/**
 * 构造 prompt（要求输出严格 JSON）
 */
function buildPrompt(name) {
  return `你是「食安小栈」的食材分类助手。请判断食材"${name}"的分类和保质期。

【分类枚举】（必须选其中一个）
${VALID_CATEGORIES}

【保质期参考】（单位：天，指冷藏下）
- 叶菜/海鲜/鲜肉：最佳 1-2 天，最长 3-5 天
- 根茎蔬菜/水果：最佳 5-14 天，最长 7-30 天
- 蛋类：最佳 14 天，最长 30 天
- 乳制品（液态）：最佳 3-7 天，最长 7-18 天
- 主食/调料：最佳 90-365 天，最长 180-1825 天
- 冷冻品：最佳 60-90 天，最长 180-365 天
- 加工肉类（腊肠/培根）：最佳 30-90 天，最长 60-180 天

【输出要求】严格 JSON，不要任何额外文字或 markdown 标记
{
  "category": "<分类枚举值>",
  "bestDays": <最佳食用天数，整数>,
  "shelfDays": <最长保质天数，整数，必须 ≥ bestDays>
}

【约束】
- bestDays 必须小于 shelfDays
- 不熟悉的食材就返回 other/5/7
- 只输出 JSON，不要解释`;
}

/**
 * POST 请求，带超时（与 aiRecommender 同款）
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
 * 校验并清洗 AI 返回值
 */
function sanitize(result) {
  if (!result || typeof result !== 'object') return null;

  const cat = String(result.category || '').trim();
  if (!CATEGORIES[cat]) return null;

  let best = parseInt(result.bestDays, 10);
  let shelf = parseInt(result.shelfDays, 10);

  if (!Number.isFinite(best) || best <= 0) return null;
  if (!Number.isFinite(shelf) || shelf <= 0) return null;
  if (shelf < best) shelf = best;

  // 安全上限：365 天（防模型给出离谱值）
  if (best > 365) best = 365;
  if (shelf > 1825) shelf = 1825;

  return { category: cat, bestDays: best, shelfDays: shelf };
}

/**
 * 顶层入口：识别食材
 *
 * 流程：本地词典 → AI → 兜底
 * 词典命中时不调 AI，省时省 token
 *
 * @param {string} name 食材名
 * @returns {Promise<{category, bestDays, shelfDays, source: 'dict'|'ai'|'default'}>}
 */
async function classifyIngredient(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    return { ...DEFAULT, source: 'default' };
  }

  // 1. 本地词典
  const fromDict = lookup(trimmed);
  if (fromDict) {
    return { ...fromDict, source: 'dict' };
  }

  // 2. AI 兜底
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) {
    return { ...DEFAULT, source: 'default' };
  }

  const baseUrl = process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
  const model = process.env.LLM_MODEL || 'deepseek-chat';

  try {
    const raw = await httpsPost(
      `${baseUrl}/chat/completions`,
      { Authorization: `Bearer ${apiKey}` },
      {
        model,
        messages: [
          { role: 'system', content: '你是严格遵守指令输出 JSON 的助手，不要输出任何额外文字。' },
          { role: 'user', content: buildPrompt(trimmed) },
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' },
      },
      TIMEOUT_MS
    );

    const body = JSON.parse(raw);
    const content = body?.choices?.[0]?.message?.content;
    if (!content) return { ...DEFAULT, source: 'default' };

    // 提取 JSON
    const jsonMatch = content.trim().match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { ...DEFAULT, source: 'default' };

    const parsed = JSON.parse(jsonMatch[0]);
    const cleaned = sanitize(parsed);
    if (cleaned) {
      return { ...cleaned, source: 'ai' };
    }
    return { ...DEFAULT, source: 'default' };
  } catch (e) {
    console.warn('[ingredientClassifier] LLM call failed:', e.message);
    return { ...DEFAULT, source: 'default' };
  }
}

module.exports = {
  classifyIngredient,
};