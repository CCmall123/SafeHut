'use strict';

require('./_setup');

const { describe, it, expect } = require('./run');
const path = require('path');

const indexPath = path.resolve(__dirname, '..', 'cloudfunctions', 'mealFunctions', 'index.js');
const { __test__: T } = require(indexPath);

// ============ Mock db: 区分 system / user_created ============
function makeMockDb({ systemRecipes = [], userCreatedRecipes = [] } = {}) {
  const calls = {
    systemWhere: null,
    userWhere: null,
  };
  const collection = () => {
    const obj = {
      where(filter) {
        if (filter && filter.source === 'system') {
          calls.systemWhere = filter;
          return { limit: () => ({ get: async () => ({ data: systemRecipes }) }) };
        }
        if (filter && filter.source === 'user_created') {
          calls.userWhere = filter;
          return { limit: () => ({ get: async () => ({ data: userCreatedRecipes }) }) };
        }
        return {
          limit: () => ({ get: async () => ({ data: [] }) }),
          count: async () => ({ total: 0 }),
        };
      },
      add: async () => ({ _id: 'new_id' }),
      doc: () => ({ get: async () => ({ data: null }), update: async () => ({ updated: 0 }) }),
      get: async () => ({ data: [] }),
      count: async () => ({ total: 0 }),
    };
    return obj;
  };
  return {
    db: { collection, command: new Proxy({}, { get: () => () => null }) },
    calls,
  };
}

describe('loadVisibleRecipes (可见性核心)', () => {
  it('空数据库 → 返回空数组', async () => {
    const { db } = makeMockDb();
    const out = await T.loadVisibleRecipes('oid_a', undefined, db);
    expect(out).toEqual([]);
  });

  it('只有系统菜 → 用户能看到所有系统菜', async () => {
    const sysRecipes = [
      { _id: 's1', name: '番茄炒蛋', source: 'system' },
      { _id: 's2', name: '宫保鸡丁', source: 'system' },
    ];
    const { db } = makeMockDb({ systemRecipes: sysRecipes });
    const out = await T.loadVisibleRecipes('oid_a', undefined, db);
    expect(out.length).toBe(2);
    expect(out.every(r => r.source === 'system')).toBe(true);
  });

  it('只有用户 A 的自建菜 → A 能看到', async () => {
    const userRecipes = [
      { _id: 'u1', name: '我的菜', source: 'user_created', _openid: 'oid_A' },
    ];
    const { db } = makeMockDb({ userCreatedRecipes: userRecipes });
    const outA = await T.loadVisibleRecipes('oid_A', undefined, db);
    expect(outA.length).toBe(1);
    expect(outA[0]._openid).toBe('oid_A');
  });

  it('用户隔离：A 自建菜绝不会泄漏给 B', async () => {
    // 模拟 cloud where 服务端过滤：用户 B 的查询只返回 user_created + _openid=B 的菜
    // loadVisibleRecipes 必须正确构造 userWhere
    const { db, calls } = makeMockDb();
    await T.loadVisibleRecipes('oid_B', undefined, db);
    expect(calls.userWhere._openid).toBe('oid_B');
    expect(calls.userWhere.source).toBe('user_created');
  });

  it('同时有 system + 用户 A 自建 → A 全部看到', async () => {
    const sysRecipes = [{ _id: 's1', name: '系统菜', source: 'system' }];
    const userRecipes = [{ _id: 'u1', name: 'A 自建', source: 'user_created', _openid: 'oid_A' }];
    const { db } = makeMockDb({ systemRecipes: sysRecipes, userCreatedRecipes: userRecipes });
    const out = await T.loadVisibleRecipes('oid_A', undefined, db);
    expect(out.length).toBe(2);
    expect(out.some(r => r._id === 's1')).toBe(true);
    expect(out.some(r => r._id === 'u1')).toBe(true);
  });

  it('B 的 user_created 查询只返回自己的（mock 模拟服务端过滤）', async () => {
    const sysRecipes = [{ _id: 's1', source: 'system' }];
    // 模拟服务端只返回 _openid=B 的（这是云数据库 where 的行为）
    const bUserRecipes = [{ _id: 'u2', source: 'user_created', _openid: 'oid_B' }];
    const { db } = makeMockDb({ systemRecipes: sysRecipes, userCreatedRecipes: bUserRecipes });
    const out = await T.loadVisibleRecipes('oid_B', undefined, db);
    expect(out.length).toBe(2);
    expect(out.some(r => r._id === 's1')).toBe(true);
    expect(out.some(r => r._id === 'u2')).toBe(true);
    expect(out.every(r => r._openid !== 'oid_A')).toBe(true);
  });
});

describe('isRecipeVisibleTo (单条权限)', () => {
  it('系统菜 → 任意用户可见', () => {
    const recipe = { _id: 's1', source: 'system' };
    expect(T.isRecipeVisibleTo(recipe, 'any_openid')).toBe(true);
    expect(T.isRecipeVisibleTo(recipe, null)).toBe(true);
  });

  it('用户自建菜 → 仅 _openid 匹配者可见', () => {
    const recipe = { _id: 'u1', source: 'user_created', _openid: 'oid_A' };
    expect(T.isRecipeVisibleTo(recipe, 'oid_A')).toBe(true);
    expect(T.isRecipeVisibleTo(recipe, 'oid_B')).toBe(false);
    expect(T.isRecipeVisibleTo(recipe, null)).toBe(false);
  });

  it('缺 source 字段的历史菜 → 不可见（保守）', () => {
    const legacy = { _id: 'legacy1', _openid: 'oid_A' };
    expect(T.isRecipeVisibleTo(legacy, 'oid_A')).toBe(false);
  });

  it('null / undefined → false', () => {
    expect(T.isRecipeVisibleTo(null, 'oid_A')).toBe(false);
    expect(T.isRecipeVisibleTo(undefined, 'oid_A')).toBe(false);
  });
});