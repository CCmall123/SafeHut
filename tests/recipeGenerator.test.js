'use strict';

require('./_setup');

const { describe, it, expect } = require('./run');
const path = require('path');

const genPath = path.resolve(__dirname, '..', 'cloudfunctions', 'mealFunctions', 'recipeGenerator.js');
const {
  generateRecipeDraft,
  __test__: T,
} = require(genPath);

describe('recipeGenerator / parseAndValidate', () => {
  it('解析正常 LLM 输出 → 返回完整草稿', () => {
    const raw = JSON.stringify({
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
        { order: 3, text: '热锅下油炒蛋' },
      ],
      prepMinutes: 5,
      cookMinutes: 8,
      tools: ['wok'],
      washCost: 'low',
      healthTags: ['highProtein'],
      calorieLevel: 'medium',
      difficulty: 1,
      tip: '番茄要熟透',
    });
    const out = T.parseAndValidate(raw, { servings: 2, mealType: 'dinner' });
    expect(out).toBeTruthy();
    expect(out.name).toBe('番茄炒蛋');
    expect(out.servings).toBe(2);
    expect(out.mealType).toBe('dinner');
    expect(out.style).toBe('homeStyle');
    expect(out.ingredients.length).toBe(3);
    expect(out.steps.length).toBe(3);
    expect(out.tools).toEqual(['wok']);
    expect(out.healthTags).toEqual(['highProtein']);
  });

  it('非法 JSON → 返回 null', () => {
    expect(T.parseAndValidate('not json', { servings: 1 })).toBeNull();
  });

  it('缺少 name → 返回 null', () => {
    const raw = JSON.stringify({ ingredients: [{ name: 'x' }], steps: [{ text: 'y' }] });
    expect(T.parseAndValidate(raw, {})).toBeNull();
  });

  it('缺食材 → 返回 null', () => {
    const raw = JSON.stringify({ name: 'x', steps: [{ text: 'y' }] });
    expect(T.parseAndValidate(raw, {})).toBeNull();
  });

  it('缺步骤 → 返回 null', () => {
    const raw = JSON.stringify({ name: 'x', ingredients: [{ name: 'y' }] });
    expect(T.parseAndValidate(raw, {})).toBeNull();
  });

  it('servings 越界 → clamp 到 [1,8]', () => {
    const raw = JSON.stringify({
      name: 'x', ingredients: [{ name: 'y' }], steps: [{ text: 'z' }],
      servings: 99,
    });
    const out = T.parseAndValidate(raw, { servings: 99 });
    expect(out.servings).toBe(8);
  });

  it('非法 style → 回退到 homeStyle', () => {
    const raw = JSON.stringify({
      name: 'x', ingredients: [{ name: 'y' }], steps: [{ text: 'z' }],
      style: 'unknownStyle',
    });
    expect(T.parseAndValidate(raw, {}).style).toBe('homeStyle');
  });

  it('非法 tools → 被过滤掉', () => {
    const raw = JSON.stringify({
      name: 'x', ingredients: [{ name: 'y' }], steps: [{ text: 'z' }],
      tools: ['wok', 'badTool', 'microwave'],
    });
    expect(T.parseAndValidate(raw, {}).tools).toEqual(['wok', 'microwave']);
  });

  it('steps > 6 → 只保留前 6', () => {
    const raw = JSON.stringify({
      name: 'x', ingredients: [{ name: 'y' }],
      steps: Array.from({ length: 10 }, (_, i) => ({ text: '步骤' + (i + 1) })),
    });
    const out = T.parseAndValidate(raw, {});
    expect(out.steps.length).toBe(6);
    expect(out.steps[0].order).toBe(1);
    expect(out.steps[5].order).toBe(6);
  });

  it('emoji 菜名 → 去掉 emoji', () => {
    const raw = JSON.stringify({
      name: '🍅 番茄炒蛋',
      ingredients: [{ name: 'y' }], steps: [{ text: 'z' }],
    });
    expect(T.parseAndValidate(raw, {}).name).toBe('番茄炒蛋');
  });

  it('tip 截断到 80 字', () => {
    const longTip = 'a'.repeat(100);
    const raw = JSON.stringify({
      name: 'x', ingredients: [{ name: 'y' }], steps: [{ text: 'z' }],
      tip: longTip,
    });
    expect(T.parseAndValidate(raw, {}).tip.length).toBe(80);
  });
});

describe('recipeGenerator / sanitizeName', () => {
  it('非字符串 → 空', () => {
    expect(T.sanitizeName(null)).toBe('');
    expect(T.sanitizeName(123)).toBe('');
    expect(T.sanitizeName(undefined)).toBe('');
  });

  it('纯 emoji → 空', () => {
    expect(T.sanitizeName('🍅🥚')).toBe('');
  });

  it('超长 → 截断到 14', () => {
    expect(T.sanitizeName('一道非常非常非常非常长的菜名').length).toBe(14);
  });

  it('emoji+中文 → 保留中文', () => {
    expect(T.sanitizeName('🍅番茄炒蛋')).toBe('番茄炒蛋');
  });
});

describe('recipeGenerator / clampInt', () => {
  it('数字 → 整数化', () => {
    expect(T.clampInt(3.7, 1, 1, 10)).toBe(4);
  });
  it('字符串数字 → 解析', () => {
    expect(T.clampInt('5', 1, 1, 10)).toBe(5);
  });
  it('非法 → fallback', () => {
    expect(T.clampInt('abc', 7, 1, 10)).toBe(7);
  });
  it('越下界 → min', () => {
    expect(T.clampInt(-1, 5, 1, 10)).toBe(1);
  });
  it('越上界 → max', () => {
    expect(T.clampInt(100, 5, 1, 10)).toBe(10);
  });
});

describe('recipeGenerator / pickEnum', () => {
  const set = new Set(['a', 'b']);
  it('合法 → 通过', () => expect(T.pickEnum('a', set, 'fallback')).toBe('a'));
  it('非法 → fallback', () => expect(T.pickEnum('c', set, 'fb')).toBe('fb'));
  it('非字符串 → fallback', () => expect(T.pickEnum(123, set, 'fb')).toBe('fb'));
});

describe('recipeGenerator / normalizeIngredients', () => {
  it('非数组 → 空', () => expect(T.normalizeIngredients(null)).toEqual([]));
  it('过滤空名字', () => {
    expect(T.normalizeIngredients([{ name: '' }, { name: 'x' }])).toEqual([
      { name: 'x', amount: 0, unit: '', isCondiment: false },
    ]);
  });
  it('amount 字符串 → 数字', () => {
    expect(T.normalizeIngredients([{ name: '盐', amount: '2', unit: 'g' }])).toEqual([
      { name: '盐', amount: 2, unit: 'g', isCondiment: false },
    ]);
  });
  it('isCondiment 严格 true', () => {
    expect(T.normalizeIngredients([{ name: 'x', isCondiment: 1 }])[0].isCondiment).toBe(false);
  });
  it('最多 16 个', () => {
    const arr = Array.from({ length: 20 }, (_, i) => ({ name: 'i' + i }));
    expect(T.normalizeIngredients(arr).length).toBe(16);
  });
  it('unit 截断到 6 字符', () => {
    expect(T.normalizeIngredients([{ name: 'x', unit: 'abcdefghij' }])[0].unit.length).toBe(6);
  });
});

describe('recipeGenerator / normalizeSteps', () => {
  it('重排 order 为递增', () => {
    const out = T.normalizeSteps([{ text: 'a', order: 5 }, { text: 'b' }]);
    expect(out[0].order).toBe(1);
    expect(out[1].order).toBe(2);
  });
  it('最多 6 步', () => {
    const arr = Array.from({ length: 10 }, () => ({ text: 'x' }));
    expect(T.normalizeSteps(arr).length).toBe(6);
  });
  it('过滤空 text', () => {
    const out = T.normalizeSteps([{ text: 'a' }, { text: '' }, { text: 'b' }]);
    expect(out.length).toBe(2);
  });
  it('text 截断到 120', () => {
    const out = T.normalizeSteps([{ text: 'x'.repeat(200) }]);
    expect(out[0].text.length).toBe(120);
  });
});

describe('recipeGenerator / normalizeTools', () => {
  it('去重 + 过滤非法', () => {
    expect(T.normalizeTools(['wok', 'bad', 'wok', 'pan'])).toEqual(['wok', 'pan']);
  });
  it('最多 4 个', () => {
    expect(T.normalizeTools(['wok', 'pan', 'microwave', 'oven', 'soupPot']).length).toBe(4);
  });
});

describe('recipeGenerator / normalizeHealthTags', () => {
  it('去重', () => {
    expect(T.normalizeHealthTags(['highProtein', 'highProtein'])).toEqual(['highProtein']);
  });
  it('最多 3 个', () => {
    expect(T.normalizeHealthTags(['highProtein', 'lowOil', 'highFiber', 'light']).length).toBe(3);
  });
});

describe('recipeGenerator / buildPrompt', () => {
  it('包含用户食材与份数', () => {
    const p = T.buildPrompt({
      ingredients: [{ name: '番茄', amount: 2, unit: '个' }, { name: '鸡蛋' }],
      servings: 3,
      mealType: 'dinner',
      tastes: ['spicy'],
      healthGoal: 'balance',
      allergies: ['花生'],
    });
    expect(p).toContain('番茄 2个');
    expect(p).toContain('鸡蛋');
    expect(p).toContain('份数：3 人份');
    expect(p).toContain('spicy');
    expect(p).toContain('花生');
  });

  it('字符串数组食材也能渲染', () => {
    const p = T.buildPrompt({
      ingredients: ['番茄', '鸡蛋'],
      servings: 1, mealType: 'lunch', tastes: [], healthGoal: 'light', allergies: [],
    });
    expect(p).toContain('番茄、鸡蛋');
  });

  it('空 tastes / allergies 显示"未指定/无"', () => {
    const p = T.buildPrompt({
      ingredients: ['x'], servings: 1, mealType: 'all', tastes: [], healthGoal: 'filling', allergies: [],
    });
    expect(p).toContain('未指定');
    expect(p).toContain('忌口：无');
  });
});