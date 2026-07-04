/**
 * 用户自建菜谱：调大模型按用户输入的食材 + 偏好生成菜谱草稿。
 *
 * 职责：
 * 1. 按现有 recipes 集合 schema 生成结构化 JSON（ingredients / steps / 全字段对齐）
 * 2. 强约束：步骤 ≤ 6、用量具体、调料标记 isCondiment:true、servings/mealType 用入参
 * 3. 超时控制（15 秒，生成内容较多）
 * 4. 解析失败/校验失败返回 null，调用方降级提示
 *
 * 环境变量与 aiRecommender / weatherLLM 同套：
 *  - LLM_API_KEY
 *  - LLM_BASE_URL（默认 https://api.deepseek.com/v1）
 *  - LLM_MODEL（默认 deepseek-chat）
 */

const https = require('https');
const { URL } = require('url');

const TIMEOUT_MS = 15000;

const VALID_STYLE = new Set(['homeStyle', 'light', 'rich', 'spicy', 'sweet', 'fresh']);
const VALID_MEAL = new Set(['breakfast', 'lunch', 'dinner', 'all']);
const VALID_WASH = new Set(['low', 'medium', 'high']);
const VALID_HEALTH = new Set(['highProtein', 'lowOil', 'highFiber', 'light']);
const VALID_CALORIE = new Set(['light', 'medium', 'high']);
const VALID_TOOLS = new Set(['wok', 'soupPot', 'steamer', 'microwave', 'riceCooker', 'oven', 'airFryer', 'pan']);

/**
 * 调 LLM 生成菜谱草稿。失败返回 null。
 *
 * @param {Object} args
 * @param {Array<{name:string, amount?:number, unit?:string}>} args.ingredients
 * @param {number} args.servings
 * @param {string} args.mealType
 * @param {string[]} [args.tastes]
 * @param {string} [args.healthGoal]
 * @param {string[]} [args.allergies]
 * @returns {Promise<null | Object>}
 */
async function generateRecipeDraft({ ingredients, servings, mealType, tastes, healthGoal, allergies } = {}) {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return null;
  if (!Array.isArray(ingredients) || ingredients.length === 0) return null;

  const baseUrl = process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
  const model = process.env.LLM_MODEL || 'deepseek-chat';

  const prompt = buildPrompt({
    ingredients,
    servings: Number(servings) || 1,
    mealType: mealType || 'dinner',
    tastes: Array.isArray(tastes) ? tastes : [],
    healthGoal: healthGoal || 'balance',
    allergies: Array.isArray(allergies) ? allergies : [],
  });

  try {
    const raw = await httpsPost(
      `${baseUrl}/chat/completions`,
      { Authorization: `Bearer ${apiKey}` },
      {
        model,
        messages: [
          { role: 'system', content: '你是严格遵守指令输出 JSON 的助手，不要输出任何额外文字、Markdown 或解释。' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.5,
        response_format: { type: 'json_object' },
      },
      TIMEOUT_MS
    );
    const body = JSON.parse(raw);
    const content = body?.choices?.[0]?.message?.content;
    if (!content) return null;

    return parseAndValidate(content, { servings, mealType });
  } catch (e) {
    console.warn('[recipeGenerator] LLM call failed:', e.message);
    return null;
  }
}

function buildPrompt({ ingredients, servings, mealType, tastes, healthGoal, allergies }) {
  const ingredientList = ingredients.map(i => {
    if (typeof i === 'string') return i;
    if (i && i.name) {
      const a = i.amount ? `${i.amount}` : '';
      const u = i.unit || '';
      return a ? `${i.name} ${a}${u}` : i.name;
    }
    return String(i);
  }).join('、');

  const tasteHint = (tastes && tastes.length)
    ? `- 口味偏好：${tastes.join('、')}（light=清淡, spicy=辣, heavy=重口, sweet=甜, sour=酸）`
    : '- 口味偏好：未指定';
  const allergyHint = (allergies && allergies.length)
    ? `- 忌口（必须避免）：${allergies.join('、')}`
    : '- 忌口：无';
  const goalMap = { light: '轻食（少油低卡）', balance: '均衡（正常）', filling: '饱腹（能量足）', muscle: '增肌（高蛋白）' };

  return `你是「食安小栈」的菜谱设计助手。请根据用户提供的食材与偏好，**只生成一道菜**的完整菜谱（不要给多个备选）。

【输入】
- 用户食材（${ingredients.length} 种）：${ingredientList}
- 份数：${servings} 人份（**必须严格按此输出 servings**）
- 餐次：${mealType}（breakfast/lunch/dinner 之一；用户也可选 all）
${tasteHint}
- 健康目标：${healthGoal}（${goalMap[healthGoal] || '均衡'}）
${allergyHint}

【输出要求：严格 JSON，无任何额外文字/Markdown】
{
  "name": "菜名（4-12 字，口语化）",
  "servings": ${servings},
  "mealType": "${mealType}",
  "style": "homeStyle/light/rich/spicy/sweet/fresh 之一（最贴合口味）",
  "ingredients": [
    { "name": "番茄", "amount": 2, "unit": "个", "isCondiment": false },
    { "name": "盐",   "amount": 1, "unit": "小勺", "isCondiment": true }
  ],
  "steps": [
    { "order": 1, "text": "番茄洗净切块" }
  ],
  "prepMinutes": 5,
  "cookMinutes": 10,
  "tools": ["wok"],
  "washCost": "low",
  "healthTags": ["highProtein"],
  "calorieLevel": "medium",
  "difficulty": 1,
  "tip": "1-2 句做法小贴士，可空字符串"
}

【硬性约束（务必满足）】
1. 步骤 ≤ 6 步；每步 1 句话、可独立执行
2. 食材用量必须具体数字（禁止"适量""少许"）
3. 调料必须 isCondiment: true（如 油/盐/生抽/老抽/醋/糖/料酒/花椒/姜/蒜/葱 等）
4. 必须包含用户给的所有食材（可额外加 1-2 种常见调料）
5. 字段枚举取值（不符合将被丢弃）：
   - style ∈ {homeStyle, light, rich, spicy, sweet, fresh}
   - tools ∈ {wok, soupPot, steamer, microwave, riceCooker, oven, airFryer, pan, []}
   - washCost ∈ {low, medium, high}
   - healthTags ∈ {highProtein, lowOil, highFiber, light}，可空数组
   - calorieLevel ∈ {light, medium, high}
   - difficulty ∈ {1=简单, 2=中等, 3=较难}
6. servings 严格用入参值 ${servings}；mealType 严格用 "${mealType}"
7. 菜名里不要出现emoji或括号补充
8. 只输出 JSON，不要解释`;
}

function parseAndValidate(raw, ctx) {
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    console.warn('[recipeGenerator] json parse fail:', e.message);
    return null;
  }
  if (!obj || typeof obj !== 'object') return null;

  const out = {
    name: sanitizeName(obj.name),
    servings: clampInt(obj.servings, ctx.servings || 1, 1, 8),
    mealType: pickEnum(obj.mealType, VALID_MEAL, ctx.mealType || 'dinner'),
    style: pickEnum(obj.style, VALID_STYLE, 'homeStyle'),
    ingredients: normalizeIngredients(obj.ingredients),
    steps: normalizeSteps(obj.steps),
    prepMinutes: clampInt(obj.prepMinutes, 5, 1, 60),
    cookMinutes: clampInt(obj.cookMinutes, 10, 1, 180),
    tools: normalizeTools(obj.tools),
    washCost: pickEnum(obj.washCost, VALID_WASH, 'low'),
    healthTags: normalizeHealthTags(obj.healthTags),
    calorieLevel: pickEnum(obj.calorieLevel, VALID_CALORIE, 'medium'),
    difficulty: clampInt(obj.difficulty, 1, 1, 3),
    tip: typeof obj.tip === 'string' ? obj.tip.trim().slice(0, 80) : '',
  };

  if (!out.name) return null;
  if (!Array.isArray(out.ingredients) || out.ingredients.length === 0) return null;
  if (!Array.isArray(out.steps) || out.steps.length === 0) return null;
  return out;
}

function sanitizeName(s) {
  if (typeof s !== 'string') return '';
  // 去 emoji + 限制长度
  const noEmoji = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim();
  if (!noEmoji) return '';
  return noEmoji.slice(0, 14);
}

function clampInt(v, fallback, min, max) {
  let n;
  if (typeof v === 'number') n = Math.round(v);
  else if (typeof v === 'string') n = parseInt(v, 10);
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function pickEnum(v, set, fallback) {
  if (typeof v === 'string' && set.has(v)) return v;
  return fallback;
}

function normalizeIngredients(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const it of arr) {
    if (!it || typeof it !== 'object') continue;
    const name = typeof it.name === 'string' ? it.name.trim() : '';
    if (!name) continue;
    const amount = toAmount(it.amount);
    const unit = typeof it.unit === 'string' ? it.unit.trim().slice(0, 6) : '';
    const isCondiment = it.isCondiment === true;
    out.push({ name, amount, unit, isCondiment });
    if (out.length >= 16) break;
  }
  return out;
}

function toAmount(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function normalizeSteps(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const it = arr[i];
    if (!it || typeof it !== 'object') continue;
    const text = typeof it.text === 'string' ? it.text.trim() : '';
    if (!text) continue;
    const order = clampInt(it.order, i + 1, 1, 99);
    out.push({ order, text: text.slice(0, 120) });
    if (out.length >= 6) break;
  }
  return out.map((s, idx) => ({ order: idx + 1, text: s.text }));
}

function normalizeTools(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const t of arr) {
    if (typeof t === 'string' && VALID_TOOLS.has(t) && !out.includes(t)) {
      out.push(t);
      if (out.length >= 4) break;
    }
  }
  return out;
}

function normalizeHealthTags(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const t of arr) {
    if (typeof t === 'string' && VALID_HEALTH.has(t) && !out.includes(t)) {
      out.push(t);
      if (out.length >= 3) break;
    }
  }
  return out;
}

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

module.exports = {
  generateRecipeDraft,
  // 测试导出：纯函数
  __test__: {
    buildPrompt,
    parseAndValidate,
    sanitizeName,
    clampInt,
    pickEnum,
    normalizeIngredients,
    normalizeSteps,
    normalizeTools,
    normalizeHealthTags,
  },
};