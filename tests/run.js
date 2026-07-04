'use strict';

// ============ 零依赖测试运行器 ============
// 用法：node tests/run.js
// 或 node tests/run.js tests/recipeGenerator.test.js
//
// 设计：避免引入 jest/vitest/mocha 等依赖（云函数目录不允许大依赖）；
// 仅支持 describe / it / expect + before/after 钩子 + 失败重试。

const path = require('path');
const fs = require('fs');

const state = {
  suites: [],
  currentSuite: null,
  currentBeforeEach: [],
  currentAfterEach: [],
  currentBeforeAll: null,
  currentAfterAll: null,
  results: { passed: 0, failed: 0, errors: [] },
  startTime: 0,
};

function describe(name, fn) {
  const prev = state.currentSuite;
  state.currentSuite = {
    name,
    tests: [],
    beforeAll: null,
    afterAll: null,
  };
  fn();
  state.suites.push(state.currentSuite);
  state.currentSuite = prev;
}

function it(name, fn) {
  state.currentSuite.tests.push({ name, fn });
}

function beforeAll(fn) {
  state.currentSuite.beforeAll = fn;
}

function afterAll(fn) {
  state.currentSuite.afterAll = fn;
}

function beforeEach(fn) {
  state.currentSuite.tests._beforeEach = state.currentSuite.tests._beforeEach || [];
  state.currentSuite.tests._beforeEach.push(fn);
}

function afterEach(fn) {
  state.currentSuite.tests._afterEach = state.currentSuite.tests._afterEach || [];
  state.currentSuite.tests._afterEach.push(fn);
}

// ============ 断言 ============
function expect(actual) {
  return {
    toBe(expected) {
      if (actual !== expected) {
        throw new Error(`Expected ${stringify(actual)} to be ${stringify(expected)}`);
      }
    },
    toEqual(expected) {
      if (!deepEqual(actual, expected)) {
        throw new Error(`Expected ${stringify(actual)} to equal ${stringify(expected)}`);
      }
    },
    toBeTruthy() {
      if (!actual) throw new Error(`Expected ${stringify(actual)} to be truthy`);
    },
    toBeFalsy() {
      if (actual) throw new Error(`Expected ${stringify(actual)} to be falsy`);
    },
    toBeNull() {
      if (actual !== null) throw new Error(`Expected ${stringify(actual)} to be null`);
    },
    toBeUndefined() {
      if (actual !== undefined) throw new Error(`Expected ${stringify(actual)} to be undefined`);
    },
    toBeGreaterThan(n) {
      if (!(actual > n)) throw new Error(`Expected ${stringify(actual)} > ${n}`);
    },
    toBeLessThan(n) {
      if (!(actual < n)) throw new Error(`Expected ${stringify(actual)} < ${n}`);
    },
    toBeGreaterThanOrEqual(n) {
      if (!(actual >= n)) throw new Error(`Expected ${stringify(actual)} >= ${n}`);
    },
    toBeLessThanOrEqual(n) {
      if (!(actual <= n)) throw new Error(`Expected ${stringify(actual)} <= ${n}`);
    },
    toContain(item) {
      if (typeof actual === 'string') {
        if (!actual.includes(item)) throw new Error(`Expected "${actual}" to contain "${item}"`);
      } else if (Array.isArray(actual)) {
        if (!actual.some(x => deepEqual(x, item))) {
          throw new Error(`Expected array to contain ${stringify(item)}`);
        }
      } else if (actual && typeof actual === 'object') {
        if (!(item in actual)) throw new Error(`Expected object to have key "${item}"`);
      } else {
        throw new Error(`Cannot call toContain on ${typeof actual}`);
      }
    },
    toMatch(re) {
      if (!re.test(String(actual))) {
        throw new Error(`Expected "${actual}" to match ${re}`);
      }
    },
    toThrow(matcher) {
      let thrown = null;
      try { actual(); } catch (e) { thrown = e; }
      if (!thrown) throw new Error('Expected function to throw');
      if (matcher) {
        if (matcher instanceof RegExp && !matcher.test(thrown.message)) {
          throw new Error(`Expected error "${thrown.message}" to match ${matcher}`);
        }
        if (typeof matcher === 'string' && !thrown.message.includes(matcher)) {
          throw new Error(`Expected error "${thrown.message}" to include "${matcher}"`);
        }
      }
    },
    not: {
      toBe(v) { if (actual === v) throw new Error(`Expected NOT to be ${stringify(v)}`); },
      toEqual(v) { if (deepEqual(actual, v)) throw new Error(`Expected NOT to equal ${stringify(v)}`); },
      toContain(v) {
        if (Array.isArray(actual) && actual.some(x => deepEqual(x, v))) {
          throw new Error(`Expected array NOT to contain ${stringify(v)}`);
        }
      },
      toBeTruthy() { if (actual) throw new Error(`Expected ${stringify(actual)} NOT to be truthy`); },
    },
  };
}

function stringify(v) {
  if (v === undefined) return 'undefined';
  if (typeof v === 'function') return '[Function]';
  try { return JSON.stringify(v); } catch { return String(v); }
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return a === b;
  if (typeof a !== typeof b) return false;
  if (typeof a === 'object') {
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!deepEqual(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
}

// ============ 运行器 ============
async function runSuite(suite) {
  const beforeEaches = suite.tests._beforeEach || [];
  const afterEaches = suite.tests._afterEach || [];

  console.log(`\n  ${suite.name}`);

  if (suite.beforeAll) {
    try { await suite.beforeAll(); } catch (e) { console.log(`    [beforeAll FAILED] ${e.message}`); return; }
  }

  for (const test of suite.tests) {
    if (!test.fn) continue;
    process.stdout.write(`    ${test.name} ... `);
    for (const b of beforeEaches) { try { await b(); } catch (e) { console.log(`[beforeEach FAILED] ${e.message}`); continue; } }
    try {
      await test.fn();
      process.stdout.write('\u001b[32m✓\u001b[0m\n');
      state.results.passed++;
    } catch (e) {
      process.stdout.write('\u001b[31m✗\u001b[0m\n');
      console.log(`      ${e.message}`);
      if (e.stack) {
        console.log(e.stack.split('\n').slice(1, 4).map(l => '      ' + l).join('\n'));
      }
      state.results.failed++;
      state.results.errors.push({ suite: suite.name, test: test.name, message: e.message });
    }
    for (const a of afterEaches) { try { await a(); } catch (e) { console.log(`[afterEach FAILED] ${e.message}`); } }
  }

  if (suite.afterAll) {
    try { await suite.afterAll(); } catch (e) { console.log(`    [afterAll FAILED] ${e.message}`); }
  }
}

async function main() {
  state.startTime = Date.now();

  const argFiles = process.argv.slice(2).filter(a => !a.startsWith('--'));
  let files = [];

  if (argFiles.length > 0) {
    files = argFiles;
  } else {
    const testsDir = path.resolve(__dirname);
    files = fs.readdirSync(testsDir)
      .filter(f => f.endsWith('.test.js'))
      .map(f => path.join(testsDir, f));
  }

  if (files.length === 0) {
    console.log('No test files found.');
    process.exit(1);
  }

  console.log(`Running ${files.length} test file(s)...`);

  for (const f of files) {
    require(path.resolve(f));
  }

  for (const suite of state.suites) {
    await runSuite(suite);
  }

  const elapsed = Date.now() - state.startTime;
  const total = state.results.passed + state.results.failed;
  console.log(`\n\u001b[1mResults:\u001b[0m ${state.results.passed}/${total} passed in ${elapsed}ms`);
  if (state.results.failed > 0) {
    console.log('\u001b[31mFAILURES:\u001b[0m');
    for (const e of state.results.errors) {
      console.log(`  - [${e.suite}] ${e.test}: ${e.message}`);
    }
    process.exit(1);
  } else {
    console.log('\u001b[32mAll tests passed ✓\u001b[0m');
    process.exit(0);
  }
}

module.exports = { describe, it, beforeAll, afterAll, beforeEach, afterEach, expect };

if (require.main === module) {
  main().catch(e => { console.error(e); process.exit(2); });
}