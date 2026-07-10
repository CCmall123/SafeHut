/**
 * 用户自建菜谱：调大模型按用户输入的食材 + 偏好生成 3 道菜候选。
 *
 * 职责：
 * 1. 一次生成 3 道菜（candidateCount 默认 3），供用户在预览页选择/换掉某道
 * 2. 强约束：
 *    - 每道菜必须包含用户给的至少 1 种核心食材
 *    - 可自由发挥辅料（不再限制只加 1-2 种调料）
 *    - 步骤 ≤ 8、用量具体、调料标 isCondiment:true
 *    - servings/mealType 用入参
 *    - 3 道之间名字/菜系不雷同，命中 excludeNames 的菜直接丢弃并自动重试（最多 2 次）
 * 3. 服务端兜底校验：生成完后核对"用户食材覆盖度"，对缺失的核心食材做补料修补
 * 4. 超时 15 秒；失败/不达标返回 null
 *
 * 环境变量（同 aiRecommender / weatherLLM）：
 *  - LLM_API_KEY
 *  - LLM_BASE_URL（默认 https://api.deepseek.com/v1）
 *  - LLM_MODEL（默认 deepseek-chat）
 */

const https = require('https');
const { URL } = require('url');

const TIMEOUT_MS = 15000;
const DEFAULT_CANDIDATE_COUNT = 3;

const VALID_STYLE = new Set(['homeStyle', 'light', 'rich', 'spicy', 'sweet', 'fresh']);
const VALID_MEAL = new Set(['breakfast', 'lunch', 'dinner', 'all']);
const VALID_WASH = new Set(['low', 'medium', 'high']);
const VALID_HEALTH = new Set(['highProtein', 'lowOil', 'highFiber', 'light']);
const VALID_CALORIE = new Set(['light', 'medium', 'high']);
const VALID_TOOLS = new Set(['wok', 'soupPot', 'steamer', 'microwave', 'riceCooker', 'oven', 'airFryer', 'pan']);

const COMMON_PANTRY = new Set([
  '盐', '糖', '酱油', '生抽', '老抽', '醋', '料酒', '食用油', '油', '葱', '姜', '蒜', '花椒', '八角',
]);

/**
 * 调 LLM 生成多道菜候选（默认 3 道）。失败返回 null。
 *
 * @param {Object} args
 * @param {Array<{name:string, amount?:number, unit?:string}>} args.ingredients 用户核心食材
 * @param {number} args.servings
 * @param {string} args.mealType
 * @param {string[]} [args.tastes]
 * @param {string} [args.healthGoal]
 * @param {string[]} [args.allergies]
 * @param {string[]} [args.excludeNames] 历史上已生成过的菜名，要求不能雷同
 * @param {number} [args.candidateCount] 想生成几道，默认 3
 * @returns {Promise<null | {candidates: Object[], userIngredients: Array}>}
 */
async function generateRecipeDraft({
  ingredients,
  servings,
  mealType,
  tastes,
  healthGoal,
  allergies,
  excludeNames = [],
  candidateCount = DEFAULT_CANDIDATE_COUNT,
} = {}) {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return null;
  if (!Array.isArray(ingredients) || ingredients.length === 0) return null;

  const baseUrl = process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
  const model = process.env.LLM_MODEL || 'deepseek-chat';

  const target = Math.max(1, Math.min(5, parseInt(candidateCount, 10) || DEFAULT_CANDIDATE_COUNT));
  const userNames = ingredients.map(i => (i && i.name ? String(i.name).trim() : '')).filter(Boolean);

  // 若返回的菜命中 excludeNames，尝试重试一次（最多 2 次）
  const MAX_RETRIES = 2;
  let drafts = null;
  let attempt = 0;

  while (attempt < MAX_RETRIES) {
    drafts = await callLLM({
      apiKey,
      baseUrl,
      model,
      ingredients,
      servings,
      mealType,
      tastes,
      healthGoal,
      allergies,
      excludeNames,
      candidateCount: target,
    });

    // 检查是否所有返回的菜都命中了 excludeNames（需要重试）
    const excluded = new Set(excludeNames);
    if (drafts && drafts.length > 0) {
      const allExcluded = drafts.every(d => d && d.name && excluded.has(d.name));
      if (!allExcluded) break; // 至少有一道不在黑名单，保留结果
    } else {
      break; // 空结果或失败，不再重试
    }

    attempt++;
  }

  if (!drafts || drafts.length === 0) return null;

  // 去重：剔除与 excludeNames 重复的名字
  const excluded = new Set(excludeNames);
  const seen = new Set();
  const unique = [];
  for (const d of drafts) {
    if (!d || !d.name) continue;
    if (excluded.has(d.name)) continue;
    if (seen.has(d.name)) continue;
    seen.add(d.name);
    unique.push(d);
    if (unique.length >= target) break;
  }

  if (unique.length === 0) return null;

  // 服务端兜底：每道菜都必须命中至少 1 个用户食材；缺则把缺失的核心食材补为辅料
  const finalList = unique.map(d => ensureUserIngredientsCovered(d, userNames));

  // 向后兼容：同时把首个 candidate 的字段平铺到顶层，
  // 便于老代码 / 单测用 out.name / out.ingredients / out.steps 直接访问。
  return Object.assign({ candidates: finalList, userIngredients: ingredients }, finalList[0]);
}

async function callLLM({
  apiKey,
  baseUrl,
  model,
  ingredients,
  servings,
  mealType,
  tastes,
  healthGoal,
  allergies,
  excludeNames,
  candidateCount,
}) {
  const prompt = buildPrompt({
    ingredients,
    servings: Number(servings) || 1,
    mealType: mealType || 'dinner',
    tastes: Array.isArray(tastes) ? tastes : [],
    healthGoal: healthGoal || 'balance',
    allergies: Array.isArray(allergies) ? allergies : [],
    excludeNames: Array.isArray(excludeNames) ? excludeNames : [],
    candidateCount,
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
        // 较高温度，让多次生成结果差异更大，避免与上次完全一致
        temperature: 0.9,
        response_format: { type: 'json_object' },
      },
      TIMEOUT_MS
    );
    const body = JSON.parse(raw);
    const content = body?.choices?.[0]?.message?.content;
    if (!content) return null;
    return parseCandidates(content, { servings, mealType });
  } catch (e) {
    console.warn('[recipeGenerator] LLM call failed:', e.message);
    return null;
  }
}

function buildPrompt({ ingredients, servings, mealType, tastes, healthGoal, allergies, excludeNames, candidateCount }) {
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
  const excludeHint = (excludeNames && excludeNames.length)
    ? `- 上次/历史已生成过的菜名（请避开，不要重复）：${excludeNames.join('、')}`
    : '';

  return `你是「食安小栈」的菜谱设计助手。请根据用户提供的食材与偏好，**生成 ${candidateCount} 道**完整菜谱候选，让用户从中挑选。
**重要：每道菜必须是不同的菜，名字与做法都不能雷同**。

【输入】
- 用户食材（${ingredients.length} 种，**这些是必须用到的核心食材**）：${ingredientList}
- 份数：${servings} 人份（**所有菜都必须严格按此输出 servings**）
- 餐次：${mealType}（breakfast/lunch/dinner/all）
${tasteHint}
- 健康目标：${healthGoal}（${goalMap[healthGoal] || '均衡'}）
${allergyHint}
${excludeHint}

【输出要求：严格 JSON，无任何额外文字/Markdown】
{
  "candidates": [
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
  ]
}

【硬性约束（务必满足）】
1. 一次返回恰好 ${candidateCount} 道菜，每道都是独立的菜；名字、做法、用料都不重复
2. **每道菜都必须用到用户给的至少 1 种核心食材**（核心食材名必须出现在该菜 ingredients 里）
3. 用户食材种类多时，一道菜可以用上多种；不必每道菜用尽所有用户食材
4. 除了核心食材，可以自由搭配常见辅料（油盐酱醋、葱姜蒜、常见配菜如土豆/青椒/胡萝卜/木耳/香菇 等），发挥空间由你决定
5. **步骤 3-8 步**（放宽上限）；每步 1 句话、可独立执行
6. **【重要】每步必须包含关键指导信息**，让新手照着做也能成功：
   - 说明火候（如"中火""小火焖"）和时长（如"翻炒 2 分钟"）
   - 说明判断标准（如"蛋液凝固即盛出""汤汁收至浓稠"）
   - 示例格式：「锅烧热倒油，中火滑散鸡蛋至金黄定型，约 1 分钟盛出」或「小火焖煮 5 分钟，至土豆软烂即可」
7. 食材用量必须具体数字（禁止"适量""少许"）
8. 调料必须 isCondiment: true（如 油/盐/生抽/老抽/醋/糖/料酒/花椒/姜/蒜/葱 等）
9. 字段枚举取值（不符合将被丢弃）：
   - style ∈ {homeStyle, light, rich, spicy, sweet, fresh}
   - tools ∈ {wok, soupPot, steamer, microwave, riceCooker, oven, airFryer, pan}
   - washCost ∈ {low, medium, high}
   - healthTags ∈ {highProtein, lowOil, highFiber, light}，可空数组
   - calorieLevel ∈ {light, medium, high}
   - difficulty ∈ {1=简单, 2=中等, 3=较难}
10. servings 严格用入参值 ${servings}；mealType 严格用 "${mealType}"
11. 菜名里不要出现emoji或括号补充
12. 只输出 JSON，不要解释`;
}

function parseCandidates(raw, ctx) {
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    console.warn('[recipeGenerator] json parse fail:', e.message);
    return null;
  }
  if (!obj || typeof obj !== 'object') return null;

  // 兼容两种 LLM 输出形态：
  //   A. { candidates: [{...}, {...}] } —— 新格式（一次出多道）
  //   B. { name, ingredients, steps, ... } —— 旧格式（单道）
  let arr = Array.isArray(obj.candidates) ? obj.candidates : null;
  if (!arr || arr.length === 0) {
    if (obj.name && Array.isArray(obj.ingredients)) {
      arr = [obj];
    } else {
      return null;
    }
  }

  const out = [];
  const seenNames = new Set();
  for (const it of arr) {
    const v = parseAndValidate(it, ctx);
    if (!v) continue;
    if (seenNames.has(v.name)) continue;
    seenNames.add(v.name);
    out.push(v);
    if (out.length >= 5) break;
  }
  return out.length > 0 ? out : null;
}

function parseAndValidate(raw, ctx) {
  // 向后兼容：既支持 JSON 字符串，也支持直接传入的对象
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch (e) { return null; }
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
    tip: cleanText(typeof obj.tip === 'string' ? obj.tip : '').slice(0, 80),
  };
  if (!out.name) return null;
  if (!Array.isArray(out.ingredients) || out.ingredients.length === 0) return null;
  if (!Array.isArray(out.steps) || out.steps.length === 0) return null;
  return out;
}

/**
 * 服务端兜底：保证用户给的核心食材至少有 1 种出现在该菜里。
 * - 若没有任何核心食材命中，将第一个核心食材以"辅料"形式补回去（避免用户白填）
 * - 不动用户已经命中的菜
 */
function ensureUserIngredientsCovered(draft, userNames) {
  if (!draft || !Array.isArray(draft.ingredients) || userNames.length === 0) return draft;
  const lowerNames = draft.ingredients.map(i => (i.name || '').toLowerCase());
  const hit = userNames.some(u => lowerNames.some(n => n.includes(u.toLowerCase()) || u.toLowerCase().includes(n)));
  if (hit) return draft;

  const first = userNames[0];
  if (first && !lowerNames.some(n => n.includes(first.toLowerCase()))) {
    draft.ingredients.push({
      name: first,
      amount: 1,
      unit: '份',
      isCondiment: false,
    });
  }
  return draft;
}

function sanitizeName(s) {
  if (typeof s !== 'string') return '';
  let noEmoji = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{E000}-\u{F8FF}]/gu, '').trim();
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
    const name = cleanText(typeof it.name === 'string' ? it.name.trim() : '');
    if (!name) continue;
    const amount = toAmount(it.amount);
    const unit = cleanText(typeof it.unit === 'string' ? it.unit.trim() : '').slice(0, 6);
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
    out.push({ order, text: cleanText(text).slice(0, 120) });
    if (out.length >= 8) break;
  }
  return out.map((s, idx) => ({ order: idx + 1, text: s.text }));
}

/**
 * 清理 LLM 返回文本中的乱码符号：
 *  - Unicode 私有区符号 U+E000 - U+F8FF（常见于 DeepSeek 长文本拼接边界）
 *  - 不可见控制字符
 * 统一替换成中文标点或空格。
 */
function cleanText(text) {
  if (!text) return '';
  let s = String(text);
  s = s.replace(/[\uE000-\uF8FF]/g, '');
  s = s.replace(/[\u0000-\u001F\u007F-\u009F]/g, '');
  return s.trim();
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
    parseCandidates,
    parseAndValidate,
    sanitizeName,
    clampInt,
    pickEnum,
    normalizeIngredients,
    normalizeSteps,
    normalizeTools,
    normalizeHealthTags,
    ensureUserIngredientsCovered,
  },
};