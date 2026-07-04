'use strict';

require('./_setup');

const { describe, it, expect } = require('./run');
const path = require('path');
const https = require('https');

// ============ mock https.request ============
// 通过劫持 https.request 模拟 LLM 端点（实现 req.write/req.end/on 接口）
function mockHttpsResponse(statusCode, body) {
  const origRequest = https.request;
  https.request = function (opts, cb) {
    const fakeReq = {
      on(event, fn) {
        if (event === 'error') this._onError = fn;
        return this;
      },
      write: () => {},
      end: () => {},
      destroy: () => {},
      setTimeout: () => {},
    };
    const fakeRes = {
      statusCode,
      on(event, fn) {
        if (event === 'data') this._onData = fn;
        if (event === 'end') this._onEnd = fn;
        return this;
      },
    };
    setImmediate(() => {
      cb(fakeRes);
      if (fakeRes._onData) fakeRes._onData(typeof body === 'string' ? body : JSON.stringify(body));
      if (fakeRes._onEnd) fakeRes._onEnd();
    });
    return fakeReq;
  };
  return () => { https.request = origRequest; };
}

const genPath = path.resolve(__dirname, '..', 'cloudfunctions', 'mealFunctions', 'recipeGenerator.js');
const { generateRecipeDraft } = require(genPath);

describe('generateRecipeDraft / 端到端', () => {
  it('缺 LLM_API_KEY → 返回 null', async () => {
    const prev = process.env.LLM_API_KEY;
    delete process.env.LLM_API_KEY;
    const out = await generateRecipeDraft({ ingredients: ['番茄'] });
    process.env.LLM_API_KEY = prev;
    expect(out).toBeNull();
  });

  it('空食材 → 返回 null', async () => {
    const prev = process.env.LLM_API_KEY;
    process.env.LLM_API_KEY = 'sk-fake';
    const out = await generateRecipeDraft({ ingredients: [] });
    process.env.LLM_API_KEY = prev;
    expect(out).toBeNull();
  });

  it('https 超时/异常 → 返回 null', async () => {
    process.env.LLM_API_KEY = 'sk-fake';
    const restore = mockHttpsResponse(500, 'Internal Server Error');
    try {
      const out = await generateRecipeDraft({ ingredients: ['番茄'] });
      expect(out).toBeNull();
    } finally {
      restore();
      delete process.env.LLM_API_KEY;
    }
  });

  it('正常响应 → 返回解析后的 draft', async () => {
    process.env.LLM_API_KEY = 'sk-fake';
    process.env.LLM_BASE_URL = 'https://api.example.com/v1';
    process.env.LLM_MODEL = 'test-model';
    const llmOutput = {
      name: '番茄炒蛋',
      servings: 2,
      mealType: 'dinner',
      style: 'homeStyle',
      ingredients: [
        { name: '番茄', amount: 2, unit: '个', isCondiment: false },
        { name: '鸡蛋', amount: 3, unit: '个', isCondiment: false },
        { name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      ],
      steps: [
        { order: 1, text: '番茄切块' },
        { order: 2, text: '鸡蛋打散' },
        { order: 3, text: '热锅下油' },
      ],
      prepMinutes: 5,
      cookMinutes: 8,
      tools: ['wok'],
      washCost: 'low',
      healthTags: ['highProtein'],
      calorieLevel: 'medium',
      difficulty: 1,
      tip: '火候',
    };
    const llmResponse = {
      choices: [{ message: { content: JSON.stringify(llmOutput) } }],
    };
    const restore = mockHttpsResponse(200, llmResponse);
    try {
      const out = await generateRecipeDraft({
        ingredients: [{ name: '番茄' }, { name: '鸡蛋' }],
        servings: 2,
        mealType: 'dinner',
      });
      expect(out).toBeTruthy();
      expect(out.name).toBe('番茄炒蛋');
      expect(out.ingredients.length).toBe(3);
      expect(out.steps.length).toBe(3);
    } finally {
      restore();
      delete process.env.LLM_API_KEY;
      delete process.env.LLM_BASE_URL;
      delete process.env.LLM_MODEL;
    }
  });

  it('LLM 返回不可解析 JSON → 返回 null', async () => {
    process.env.LLM_API_KEY = 'sk-fake';
    const restore = mockHttpsResponse(200, { choices: [{ message: { content: 'not json' } }] });
    try {
      const out = await generateRecipeDraft({ ingredients: ['番茄'] });
      expect(out).toBeNull();
    } finally {
      restore();
      delete process.env.LLM_API_KEY;
    }
  });

  it('prompt 携带用户食材', async () => {
    process.env.LLM_API_KEY = 'sk-fake';
    let capturedBody = null;
    const fakeRes = {
      statusCode: 200,
      on(event, fn) {
        if (event === 'data') this._onData = fn;
        if (event === 'end') this._onEnd = fn;
        return this;
      },
    };
    const origRequest = https.request;
    https.request = function (opts, cb) {
      // 真正拿到 payload（recipeGenerator 走 req.write + req.end）
      const req = {
        on(event, fn) {
          if (event === 'timeout') this._onTimeout = fn;
          if (event === 'error') this._onError = fn;
          return this;
        },
        write: (d) => {
          capturedBody = d;
        },
        end: () => {
          setImmediate(() => {
            cb(fakeRes);
            const content = JSON.stringify({
              name: 'x',
              ingredients: [{ name: 'y' }],
              steps: [{ text: 'z' }],
            });
            const llmResponse = { choices: [{ message: { content } }] };
            if (fakeRes._onData) fakeRes._onData(JSON.stringify(llmResponse));
            if (fakeRes._onEnd) fakeRes._onEnd();
          });
        },
        destroy: () => {},
        setTimeout: () => {},
      };
      return req;
    };

    try {
      await generateRecipeDraft({
        ingredients: [{ name: '黄瓜', amount: 1, unit: '根' }],
        servings: 1,
        mealType: 'lunch',
      });
      expect(capturedBody).toBeTruthy();
      const parsed = JSON.parse(capturedBody);
      const userMsg = parsed.messages.find(m => m.role === 'user');
      expect(userMsg.content).toContain('黄瓜 1根');
      expect(userMsg.content).toContain('份数：1 人份');
    } finally {
      https.request = origRequest;
      delete process.env.LLM_API_KEY;
    }
  });
});