'use strict';

require('./_setup');

const { describe, it, expect, beforeEach, afterEach } = require('./run');
const path = require('path');

const Module = require('module');
const origResolve = Module._resolveFilename;
const stubPath = path.resolve(__dirname, 'fixtures', 'wx-server-sdk-stub.js');

// 劫持 require('wx-server-sdk') 解析到我们的 stub
Module._resolveFilename = function (request, ...rest) {
  if (request === 'wx-server-sdk') return stubPath;
  return origResolve.call(this, request, ...rest);
};

const stub = require(stubPath);
const seedDataPath = path.resolve(__dirname, '..', 'cloudfunctions', 'seedData', 'index.js');
const seedDataMain = require(seedDataPath).main;

// ============ 各类 mock db 工厂 ============
function makeMockDb({ existing = [] } = {}) {
  const ops = {
    added: [],
    updated: [],
    removed: [],
    wheres: [],
  };
  const collection = (name) => {
    const obj = {
      where(filter) {
        ops.wheres.push({ name, filter });
        return {
          limit: () => ({
            get: async () => ({ data: existing }),
          }),
          get: async () => ({ data: existing }),
        };
      },
      doc(id) {
        return {
          update: async ({ data }) => {
            ops.updated.push({ id, data });
            return { updated: 1 };
          },
          remove: async () => {
            ops.removed.push({ id });
            return { removed: 1 };
          },
        };
      },
      add: async ({ data }) => {
        ops.added.push(data);
        return { _id: 'new_' + ops.added.length };
      },
      limit: () => ({ get: async () => ({ data: existing }) }),
      get: async () => ({ data: existing }),
    };
    return obj;
  };
  return {
    db: { collection },
    ops,
  };
}

describe('seedData / 幂等与系统标签', () => {
  beforeEach(() => {
    // 清理状态：每次测试前清掉 active db
    stub.__clearActiveDb();
  });
  afterEach(() => {
    stub.__clearActiveDb();
  });

  it('空数据库 → 全部 add，全部带 source=system + _version=4', async () => {
    const m = makeMockDb({ existing: [] });
    stub.__setActiveDb(m.db);
    const res = await seedDataMain({});
    expect(res.success).toBe(true);
    expect(res.stats.added).toBeGreaterThan(0);
    expect(res.stats.updated).toBe(0);
    expect(res.stats.skipped).toBe(0);
    // 所有 add 的菜都必须带 source='system'
    const allHaveSource = m.ops.added.every(r => r.source === 'system');
    expect(allHaveSource).toBe(true);
    // 所有菜都带 _version=4
    const allHaveVersion = m.ops.added.every(r => r._version === 4);
    expect(allHaveVersion).toBe(true);
  });

  it('幂等：第二次运行全是 skipped', async () => {
    // 先跑一次，拿到 25 道菜的清单
    const m1 = makeMockDb({ existing: [] });
    stub.__setActiveDb(m1.db);
    await seedDataMain({});
    const existingRecipes = m1.ops.added.map((r, idx) => ({
      _id: 'ex_' + idx,
      name: r.name,
      source: 'system',
      _version: 4,
    }));
    // 模拟"数据库里已经有这 25 道"
    const m2 = makeMockDb({ existing: existingRecipes });
    stub.__setActiveDb(m2.db);
    const res = await seedDataMain({});
    expect(res.success).toBe(true);
    expect(res.stats.added).toBe(0);
    expect(res.stats.updated).toBe(0);
    expect(res.stats.skipped).toBe(25);
    expect(m2.ops.added.length).toBe(0);
  });

  it('旧版数据（_version=3）→ 自动 update 到 v4', async () => {
    const oldRecipes = [
      { _id: 'old1', name: '番茄炒蛋', source: 'system', _version: 3 },
      { _id: 'old2', name: '蒜蓉西兰花', source: 'system', _version: 3 },
    ];
    const m = makeMockDb({ existing: oldRecipes });
    stub.__setActiveDb(m.db);
    const res = await seedDataMain({});
    expect(res.success).toBe(true);
    // 至少有 2 条 update
    const updatedNames = m.ops.updated.map(u => u.data.name);
    expect(updatedNames).toContain('番茄炒蛋');
    expect(updatedNames).toContain('蒜蓉西兰花');
  });

  it('force=true → 已存在的也会被 update 而非跳过', async () => {
    const existing = [
      { _id: 'ex1', name: '番茄炒蛋', source: 'system', _version: 4 },
    ];
    const m = makeMockDb({ existing });
    stub.__setActiveDb(m.db);
    const res = await seedDataMain({ force: true });
    expect(res.success).toBe(true);
    expect(res.stats.updated).toBeGreaterThanOrEqual(1);
    // force 时已存在应走 update，不应 add
    const addedNames = m.ops.added.map(a => a.name);
    expect(addedNames).not.toContain('番茄炒蛋');
  });

  it('幂等统计正确：added + updated + skipped === recipes.length', async () => {
    const m = makeMockDb({ existing: [] });
    stub.__setActiveDb(m.db);
    const res = await seedDataMain({});
    expect(res.success).toBe(true);
    const sum = res.stats.added + res.stats.updated + res.stats.skipped;
    expect(sum).toBe(res.stats.total);
    expect(sum).toBeGreaterThan(20);  // 至少 25 道（避免误删）
  });

  it('add 的菜 imageUrl 永远是 cloud:// 协议', async () => {
    const m = makeMockDb({ existing: [] });
    stub.__setActiveDb(m.db);
    await seedDataMain({});
    const allCloudUrls = m.ops.added.every(r => /^cloud:\/\//.test(r.imageUrl));
    expect(allCloudUrls).toBe(true);
  });
});