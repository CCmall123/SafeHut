# SafeHut 测试套件

## 目标

- 验证 `createRecipe` 功能的关键路径
- 提供「试用模拟数据」脚本，无需 LLM_API_KEY 即可预览菜谱草稿
- 零依赖（不引 jest/vitest），避免污染云函数目录

## 文件结构

```
tests/
├── README.md                  # 本文件
├── run.js                     # 零依赖测试运行器（describe/it/expect）
├── _setup.js                  # 公共 setup：注入 wx-server-sdk stub
├── fixtures/
│   └── wx-server-sdk-stub.js  # 本地 stub：模拟 wx-server-sdk API
├── recipeGenerator.test.js    # parseAndValidate / sanitizeName / clampInt 等纯函数
├── commitRecipeDraft.test.js  # handleCommitRecipeDraft（mock db）
├── generateRecipeDraft.e2e.test.js  # generateRecipeDraft 端到端（mock https）
└── simulateCreateRecipe.js    # 试用模拟器（CLI）
```

## 跑测试

```bash
# 全部测试
node tests/run.js

# 单个文件
node tests/run.js tests/recipeGenerator.test.js
node tests/run.js tests/commitRecipeDraft.test.js
node tests/run.js tests/generateRecipeDraft.e2e.test.js
```

当前规模：**66 个断言，全部通过**

## 试用模拟器

```bash
# 默认场景：番茄炒蛋
node tests/simulateCreateRecipe.js

# 切换场景
node tests/simulateCreateRecipe.js --scenario=spicy    # 辣子鸡
node tests/simulateCreateRecipe.js --scenario=light    # 凉拌黄瓜

# 自定义食材
node tests/simulateCreateRecipe.js --raw='["鸡腿","干辣椒","花椒"]'
```

模拟器会输出：
1. 用户输入（input 阶段）
2. LLM 生成的草稿（preview 阶段）
3. 步骤、食材、热量的可视化
4. 提交到 recipes 集合时的完整 JSON（预览 _openid / source）
5. 8 项校验（步骤≤6、用量具体、调料标记、servings 范围等）

**不消耗 LLM_API_KEY，本地 mock deterministic 响应。**

## 改造说明

为了能跑测试，对 `cloudfunctions/mealFunctions/` 做了 3 处非破坏性改造：

### `recipeGenerator.js`
- `module.exports` 增加 `__test__` 命名空间导出内部纯函数
- **修复了一个 bug**：`httpsPost` 内部 `https.request` 后**未调用 `req.write(payload)` / `req.end()`**，导致每次 LLM 调用卡到 15s 超时。已修复。

### `index.js`
- `handleCommitRecipeDraft(event, wxContext, injectedDb)` 增加可选第三参数（`injectedDb`）用于测试注入；生产路径不变（`!injectedDb` → 用模块全局 `db`）
- 把 `db.collection / db.command` 局部替换为 `_db.collection / _db.command`
- 文件末尾增加 `Object.defineProperty(exports, '__test__', ...)` 导出 handler 与内部函数
- 该 `__test__` 属性 `enumerable: false`，**不会**出现在云函数调用入口清单里；部署到云端时只读 `exports.main`

### `cloudfunctions/mealFunctions/index.js` 主入口未改动
- `exports.main = async (event, context) => { ... }` 仍然唯一且完整

## 已知非阻断项

- `tests/fixtures/wx-server-sdk-stub.js` 仅在测试时使用，不会被部署到云端
- `_setup.js` 使用 `Module._resolveFilename` 钩子劫持 `wx-server-sdk` require
- 模拟器不支持自定义 mockLLM 响应（如需自定义，编辑 `simulateCreateRecipe.js` 内的 SCENARIOS）

## 下一步建议

- **不在云函数目录加 jest**：会增大部署包体积，且微信云函数不一定支持运行 node_modules 里的可执行文件
- 如需 IDE 集成（断点/调试），可以引入 `vitest` 但**仅在 dev 依赖**而非云函数依赖
- CI 跑测：在 GitHub Actions 用 `node tests/run.js` 即可