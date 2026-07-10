'use strict';

// 路由验证：mealFunctions.main('generateRecipeDraft' | 'commitRecipeDraft')
// 覆盖：
// 1. 未登录 → 拒绝
// 2. 空食材 → 拒绝
// 3. 正常路径 → 把 candidates 透传给前端
// 4. regenerateIndex 场景 → 把对应候选的名字加入 excludeNames
// 5. commitRecipeDraft 仍能正常入库（用 injectedDb 模拟）

require('./_setup');

const path = require('path');
const https = require('https');
const { describe, it, beforeAll, afterAll, expect } = require('./run');

const indexPath = path.resolve(__dirname, '..', 'cloudfunctions', 'mealFunctions', 'index.js');
const { __test__: T } = require(indexPath);

// 一个最小可用的 db mock：覆盖 recipes 集合的 add / where / get
function makeDbMock({ existingRecipes = [], addResult = { _id: 'new_recipe_id' } } = {}) {
  const recipesCol = {
    async add() { return addResult; },
    where(query) {
      return {
        async get() {
          if (query && query.source === 'user_created') return { data: existingRecipes };
          return { data: [] };
        },
        async count() { return { total: existingRecipes.length }; },
        async update() { return { updated: 1 }; },
        async add() { return addResult; },
      };
    },
  };
  const db = {
    command: { gte: (v) => ({ __op: 'gte', value: v }) },
    collection(name) {
      if (name === 'recipes') return recipesCol;
      return {
        where() { return { async get() { return { data: [] }; } }; },
      };
    },
  };
  return db;
}

function makeContext(openid) {
  return {
    OPENID: openid,
    APPID: 'wx-test',
    UNIONID: '',
  };
}

function makeMockLLM(responder) {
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
      on() { return this; },
      write(d) { fakeReq._body = d; },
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

describe('mealFunctions.main / generateRecipeDraft 路由', () => {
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

  it('handleGenerateRecipeDraft: OPENID 缺失 → 拒绝', async () => {
    // 直接调底层函数，因为 main 内部用的是 stub 写死的 OPENID
    const res = await T.handleGenerateRecipeDraft({ ingredients: [{name:'番茄'}] }, { OPENID: null });
    expect(res.success).toBe(false);
    expect(res.errMsg).toContain('未登录');
  });

  it('handleGenerateRecipeDraft: 空食材 → 拒绝', async () => {
    const res = await T.handleGenerateRecipeDraft({ ingredients: [] }, { OPENID: 'oX' });
    expect(res.success).toBe(false);
    expect(res.errMsg).toContain('食材');
  });

  it('handleGenerateRecipeDraft: 正常路径 → 把 candidates 返回给前端', async () => {
    const restore = makeMockLLM(() => JSON.stringify({
      candidates: [
        { name: '番茄炒蛋', servings: 2, mealType: 'dinner', style: 'homeStyle',
          ingredients: [{name:'番茄',amount:2,unit:'个',isCondiment:false}],
          steps: [{order:1,text:'切'}] },
      ],
    }));
    try {
      const res = await T.handleGenerateRecipeDraft({
        ingredients: [{name:'番茄'},{name:'鸡蛋'}],
        servings: 2, mealType: 'dinner',
      }, { OPENID: 'oX' });
      expect(res.success).toBe(true);
      expect(Array.isArray(res.data.candidates)).toBe(true);
      expect(res.data.candidates.length).toBe(1);
      expect(res.data.candidates[0].name).toBe('番茄炒蛋');
    } finally { restore(); }
  });

  it('handleGenerateRecipeDraft: regenerateIndex → 把对应候选菜名加入 excludeNames', async () => {
    let capturedPrompt = null;
    const restore = makeMockLLM((payload) => {
      capturedPrompt = payload.messages.find(m => m.role === 'user').content;
      return JSON.stringify({
        candidates: [
          { name: '新菜', servings: 2, mealType: 'dinner', style: 'homeStyle',
            ingredients: [{name:'番茄',amount:1,unit:'个',isCondiment:false}],
            steps: [{order:1,text:'x'}] },
        ],
      });
    });
    try {
      const existingCandidates = [
        { name: '要换掉的菜' },
        { name: '保留的菜' },
        { name: '另一道保留的菜' },
      ];
      const res = await T.handleGenerateRecipeDraft({
        ingredients: [{name:'番茄'}],
        servings: 2, mealType: 'dinner',
        regenerateIndex: 0,
        existingCandidates,
      }, { OPENID: 'oX' });
      expect(res.success).toBe(true);
      expect(capturedPrompt).toContain('要换掉的菜');
      // 其余两道不应进 excludeNames
      expect(capturedPrompt.includes('保留的菜')).toBe(false);
    } finally { restore(); }
  });

  it('handleGenerateRecipeDraft: 整批换（regenerateIndex=null）→ 把全部菜名加入 excludeNames', async () => {
    let capturedPrompt = null;
    const restore = makeMockLLM((payload) => {
      capturedPrompt = payload.messages.find(m => m.role === 'user').content;
      return JSON.stringify({
        candidates: [
          { name: '全新菜', servings: 2, mealType: 'dinner', style: 'homeStyle',
            ingredients: [{name:'番茄',amount:1,unit:'个',isCondiment:false}],
            steps: [{order:1,text:'x'}] },
        ],
      });
    });
    try {
      const res = await T.handleGenerateRecipeDraft({
        ingredients: [{name:'番茄'}],
        servings: 2, mealType: 'dinner',
        excludeNames: ['菜A', '菜B', '菜C'],
      }, { OPENID: 'oX' });
      expect(res.success).toBe(true);
      expect(capturedPrompt).toContain('菜A');
      expect(capturedPrompt).toContain('菜B');
      expect(capturedPrompt).toContain('菜C');
    } finally { restore(); }
  });

  it('handleGenerateRecipeDraft: LLM 返回失败 → 前端拿到 errMsg', async () => {
    const restore = makeMockLLM(() => { throw new Error('mock fail'); });
    try {
      const res = await T.handleGenerateRecipeDraft({
        ingredients: [{name:'番茄'}],
        servings: 2, mealType: 'dinner',
      }, { OPENID: 'oX' });
      expect(res.success).toBe(false);
      expect(res.errMsg).toContain('失败');
    } finally { restore(); }
  });
});

describe('mealFunctions.main / commitRecipeDraft 路由（注入 db）', () => {
  it('正常入库 → 返回 recipeId', async () => {
    const db = makeDbMock({ addResult: { _id: 'mock_recipe_id' } });
    const res = await T.handleCommitRecipeDraft({
      recipe: {
        name: '番茄炒蛋', servings: 2, mealType: 'dinner', style: 'homeStyle',
        ingredients: [{name:'番茄',amount:2,unit:'个',isCondiment:false}],
        steps: [{text:'切块'}],
        prepMinutes: 5, cookMinutes: 10, tools: ['wok'], washCost: 'low',
        healthTags: [], calorieLevel: 'medium', difficulty: 1, tip: '番茄要熟',
      },
    }, makeContext('oX'), db);
    expect(res.success).toBe(true);
    expect(res.data.recipeId).toBe('mock_recipe_id');
  });

  it('已达每日上限 → 拒绝', async () => {
    const existing = Array.from({ length: 30 }, (_, i) => ({ _id: 'r' + i }));
    const db = makeDbMock({ existingRecipes: existing });
    const res = await T.handleCommitRecipeDraft({
      recipe: {
        name: '番茄炒蛋', servings: 2, mealType: 'dinner', style: 'homeStyle',
        ingredients: [{name:'番茄',amount:2,unit:'个'}],
        steps: [{text:'x'}],
      },
    }, makeContext('oX'), db);
    expect(res.success).toBe(false);
    expect(res.errMsg).toContain('已达上限');
  });
});