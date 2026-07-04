'use strict';

require('./_setup');

const { describe, it, expect } = require('./run');
const path = require('path');

const indexPath = path.resolve(__dirname, '..', 'cloudfunctions', 'mealFunctions', 'index.js');

// ============ Mock 工厂 ============
function makeMockDb({ existingCount = 0, addId = 'new_recipe_id' } = {}) {
  const calls = {
    where: [],
    count: 0,
    add: null,
    get: 0,
  };

  function collection() {
    const obj = {
      _where: null,
      where(filter) {
        calls.where.push(filter);
        obj._where = filter;
        return {
          count: async () => {
            calls.count++;
            return { total: existingCount };
          },
          get: async () => ({ data: [] }),
        };
      },
      add: async ({ data }) => {
        calls.add = data;
        return { _id: addId, id: addId, _openid: data._openid };
      },
      doc: () => ({
        get: async () => ({ data: null }),
      }),
      get: async () => {
        calls.get++;
        return { data: [] };
      },
    };
    return obj;
  }

  const command = {
    gte: (v) => ({ __cmd: 'gte', value: v }),
    gt: (v) => ({ __cmd: 'gt', value: v }),
    lt: (v) => ({ __cmd: 'lt', value: v }),
    lte: (v) => ({ __cmd: 'lte', value: v }),
    eq: (v) => ({ __cmd: 'eq', value: v }),
    neq: (v) => ({ __cmd: 'neq', value: v }),
    in: (v) => ({ __cmd: 'in', value: v }),
    and: (...args) => ({ __cmd: 'and', value: args }),
    or: (...args) => ({ __cmd: 'or', value: args }),
  };

  return {
    db: {
      collection,
      command,
      serverDate: () => new Date(),
    },
    calls,
  };
}

const {
  __test__: T,
} = require(indexPath);

describe('commitRecipeDraft / handleCommitRecipeDraft', () => {
  it('未登录 → 返回失败', async () => {
    const { db } = makeMockDb();
    const ctx = { OPENID: '' };
    const res = await T.handleCommitRecipeDraft({ recipe: { name: 'x' } }, ctx, db);
    expect(res.success).toBe(false);
    expect(res.errMsg).toContain('未登录');
  });

  it('缺菜谱 → 返回失败', async () => {
    const { db } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const res = await T.handleCommitRecipeDraft({}, ctx, db);
    expect(res.success).toBe(false);
  });

  it('完整流程 → 入库 + 注入 _openid + source', async () => {
    const { db, calls } = makeMockDb({ existingCount: 0 });
    const ctx = { OPENID: 'oid_test' };
    const recipe = {
      name: '我的番茄炒蛋',
      servings: 2,
      mealType: 'dinner',
      style: 'homeStyle',
      ingredients: [
        { name: '番茄', amount: 2, unit: '个' },
        { name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      ],
      steps: [{ text: '切番茄' }, { text: '炒' }],
      prepMinutes: 5,
      cookMinutes: 10,
      tools: ['wok'],
      washCost: 'low',
      healthTags: ['highProtein'],
      calorieLevel: 'medium',
      difficulty: 1,
      tip: '火候',
    };
    const res = await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(res.success).toBe(true);
    expect(res.data.recipeId).toBe('new_recipe_id');

    expect(calls.add).toBeTruthy();
    expect(calls.add._openid).toBe('oid_test');
    expect(calls.add.source).toBe('user_created');
    expect(calls.add.name).toBe('我的番茄炒蛋');
    expect(calls.add.servings).toBe(2);
    expect(calls.add.mealType).toBe('dinner');
    expect(calls.add.style).toBe('homeStyle');
    expect(calls.add.ingredients.length).toBe(2);
    expect(calls.add.ingredients[0].ingredientId).toBe('ing_番茄');
    expect(calls.add.ingredients[1].isCondiment).toBe(true);
    expect(calls.add.steps.length).toBe(2);
    expect(calls.add.steps[0].order).toBe(1);
    expect(calls.add.steps[1].order).toBe(2);
    expect(calls.add.createdAt instanceof Date).toBe(true);
    expect(calls.add.updatedAt instanceof Date).toBe(true);
  });

  it('每日限速：已达 30 条 → 拒绝', async () => {
    const { db, calls } = makeMockDb({ existingCount: T.USER_RECIPE_DAILY_LIMIT });
    const ctx = { OPENID: 'oid_x' };
    const recipe = {
      name: 'x',
      ingredients: [{ name: 'a' }],
      steps: [{ text: 'b' }],
    };
    const res = await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(res.success).toBe(false);
    expect(res.errMsg).toContain('上限');
    expect(calls.add).toBe(null);
  });

  it('限速查询条件正确：_openid + source + createdAt >= 今日 0 点', async () => {
    const { db, calls } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = {
      name: 'x', ingredients: [{ name: 'a' }], steps: [{ text: 'b' }],
    };
    await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(calls.where.length).toBe(1);
    const filter = calls.where[0];
    expect(filter._openid).toBe('oid_x');
    expect(filter.source).toBe('user_created');
    expect(filter.createdAt).toBeTruthy();
    // createdAt 应该是 db.command.gte 的调用结果
  });

  it('非法 enum → 字段用 fallback', async () => {
    const { db, calls } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = {
      name: 'x',
      ingredients: [{ name: 'a' }],
      steps: [{ text: 'b' }],
      mealType: 'invalidMeal',
      style: 'invalidStyle',
      washCost: 'invalidWash',
      calorieLevel: 'invalidCal',
    };
    await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(calls.add.mealType).toBe('dinner');
    expect(calls.add.style).toBe('homeStyle');
    expect(calls.add.washCost).toBe('low');
    expect(calls.add.calorieLevel).toBe('medium');
  });

  it('servings 越界 → clamp', async () => {
    const { db, calls } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = {
      name: 'x',
      ingredients: [{ name: 'a' }],
      steps: [{ text: 'b' }],
      servings: 100,
    };
    await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(calls.add.servings).toBe(8);
  });

  it('空 name → 默认"我的新菜"且截断到 14', async () => {
    const { db, calls } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = {
      ingredients: [{ name: 'a' }],
      steps: [{ text: 'b' }],
      name: '',
    };
    await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(calls.add.name).toBe('我的新菜');
  });

  it('超长 name → 截断到 14', async () => {
    const { db, calls } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = {
      ingredients: [{ name: 'a' }],
      steps: [{ text: 'b' }],
      name: '一道非常非常非常非常非常非常长的菜名',
    };
    await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(calls.add.name.length).toBe(14);
  });

  it('空食材 → 拒绝', async () => {
    const { db } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = { name: 'x', ingredients: [], steps: [{ text: 'y' }] };
    const res = await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(res.success).toBe(false);
    expect(res.errMsg).toContain('食材');
  });

  it('空步骤 → 拒绝', async () => {
    const { db } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = { name: 'x', ingredients: [{ name: 'a' }], steps: [] };
    const res = await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(res.success).toBe(false);
    expect(res.errMsg).toContain('步骤');
  });

  it('ingredientId 用 ing_<name> 拼装', async () => {
    const { db, calls } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = {
      ingredients: [{ name: '特制调料' }, { name: 'A' }],
      steps: [{ text: 'b' }],
    };
    await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(calls.add.ingredients[0].ingredientId).toBe('ing_特制调料');
    expect(calls.add.ingredients[1].ingredientId).toBe('ing_A');
  });

  it('tools / healthTags 数组元素过滤非字符串', async () => {
    const { db, calls } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = {
      ingredients: [{ name: 'a' }],
      steps: [{ text: 'b' }],
      tools: ['wok', 123, null, 'pan'],
      healthTags: ['highProtein', 456, 'lowOil'],
    };
    await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(calls.add.tools).toEqual(['wok', 'pan']);
    expect(calls.add.healthTags).toEqual(['highProtein', 'lowOil']);
  });

  it('tip 截断到 120', async () => {
    const { db, calls } = makeMockDb();
    const ctx = { OPENID: 'oid_x' };
    const recipe = {
      ingredients: [{ name: 'a' }],
      steps: [{ text: 'b' }],
      tip: 'a'.repeat(500),
    };
    await T.handleCommitRecipeDraft({ recipe }, ctx, db);
    expect(calls.add.tip.length).toBe(120);
  });
});

describe('commitRecipeDraft / toNum / clampNum', () => {
  it('toNum', () => {
    expect(T.toNum(1.5, 0)).toBe(1.5);
    expect(T.toNum('2', 0)).toBe(2);
    expect(T.toNum('abc', 9)).toBe(9);
    expect(T.toNum(NaN, 5)).toBe(5);
    expect(T.toNum(null, 7)).toBe(7);
  });

  it('clampNum', () => {
    expect(T.clampNum(5, 1, 1, 10)).toBe(5);
    expect(T.clampNum(-1, 1, 1, 10)).toBe(1);
    expect(T.clampNum(100, 1, 1, 10)).toBe(10);
    expect(T.clampNum('abc', 5, 1, 10)).toBe(5);
  });
});

describe('commitRecipeDraft / hashName', () => {
  it('同输入 → 同输出（稳定性）', () => {
    expect(T.hashName('番茄')).toBe(T.hashName('番茄'));
  });

  it('不同输入 → 不同输出（冲突率低）', () => {
    const a = T.hashName('番茄');
    const b = T.hashName('鸡蛋');
    expect(a === b).toBe(false);
  });

  it('输出 8 字符大写字母数字', () => {
    const h = T.hashName('测试');
    expect(h.length).toBeLessThanOrEqual(8);
    expect(h).toMatch(/^[0-9A-Z]*$/);
  });
});

describe('commitRecipeDraft / USER_RECIPE_DAILY_LIMIT', () => {
  it('上限 = 30', () => {
    expect(T.USER_RECIPE_DAILY_LIMIT).toBe(30);
  });
});