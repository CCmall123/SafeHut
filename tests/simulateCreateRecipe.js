#!/usr/bin/env node
'use strict';

// =============================================================================
// SafeHut createRecipe 试用模拟器
// 模拟 createRecipe 页面 input -> LLM -> preview -> commit 完整流程
// 跑前：不需要 LLM_API_KEY，会 mock 一份 deterministic 草稿
// 跑后：控制台输出可视化菜谱卡 + JSON
//
// 用法：
//   node tests/simulateCreateRecipe.js                  # 默认场景：番茄+鸡蛋
//   node tests/simulateCreateRecipe.js --scenario=spicy # 切换场景
//   node tests/simulateCreateRecipe.js --raw=<json>     # 用自己的食材列表
//
// 不依赖 LLM_API_KEY；本地 mock 了 deterministic LLM 响应
// =============================================================================

require('./_setup');

const https = require('https');

const SCENARIOS = {
  tomatoEgg: {
    name: '番茄炒蛋',
    title: '🇨🇳 经典番茄炒蛋 (dinner, 2 人份)',
    ingredients: ['番茄', '鸡蛋'],
    servings: 2,
    mealType: 'dinner',
    tastes: ['homeStyle'],
    healthGoal: 'balance',
    allergies: [],
    mockLlm: () => ({
      name: '番茄炒蛋',
      servings: 2,
      mealType: 'dinner',
      style: 'homeStyle',
      ingredients: [
        { name: '番茄', amount: 2, unit: '个', isCondiment: false },
        { name: '鸡蛋', amount: 3, unit: '个', isCondiment: false },
        { name: '葱花', amount: 1, unit: '小把', isCondiment: false },
        { name: '盐', amount: 1, unit: '小勺', isCondiment: true },
        { name: '糖', amount: 0.5, unit: '小勺', isCondiment: true },
        { name: '食用油', amount: 2, unit: '汤匙', isCondiment: true },
        { name: '生抽', amount: 1, unit: '汤匙', isCondiment: true },
      ],
      steps: [
        { order: 1, text: '番茄顶部划十字，沸水烫 30 秒后撕皮切块' },
        { order: 2, text: '鸡蛋打散加少许盐，搅拌均匀' },
        { order:  3, text: '热锅冷油，倒蛋液炒至凝固后盛出' },
        { order: 4, text: '锅中补油，下番茄块翻炒出汁' },
        { order: 5, text: '加糖、生抽调味，倒回鸡蛋翻炒均匀' },
        { order: 6, text: '撒葱花起锅' },
      ],
      prepMinutes: 8,
      cookMinutes: 12,
      tools: ['wok'],
      washCost: 'low',
      healthTags: ['highProtein'],
      calorieLevel: 'medium',
      difficulty: 1,
      tip: '番茄熟透一点才会出汁，糖中和酸味',
    }),
  },
  spicy: {
    name: '辣子鸡',
    title: '🌶️ 麻辣辣子鸡 (dinner, 2 人份)',
    ingredients: ['鸡腿', '干辣椒', '花椒'],
    servings: 2,
    mealType: 'dinner',
    tastes: ['spicy', 'heavy'],
    healthGoal: 'filling',
    allergies: [],
    mockLlm: () => ({
      name: '辣子鸡丁',
      servings: 2,
      mealType: 'dinner',
      style: 'spicy',
      ingredients: [
        { name: '鸡腿肉', amount: 300, unit: 'g', isCondiment: false },
        { name: '干辣椒', amount: 20, unit: 'g', isCondiment: false },
        { name: '花椒', amount: 1, unit: '汤匙', isCondiment: false },
        { name: '葱', amount: 2, unit: '根', isCondiment: false },
        { name: '姜', amount: 3, unit: '片', isCondiment: false },
        { name: '蒜', amount: 3, unit: '瓣', isCondiment: false },
        { name: '盐', amount: 1, unit: '小勺', isCondiment: true },
        { name: '生抽', amount: 1, unit: '汤匙', isCondiment: true },
        { name: '料酒', amount: 1, unit: '汤匙', isCondiment: true },
        { name: '食用油', amount: 3, unit: '汤匙', isCondiment: true },
      ],
      steps: [
        { order: 1, text: '鸡腿肉切 1.5cm 丁，加盐、料酒、生抽腌 15 分钟' },
        { order: 2, text: '葱切段，姜蒜切片，干辣椒剪段备用' },
        { order: 3, text: '热油至 170°C，下鸡丁炸至金黄捞出' },
        { order: 4, text: '油温升至 180°C，复炸 30 秒逼出油脂' },
        { order: 5, text: '留底油爆香姜蒜、花椒、干辣椒' },
        { order: 6, text: '倒回鸡丁翻炒均匀，撒葱段起锅' },
      ],
      prepMinutes: 20,
      cookMinutes: 15,
      tools: ['wok'],
      washCost: 'medium',
      healthTags: ['highProtein'],
      calorieLevel: 'high',
      difficulty: 3,
      tip: '复炸是酥脆关键；怕辣可减半干辣椒',
    }),
  },
  light: {
    name: '凉拌黄瓜',
    title: '🥒 蒜蓉凉拌黄瓜 (lunch, 1 人份)',
    ingredients: ['黄瓜', '蒜', '醋'],
    servings: 1,
    mealType: 'lunch',
    tastes: ['sour', 'light'],
    healthGoal: 'light',
    allergies: [],
    mockLlm: () => ({
      name: '蒜蓉拍黄瓜',
      servings: 1,
      mealType: 'lunch',
      style: 'fresh',
      ingredients: [
        { name: '黄瓜', amount: 2, unit: '根', isCondiment: false },
        { name: '蒜', amount: 4, unit: '瓣', isCondiment: false },
        { name: '香醋', amount: 2, unit: '汤匙', isCondiment: true },
        { name: '生抽', amount: 1, unit: '汤匙', isCondiment: true },
        { name: '糖', amount: 0.5, unit: '小勺', isCondiment: true },
        { name: '香油', amount: 0.5, unit: '汤匙', isCondiment: true },
        { name: '盐', amount: 0.5, unit: '小勺', isCondiment: true },
      ],
      steps: [
        { order: 1, text: '黄瓜洗净，用刀背拍裂后切段' },
        { order: 2, text: '蒜剁成茸，加醋、生抽、糖、香油调成汁' },
        { order: 3, text: '黄瓜撒盐稍腌，挤去多余水分' },
        { order: 4, text: '淋入蒜汁拌匀，装盘即可' },
      ],
      prepMinutes: 8,
      cookMinutes: 0,
      tools: [],
      washCost: 'low',
      healthTags: ['lowOil', 'highFiber'],
      calorieLevel: 'light',
      difficulty: 1,
      tip: '现拌现吃口感最脆',
    }),
  },
};

// ============ CLI 参数解析 ============
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { scenario: 'tomatoEgg', raw: null };
  for (const a of args) {
    if (a.startsWith('--scenario=')) opts.scenario = a.slice(11);
    else if (a.startsWith('--raw=')) opts.raw = a.slice(6);
    else if (a === '--help' || a === '-h') {
      printUsage();
      process.exit(0);
    }
  }
  return opts;
}

function printUsage() {
  console.log(`用法:
  node tests/simulateCreateRecipe.js                     # 默认：番茄炒蛋
  node tests/simulateCreateRecipe.js --scenario=spicy    # 辣子鸡
  node tests/simulateCreateRecipe.js --scenario=light    # 凉拌黄瓜
  node tests/simulateCreateRecipe.js --raw='["番茄","鸡蛋"]'   # 自定义

场景: ${Object.keys(SCENARIOS).join(', ')}`);
}

// ============ 漂亮打印 ============
function fmt(draft, scenario, input) {
  const c = {
    reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
    red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
    blue: '\x1b[34m', magenta: '\x1b[35m', cyan: '\x1b[36m',
    gray: '\x1b[90m',
  };
  const line = (ch = '─', n = 64) => ch.repeat(n);
  const title = (s) => `${c.bold}${c.cyan}${s}${c.reset}`;
  const field = (k, v, color = c.yellow) => `  ${c.dim}${k}${c.reset}  ${color}${v}${c.reset}`;

  console.log('\n' + title(line()));
  console.log(title(`🍳 ${scenario.title}`));
  console.log(title(line()) + '\n');

  console.log(title('📥 用户输入'));
  console.log(field('食材', input.ingredients.join('、'), c.green));
  console.log(field('份数', input.servings + ' 人份'));
  console.log(field('餐次', input.mealType));
  console.log(field('口味', (input.tastes || []).join('、') || '未指定'));
  console.log(field('健康目标', input.healthGoal));
  console.log(field('忌口', (input.allergies || []).join('、') || '无'));

  console.log('\n' + title('🤖 LLM 生成的草稿 (preview 阶段)'));
  console.log(field('菜名', draft.name, c.green + c.bold));
  console.log(field('份数', draft.servings));
  console.log(field('餐次', draft.mealType));
  console.log(field('风格', draft.style));
  console.log(field('预计', `准备 ${draft.prepMinutes} 分 + 烹饪 ${draft.cookMinutes} 分`));
  console.log(field('热量', draft.calorieLevel));
  console.log(field('难度', '★'.repeat(draft.difficulty) + '☆'.repeat(3 - draft.difficulty)));
  console.log(field('洗碗', draft.washCost));
  console.log(field('厨具', (draft.tools || []).join('、') || '无'));

  console.log('\n' + title('🥘 食材 (' + draft.ingredients.length + ' 项)'));
  for (const it of draft.ingredients) {
    const marker = it.isCondiment ? `${c.dim}调料${c.reset}` : `${c.cyan}主料${c.reset}`;
    const amount = `${it.amount}${it.unit ? ' ' + it.unit : ''}`;
    console.log(`    ${marker}  ${it.name.padEnd(8, '　')}  ${c.bold}${amount}${c.reset}`);
  }

  console.log('\n' + title('📝 步骤 (' + draft.steps.length + ' 步)'));
  for (const s of draft.steps) {
    console.log(`    ${c.bold}${c.magenta}${s.order}.${c.reset}  ${s.text}`);
  }

  if (draft.tip) {
    console.log('\n' + title('💡 小贴士'));
    console.log(`    ${draft.tip}`);
  }

  console.log('\n' + title('✅ Health Tags'));
  console.log('    ' + (draft.healthTags || []).map(t => `${c.green}#${t}${c.reset}`).join('  '));

  console.log('\n' + title('📦 提交后写入 recipes 集合') + '\n');
  const doc = {
    _openid: '<OPENID>',
    name: draft.name,
    servings: draft.servings,
    mealType: draft.mealType,
    style: draft.style,
    ingredients: draft.ingredients.map(it => ({
      ingredientId: 'ing_' + it.name,
      name: it.name,
      amount: it.amount,
      unit: it.unit,
      isCondiment: it.isCondiment,
    })),
    steps: draft.steps,
    prepMinutes: draft.prepMinutes,
    cookMinutes: draft.cookMinutes,
    tools: draft.tools,
    washCost: draft.washCost,
    healthTags: draft.healthTags,
    calorieLevel: draft.calorieLevel,
    difficulty: draft.difficulty,
    tip: draft.tip,
    source: 'user_created',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  console.log(JSON.stringify(doc, null, 2));

  console.log('\n' + title('🔍 通过校验')) + '\n';
  const checks = [
    { name: '步骤数 ≤ 6', pass: draft.steps.length <= 6 },
    { name: '所有食材用量具体数字', pass: draft.ingredients.every(it => typeof it.amount === 'number' && it.amount > 0) },
    { name: '调料标记 isCondiment', pass: draft.ingredients.some(it => it.isCondiment) },
    { name: 'servings 在 [1,8]', pass: draft.servings >= 1 && draft.servings <= 8 },
    { name: '难度 1-3', pass: draft.difficulty >= 1 && draft.difficulty <= 3 },
    { name: 'style ∈ 枚举', pass: ['homeStyle','light','rich','spicy','sweet','fresh'].includes(draft.style) },
    { name: 'tools ≤ 4', pass: draft.tools.length <= 4 },
    { name: 'healthTags ≤ 3', pass: draft.healthTags.length <= 3 },
  ];
  for (const ch of checks) {
    const mark = ch.pass ? `${c.green}✓${c.reset}` : `${c.red}✗${c.reset}`;
    console.log(`    ${mark}  ${ch.name}`);
  }
  const allPass = checks.every(ch => ch.pass);
  console.log(`\n    ${allPass ? c.green + c.bold : c.red + c.bold}${allPass ? '🎉 全部校验通过' : '❌ 有失败项'}${c.reset}\n`);
}

// ============ 主流程 ============
async function main() {
  const opts = parseArgs();

  let scenario, input;
  if (opts.raw) {
    let ingredients;
    try {
      ingredients = JSON.parse(opts.raw);
    } catch (e) {
      console.error('❌ --raw 参数解析失败: ' + e.message);
      process.exit(1);
    }
    input = {
      ingredients,
      servings: 2,
      mealType: 'dinner',
      tastes: [],
      healthGoal: 'balance',
      allergies: [],
    };
    scenario = { title: '自定义场景', mockLlm: SCENARIOS.tomatoEgg.mockLlm };
  } else {
    if (!SCENARIOS[opts.scenario]) {
      console.error(`❌ 未知场景 "${opts.scenario}"`);
      console.error(`   可用: ${Object.keys(SCENARIOS).join(', ')}`);
      process.exit(1);
    }
    scenario = SCENARIOS[opts.scenario];
    input = {
      ingredients: scenario.ingredients,
      servings: scenario.servings,
      mealType: scenario.mealType,
      tastes: scenario.tastes,
      healthGoal: scenario.healthGoal,
      allergies: scenario.allergies,
    };
  }

  // Mock LLM response
  const mockDraft = scenario.mockLlm();

  // 劫持 https.request：直接返回 mockDraft JSON
  const origRequest = https.request;
  https.request = function (opts, cb) {
    const fakeReq = {
      on: () => fakeReq,
      write: () => {},
      end: () => {},
      destroy: () => {},
      setTimeout: () => {},
    };
    const fakeRes = {
      statusCode: 200,
      on(event, fn) {
        if (event === 'data') this._onData = fn;
        if (event === 'end') this._onEnd = fn;
        return this;
      },
    };
    setImmediate(() => {
      cb(fakeRes);
      const payload = JSON.stringify({ choices: [{ message: { content: JSON.stringify(mockDraft) } }] });
      fakeRes._onData(payload);
      fakeRes._onEnd();
    });
    return fakeReq;
  };

  // 设置"虚拟" LLM_API_KEY 让 generateRecipeDraft 走完整路径
  process.env.LLM_API_KEY = 'simulator-mock-key';

  // 加载 recipeGenerator
  const { generateRecipeDraft } = require('../cloudfunctions/mealFunctions/recipeGenerator.js');

  console.log('\n\x1b[1m\x1b[36m━ SafeHut createRecipe 试用模拟器 ━\x1b[0m');
  console.log('\x1b[2m（无需真实 LLM_API_KEY，本地 mock deterministic 草稿）\x1b[0m');

  // 模拟 generateRecipeDraft
  const draft = await generateRecipeDraft(input);

  // 还原 https
  https.request = origRequest;

  if (!draft) {
    console.log('\n❌ 生成失败（不应发生，mock 路径）');
    process.exit(1);
  }

  fmt(draft, scenario, input);
}

if (require.main === module) {
  main().catch(e => { console.error('err:', e); process.exit(2); });
}