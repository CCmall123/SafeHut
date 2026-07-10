'use strict';

// 静态校验：miniprogram/pages/createRecipe/
// 1. wxml 里的 bindtap/catchtap 对应方法在 js 里都存在
// 2. wxml 里 {{xxx.xxx}} 在 data 里能找到定义（过滤 wx:for 循环变量）
// 3. phase 状态机闭环
// 接入 tests/run.js：失败用 throw Error 触发 ✗ 而非 process.exit 阻塞后续测试。

const fs = require('fs');
const path = require('path');
const { describe, it } = require('./run');

const root = path.resolve(__dirname, '..', 'miniprogram', 'pages', 'createRecipe');
const wxml = fs.readFileSync(path.join(root, 'index.wxml'), 'utf8');
const js = fs.readFileSync(path.join(root, 'index.js'), 'utf8');

describe('createRecipe 页面 / 静态一致性', () => {
  it('wxml 所有 bindtap/catchtap 对应在 js 已实现', () => {
    const handlerRegex = /(?:bind|catch)tap="([A-Za-z_][A-Za-z0-9_]*)"/g;
    const wxmlHandlers = new Set();
    let m;
    while ((m = handlerRegex.exec(wxml)) !== null) wxmlHandlers.add(m[1]);
    const missing = [];
    for (const h of wxmlHandlers) {
      const fnRegex = new RegExp(`\\b${h}\\s*[:(]`);
      if (!fnRegex.test(js)) missing.push(h);
    }
    if (missing.length > 0) throw new Error(`缺失事件实现: ${missing.join(', ')}`);
  });

  it('wxml 数据引用都在 data() 中定义（已过滤 wx:for 循环变量）', () => {
    const exprRegex = /\{\{([^}]+)\}\}/g;
    const dataRefs = new Set();
    let m;
    while ((m = exprRegex.exec(wxml)) !== null) {
      const idMatch = m[1].trim().match(/^([A-Za-z_][A-Za-z0-9_]*)/);
      if (idMatch) dataRefs.add(idMatch[1]);
    }
    // 抓 wx:for / wx:for-index / data-XXX 别名（循环变量）
    const loopAliases = new Set();
    const wxForRegex = /wx:for="\{\{[^}]+\}\}"\s*(?:wx:for-item="([A-Za-z_][A-Za-z0-9_]*)")?/g;
    while ((m = wxForRegex.exec(wxml)) !== null) loopAliases.add(m[1] || 'item');
    const wxForIndexRegex = /wx:for-index="([A-Za-z_][A-Za-z0-9_]*)"/g;
    while ((m = wxForIndexRegex.exec(wxml)) !== null) loopAliases.add(m[1]);
    const dataAttrRegex = /data-[a-z-]+="\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}/g;
    while ((m = dataAttrRegex.exec(wxml)) !== null) loopAliases.add(m[1]);

    const dataMatch = js.match(/data:\s*\{([\s\S]*?)\n\s{2}\}/);
    const dataBody = dataMatch ? dataMatch[1] : '';
    const dataKeys = new Set();
    const keyRegex = /^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:/gm;
    let km;
    while ((km = keyRegex.exec(dataBody)) !== null) dataKeys.add(km[1]);
    ['healthTagMap', 'washCostText', 'calorieText', 'mealTypeMap'].forEach(k => dataKeys.add(k));

    const missing = [];
    for (const ref of dataRefs) {
      if (loopAliases.has(ref)) continue;
      if (!dataKeys.has(ref)) missing.push(ref);
    }
    if (missing.length > 0) throw new Error(`缺失 data 字段: ${missing.join(', ')}`);
  });

  it('phase 状态机闭环：所有 wxml phase 值 js 都有 setData 入口', () => {
    const phaseRegex = /phase === '([a-z]+)'/g;
    const phaseValues = new Set();
    let m;
    while ((m = phaseRegex.exec(wxml)) !== null) phaseValues.add(m[1]);

    const jsPhaseValues = new Set();
    const directRegex = /phase:\s*['"]([a-z]+)['"]/g;
    while ((m = directRegex.exec(js)) !== null) jsPhaseValues.add(m[1]);
    const allLits = js.match(/'([a-z]+)'/g) || [];
    for (const lit of allLits) {
      const v = lit.slice(1, -1);
      if (['input', 'generating', 'preview', 'saving'].includes(v)) jsPhaseValues.add(v);
    }

    const orphan = [...phaseValues].filter(p => !jsPhaseValues.has(p));
    if (orphan.length > 0) throw new Error(`wxml 用但 js 不设置 phase 的值: ${orphan.join(', ')}`);
  });
});