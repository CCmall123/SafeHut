'use strict';

// 黑盒验证：recipeGenerator 的新行为
// 复用 tests/run.js 的 describe/it/expect（结构与 recipeGenerator.test.js 一致）

require('./_setup');

const path = require('path');
const https = require('https');
const { describe, it, beforeAll, afterAll } = require('./run');

const genPath = path.resolve(__dirname, '..', 'cloudfunctions', 'mealFunctions', 'recipeGenerator.js');
const { generateRecipeDraft } = require(genPath);

// 共享 mock：根据 responder 函数返回不同响应
function makeMock(responder) {
  const origRequest = https.request;
  https.request = function (opts, cb) {
    const fakeRes = {
      statusCode: 200,
      on(event, fn) {
        if (event === 'data') this._onData = fn;
        if (event === 'end') this._onEnd = fn;
        return this;
      },
    };
    const fakeReq = {
      _body: null,
      on(event, fn) { if (event === 'error') this._onError = fn; return this; },
      write: (d) => { fakeReq._body = d; },
      end: () => {
        const payload = fakeReq._body ? JSON.parse(fakeReq._body) : {};
        const content = responder(payload);
        const llmResp = { choices: [{ message: { content } }] };
        setImmediate(() => {
          cb(fakeRes);
          if (fakeRes._onData) fakeRes._onData(JSON.stringify(llmResp));
          if (fakeRes._onEnd) fakeRes._onEnd();
        });
      },
      destroy: () => {}, setTimeout: () => {},
    };
    return fakeReq;
  };
  return () => { https.request = origRequest; };
}

function recipeJSON(name, ingredientList, extras = {}) {
  return {
    name,
    servings: 2,
    mealType: 'dinner',
    style: 'homeStyle',
    ingredients: ingredientList,
    steps: [{ order: 1, text: 'step1' }, { order: 2, text: 'step2' }],
    prepMinutes: 5, cookMinutes: 10, tools: ['wok'], washCost: 'low',
    healthTags: [], calorieLevel: 'medium', difficulty: 1, tip: '',
    ...extras,
  };
}

describe('recipeGenerator / 3 道候选 + excludeNames + 兜底补料', () => {
  beforeAll(() => {
    process.env.LLM_API_KEY = 'sk-fake';
    process.env.LLM_BASE_URL = 'https://api.example.com/v1';
    process.env.LLM_MODEL = 'test';
  });
  afterAll(() => {
    delete process.env.LLM_API_KEY;
    delete process.env.LLM_BASE_URL;
    delete process.env.LLM_MODEL;
  });

  it('LLM 返回 candidates[3] → 客户端拿到 3 道 + 顶层平铺', async () => {
    const restore = makeMock(() => JSON.stringify({
      candidates: [
        recipeJSON('番茄炒蛋', [{name:'番茄',amount:2,unit:'个'},{name:'鸡蛋',amount:3,unit:'个'}]),
        recipeJSON('番茄蛋汤', [{name:'番茄',amount:1,unit:'个'},{name:'鸡蛋',amount:2,unit:'个'}]),
        recipeJSON('番茄盖饭', [{name:'番茄',amount:2,unit:'个'},{name:'米饭',amount:1,unit:'碗'}]),
      ],
    }));
    try {
      const out = await generateRecipeDraft({
        ingredients: [{name:'番茄',amount:2,unit:'个'},{name:'鸡蛋',amount:3,unit:'个'}],
        servings: 2, mealType: 'dinner',
      });
      if (!out) throw new Error('返回 null');
      if (!Array.isArray(out.candidates)) throw new Error('candidates 不是数组');
      if (out.candidates.length !== 3) throw new Error('candidates.length=' + out.candidates.length);
      if (out.name !== '番茄炒蛋') throw new Error('顶层 name=' + out.name);
      if (!Array.isArray(out.ingredients) || out.ingredients.length !== 2) throw new Error('顶层 ingredients 未平铺');
    } finally { restore(); }
  });

  it('excludeNames 全部命中 → 返回 null + 不二次追加', async () => {
    let callCount = 0;
    const restore = makeMock(() => {
      callCount++;
      return JSON.stringify({
        candidates: [
          recipeJSON('番茄炒蛋', [{name:'番茄',amount:2,unit:'个'},{name:'鸡蛋',amount:3,unit:'个'}]),
          recipeJSON('番茄蛋汤', [{name:'番茄',amount:1,unit:'个'},{name:'鸡蛋',amount:2,unit:'个'}]),
          recipeJSON('番茄盖饭', [{name:'番茄',amount:2,unit:'个'},{name:'米饭',amount:1,unit:'碗'}]),
        ],
      });
    });
    try {
      const out = await generateRecipeDraft({
        ingredients: [{name:'番茄'},{name:'鸡蛋'}],
        servings: 2, mealType: 'dinner',
        excludeNames: ['番茄炒蛋', '番茄蛋汤', '番茄盖饭'],
      });
      if (out !== null) throw new Error('期望 null，实际：' + JSON.stringify(out));
      if (callCount !== 1) throw new Error('LLM 调用次数=' + callCount + '，期望 1');
    } finally { restore(); }
  });

  it('excludeNames 部分匹配 → 剩余菜留下', async () => {
    const restore = makeMock(() => JSON.stringify({
      candidates: [
        recipeJSON('番茄炒蛋', [{name:'番茄',amount:2,unit:'个'},{name:'鸡蛋',amount:3,unit:'个'}]),
        recipeJSON('番茄蛋汤', [{name:'番茄',amount:1,unit:'个'},{name:'鸡蛋',amount:2,unit:'个'}]),
        recipeJSON('番茄盖饭', [{name:'番茄',amount:2,unit:'个'},{name:'米饭',amount:1,unit:'碗'}]),
      ],
    }));
    try {
      const out = await generateRecipeDraft({
        ingredients: [{name:'番茄'},{name:'鸡蛋'}],
        servings: 2, mealType: 'dinner',
        excludeNames: ['番茄炒蛋'],
      });
      if (!out) throw new Error('返回 null');
      if (out.candidates.length !== 2) throw new Error('candidates.length=' + out.candidates.length);
      if (out.candidates.some(c => c.name === '番茄炒蛋')) throw new Error('被排除的菜仍在结果中');
    } finally { restore(); }
  });

  it('AI 完全没用用户食材 → 自动补第一个', async () => {
    const restore = makeMock(() => JSON.stringify({
      candidates: [
        recipeJSON('青椒土豆丝', [
          {name:'青椒',amount:2,unit:'个',isCondiment:false},
          {name:'土豆',amount:1,unit:'个',isCondiment:false},
          {name:'盐',amount:1,unit:'小勺',isCondiment:true},
        ]),
      ],
    }));
    try {
      const out = await generateRecipeDraft({
        ingredients: [{name:'豆腐'},{name:'葱'}],
        servings: 2, mealType: 'dinner',
      });
      if (!out) throw new Error('返回 null');
      const ings = out.candidates[0].ingredients;
      if (!ings.some(i => i.name === '豆腐')) throw new Error('没补「豆腐」');
      if (ings.some(i => i.name === '葱')) throw new Error('不该补第二个');
    } finally { restore(); }
  });

  it('AI 命中部分用户食材 → 不补', async () => {
    const restore = makeMock(() => JSON.stringify({
      candidates: [
        recipeJSON('豆腐青菜汤', [
          {name:'豆腐',amount:1,unit:'块',isCondiment:false},
          {name:'青菜',amount:1,unit:'把',isCondiment:false},
          {name:'盐',amount:1,unit:'小勺',isCondiment:true},
        ]),
      ],
    }));
    try {
      const out = await generateRecipeDraft({
        ingredients: [{name:'豆腐'},{name:'葱'}],
        servings: 2, mealType: 'dinner',
      });
      if (!out) throw new Error('返回 null');
      const ings = out.candidates[0].ingredients;
      if (ings.length !== 3) throw new Error('ingredients 长度=' + ings.length + '，期望 3');
      if (ings.some(i => i.name === '葱')) throw new Error('不该补「葱」');
    } finally { restore(); }
  });

  it('LLM 返回 candidates:[] → 返回 null', async () => {
    const restore = makeMock(() => JSON.stringify({ candidates: [] }));
    try {
      const out = await generateRecipeDraft({
        ingredients: [{name:'番茄'}], servings: 1, mealType: 'lunch',
      });
      if (out !== null) throw new Error('期望 null');
    } finally { restore(); }
  });

  it('某道候选缺 ingredients → 跳过该菜', async () => {
    const restore = makeMock(() => JSON.stringify({
      candidates: [
        recipeJSON('合法菜', [{name:'番茄',amount:1,unit:'个'}]),
        { name: '非法菜', servings: 2, mealType: 'dinner', style: 'homeStyle',
          ingredients: [], steps: [{text:'x'}] },
        recipeJSON('另一道合法菜', [{name:'番茄',amount:1,unit:'个'}]),
      ],
    }));
    try {
      const out = await generateRecipeDraft({
        ingredients: [{name:'番茄'}], servings: 2, mealType: 'dinner',
      });
      if (!out) throw new Error('返回 null');
      if (out.candidates.length !== 2) throw new Error('candidates.length=' + out.candidates.length);
      if (out.candidates.some(c => c.name === '非法菜')) throw new Error('非法菜仍在结果中');
    } finally { restore(); }
  });

  it('prompt 注入 excludeNames 段 + 要求生成 3 道', async () => {
    let capturedPrompt = null;
    const restore = makeMock((payload) => {
      capturedPrompt = payload.messages.find(m => m.role === 'user').content;
      return JSON.stringify({ candidates: [recipeJSON('新菜', [{name:'番茄',amount:1,unit:'个'}])] });
    });
    try {
      await generateRecipeDraft({
        ingredients: [{name:'番茄'}], servings: 2, mealType: 'dinner',
        excludeNames: ['上次的菜'],
      });
      if (!capturedPrompt) throw new Error('没捕获到 prompt');
      if (!capturedPrompt.includes('上次的菜')) throw new Error('prompt 缺历史菜名');
      if (!capturedPrompt.includes('避开')) throw new Error('prompt 缺「避开」关键词');
      if (!capturedPrompt.includes('生成 3 道')) throw new Error('prompt 缺「生成 3 道」');
    } finally { restore(); }
  });

  it('candidateCount=1 → prompt 改为生成 1 道', async () => {
    let capturedPrompt = null;
    const restore = makeMock((payload) => {
      capturedPrompt = payload.messages.find(m => m.role === 'user').content;
      return JSON.stringify({ candidates: [recipeJSON('单道菜', [{name:'番茄',amount:1,unit:'个'}])] });
    });
    try {
      await generateRecipeDraft({
        ingredients: [{name:'番茄'}], servings: 2, mealType: 'dinner',
        candidateCount: 1,
      });
      if (!capturedPrompt.includes('生成 1 道')) throw new Error('prompt 未反映 candidateCount=1');
    } finally { restore(); }
  });

  it('LLM 全返回 excludeNames 中的菜 → null', async () => {
    const restore = makeMock(() => JSON.stringify({
      candidates: [
        recipeJSON('已存在A', [{name:'番茄',amount:1,unit:'个'}]),
      ],
    }));
    try {
      const out = await generateRecipeDraft({
        ingredients: [{name:'番茄'}], servings: 2, mealType: 'dinner',
        excludeNames: ['已存在A', '已存在B'],
      });
      if (out !== null) throw new Error('期望 null');
    } finally { restore(); }
  });
});