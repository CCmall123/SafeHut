# SafeHut Agent 宪法

> **效力**：本文件是 SafeHut 仓库内所有 AI Agent 与人类协作者的 **唯一最高编程准则**。  
> **结构**：第一部分规定产品边界与 Agent 协作行为；第二部分为云开发小程序完整技术编码规范。  
> **优先级**：本文件 > 微信官方最新文档 > 单次对话临时指令。若临时指令与本文件冲突，Agent 必须拒绝执行并说明原因。  
> **目标**：确保每一次编码都服务于正确的产品方向，并严格符合微信云开发小程序技术边界。

---

# 第一部分：Agent 产品与协作宪法

## 第一条：项目身份

SafeHut 是一款 **微信小程序 + 微信云开发** 产品，不是 Web 站、不是独立后端服务、不是跨端 App。

**产品定位（不可偏离）：**

| 维度 | 规定 |
|------|------|
| 核心场景 | 用户 **自己动手做饭** |
| 用餐规模 | **暂不限制**；具体人数/份量以后续需求文档为准 |
| 核心问题 | 不知道做什么、如何快速决定、如何吃得相对健康 |
| 核心能力 | 冰箱食材 → 推荐菜谱 → 做法步骤 → 记录与轮换 |
| 非目标 | 外卖推荐、餐厅导航、多人家庭备餐、精确医疗级营养 |

任何功能、页面、数据结构的设计，必须先问：**这是否帮助「用户在家做饭并做出决定」？** 若否，不做或降级为后续版本。

---

## 第二条：技术栈总纲

Agent 必须遵守 **本文件第二部分** 的全部硬性规则。技术边界摘要：

- 前端：仅 `miniprogram/`，使用 `wx.*` 与 `wx.cloud.*`
- 后端：仅 `cloudfunctions/`，使用 `wx-server-sdk`
- 禁止：Web API、独立 Node 服务、直连外部数据库、前端存密钥

---

## 第三条：产品建模宪法

Agent 在编写业务逻辑与数据库时，必须符合以下领域模型约束。

### 3.1 核心实体

| 实体 | 用途 |
|------|------|
| 用户档案 | 健康目标、忌口、口味、可用厨具、可接受耗时 |
| 食材 | 用户冰箱内现有食材及临期状态 |
| 菜谱 | **份量明确**（具体人数以后续需求文档为准）、步骤、耗时、厨具、健康标签 |
| 做饭记录 | 日期、菜谱、满意度；用于轮换与降权 |
| 收藏 | 用户拿手菜 / 偏好菜 |

### 3.2 推荐逻辑优先级

推荐算法（云函数）必须按以下顺序过滤与排序，**不得颠倒**：

1. **能不能做**：现有食材 + 厨具 + 耗时是否满足
2. **能不能吃**：忌口、过敏过滤
3. **要不要先用**：临期食材优先
4. **健不健康**：匹配用户健康目标（轻食 / 正常 / 饱腹等）
5. **腻不腻**：近 3 天做过的菜降权
6. **怎么决策**：输出 1 主推 + 2 备选，或供转盘随机

### 3.3 菜谱内容标准

每道入库或新增的菜谱必须满足：

- **份量明确**，用量具体（如「鸡蛋 2 个」而非「鸡蛋适量」）；默认几人份由后续需求文档确定，当前实现不强制单人餐
- 步骤 **≤ 6 步**，每步可独立执行
- 标注：准备时间、烹饪时间、所需厨具、洗碗成本（少/中）
- 标注：健康标签（如高蛋白、少油、高纤维）及大致热量档位
- 优先常见家庭厨具：炒锅、电饭煲、微波炉

### 3.4 页面结构原则

- 第一版保持 **少页面、短路径**：首页决策 → 冰箱 → 菜谱详情 → 我的
- 首页必须能 **一键完成核心任务**（「今晚做啥」）
- 不为未确认需求预先搭建复杂分包或过度抽象

---

## 第四条：编码行为准则

Agent 每次动手写代码前，必须完成以下思考（可内化，但结论必须体现在实现中）：

1. **读先于写**：阅读相关现有文件，匹配命名、结构与风格
2. **最小 diff**：只改完成任务所需的代码，不顺手重构无关模块
3. **不过度工程**：不提前抽象「可能用到」的层；三处以下重复可暂不抽函数
4. **自解释代码**：仅对非显而易见的业务规则写简短注释
5. **不写无效测试**：除非用户要求或覆盖关键云函数逻辑

编码细节（页面、云函数、数据库、命名、部署等）以 **第二部分** 及文末 **附录自检清单** 为准。

---

## 第五条：Git 与交付

- **禁止** Agent 主动 `git commit` / `git push`，除非用户明确要求
- **禁止** 提交 `.env`、密钥、`node_modules/` 及含敏感信息的私有配置
- 完成任务后向用户说明：改了哪些文件、是否需要部署云函数、是否需在控制台改数据库规则

### 5.1 完成定义（Definition of Done）

一项编程任务仅在下述条件满足时视为完成：

1. 代码位于合法目录，符合本宪法第一部分与第二部分
2. 新增页面/函数/集合已完成第二部分及附录 Checklist
3. 无明显语法错误，不引入未使用依赖
4. 核心路径可说明如何手动验证（如：打开首页 → 点击一键推荐 → 看到菜谱）
5. 未请求的内容不擅自扩展（不加无关页面、不加未讨论过的支付/社交能力）

---

## 第六条：Agent 交互规范

Agent 与用户协作时必须：

1. **用中文回复**（除非用户指定其他语言）
2. 需求模糊时，优先基于已确认的产品边界做合理默认，并简要说明假设
3. 发现需求与本宪法冲突时，**先指出冲突再提供合规替代方案**
4. 不编造不存在的 API、微信政策或项目文件；不确定时先读代码或查官方文档
5. 不在未请求时创建大量文档；`AGENTS.md` 为已授权的长期唯一准则文档

---

## 第七条：推荐系统 MVP 范围（当前阶段）

在 MVP 阶段，Agent **只应实现** 以下能力，其他功能需用户明确批准后再做：

| 模块 | 范围 |
|------|------|
| 用户档案 | 健康目标、忌口、厨具、耗时偏好 |
| 我的冰箱 | 常见食材勾选 + 临期标记 |
| 首页决策 | 一键推荐（1+2）+ 转盘选菜 |
| 菜谱详情 | 步骤、耗时、份量、健康说明、缺料提示 |
| 记录 | 做饭记录 + 收藏 |
| 数据 | 云数据库存储 + 云函数推荐逻辑 |

**MVP 阶段禁止擅自添加**：社交分享、支付、复杂 AI 对话、地图 LBS、第三方外卖 API、订阅消息（除非用户点名）。

---

## 第八条：规范冲突处理

当规范来源不一致时，按以下顺序适用：

1. **本文件 `AGENTS.md` 第一部分**（产品边界优先）
2. **本文件 `AGENTS.md` 第二部分**（技术实现）
3. **微信官方最新文档**
4. **用户在当前会话中的明确指令**（不得违背第一、二部分的硬性条款）

若官方文档更新导致本文件失效，Agent 应遵循官方文档，并建议用户同步更新 `AGENTS.md`。

---

## 第九条：修订

- 产品方向、技术栈、MVP 范围发生变更时，**必须先更新本宪法**，再实施代码变更。
- 本文件最后更新：**2026-06-21**

---

# 第二部分：云开发小程序编码规范

> **适用范围**：本仓库内所有小程序前端、云函数、云数据库、云存储及相关配置的新增与修改。  
> **强制级别**：后续所有编码（含 AI 辅助编码）必须遵守；与第一部分产品边界冲突时以第一部分为准，其余条款均为硬性约束。

---

## 1. 项目定位

本项目为 **微信小程序 + 微信云开发**，不是普通 Web 应用，也不是独立 Node 后端项目。

| 能力 | 实现方式 | 禁止替代方案 |
|------|----------|--------------|
| 用户身份 | 云开发自动注入 `openid` / `unionid` | 自建 JWT、Cookie Session |
| 后端逻辑 | 云函数（`cloudfunctions/`） | Express/Koa、独立服务器 |
| 数据持久化 | 云数据库（文档型 NoSQL） | MySQL、MongoDB 直连 |
| 文件存储 | 云存储（`wx.cloud.uploadFile` 等） | 自建 OSS/COS 直传（除非经云函数代理且有必要） |
| 网络请求 | `wx.*` API、`wx.cloud.*` | `fetch`、`axios`、`XMLHttpRequest` |

---

## 2. 目录结构（不可擅自变更根路径）

```
SafeHut/
├── miniprogram/          # 小程序前端（唯一前端根目录）
│   ├── app.js            # 全局入口，云开发 init
│   ├── app.json          # 全局页面/窗口配置
│   ├── app.wxss
│   ├── pages/            # 页面，每页一个目录
│   ├── components/       # 自定义组件
│   ├── images/           # 静态图片
│   └── envList.js        # 环境列表（如有）
├── cloudfunctions/       # 云函数根目录（与 project.config.json 一致）
│   └── <函数名>/
│       ├── index.js      # 入口，exports.main
│       ├── package.json
│       └── config.json   # 云调用/OpenAPI 权限（按需）
├── project.config.json   # 微信开发者工具项目配置
├── AGENTS.md             # 本宪法（唯一准则）
└── docs/                 # 其他文档
```

**硬性规则：**

- `miniprogramRoot` 必须为 `miniprogram/`，`cloudfunctionRoot` 必须为 `cloudfunctions/`。
- 不得在仓库根目录或 `miniprogram/` 外编写可被小程序引用的业务代码。
- 每个云函数独立目录、独立 `package.json`；禁止把云函数代码放进 `miniprogram/`。
- 新增页面必须在 `app.json` 的 `pages` 数组中注册（或使用分包时在对应 `subPackages` 中注册）。

---

## 3. 环境与初始化

### 3.1 云环境 ID

- 在 `miniprogram/app.js` 的 `globalData.env` 中配置云环境 ID（勿提交真实生产 ID 到公开仓库时可改用本地覆盖，但逻辑上必须配置）。
- 小程序端 `wx.cloud.init({ env })` 在 `App.onLaunch` 中 **只初始化一次**。
- 云函数端必须使用：

```javascript
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
```

**禁止**在云函数中硬编码具体环境 ID（除非有明确的多环境迁移脚本且文档说明）。

### 3.2 基础库

- 使用云能力要求基础库 **≥ 2.2.3**；项目当前 `libVersion` 以 `project.config.json` 为准。
- 新增 API 前须确认[基础库版本支持](https://developers.weixin.qq.com/miniprogram/dev/framework/compatibility.html)。

### 3.3 环境检查

- 调用 `wx.cloud.*` 或 `wx.cloud.callFunction` 前，应确保 `app.globalData.env` 已配置（可参考现有 `pages/index` 的校验逻辑）。
- 捕获 `Environment not found`、`FunctionName parameter could not be found` 等错误并给出可操作的提示，而非静默失败。

---

## 4. 小程序前端规范

### 4.1 技术约束

| 允许 | 禁止 |
|------|------|
| WXML / WXSS / JS / JSON 四件套 | Vue、React、TSX、HTML 页面 |
| `Page()`、`Component()`、`App()` | 浏览器 DOM API（`document`、`window`） |
| `wx.*`、`wx.cloud.*` | Node.js 模块（`fs`、`path`、`crypto` 等） |
| `require` 引用项目内 `.js` | `import npm 包`（除非已走「工具 → 构建 npm」且生成 `miniprogram_npm`） |
| `setData` 更新视图 | 直接修改 `this.data` 后指望视图刷新 |
| `rpx` 为主要尺寸单位 | 大量依赖 `px` 做移动端布局 |

### 4.2 页面与组件

- **页面路径**：`miniprogram/pages/<name>/index.{js,json,wxml,wxss}`。
- **组件路径**：`miniprogram/components/<name>/index.{js,json,wxml,wxss}`。
- 组件在页面的 `.json` 中通过 `usingComponents` 声明，禁止全局污染未使用的组件。
- 优先使用 **自定义组件** 复用 UI；单文件逻辑过长（>300 行）应拆分。
- 项目已启用 `"lazyCodeLoading": "requiredComponents"`，新增组件与页面需兼容按需注入。

### 4.3 路由与导航

- 使用 `wx.navigateTo`、`wx.redirectTo`、`wx.switchTab`、`wx.reLaunch`；路径以 `/pages/...` 或相对路径形式，与 `app.json` 一致。
- 禁止跳转至未注册的页面路径。
- 页面间传参使用 URL query 或全局 `App.globalData` / 缓存；大对象勿塞满 query。

### 4.4 数据与状态

- 页面级状态放 `data`，通过 `setData` 更新；注意 `setData` 单次数据量，避免频繁、全量刷新。
- 跨页面共享的轻量状态可放 `getApp().globalData`；敏感信息勿长期放在 globalData。
- 本地持久化使用 `wx.setStorageSync` / `wx.getStorageSync`，键名使用项目前缀（如 `safehut_`）避免冲突。

### 4.5 调用云能力（前端）

**云函数调用：**

```javascript
wx.cloud.callFunction({
  name: 'quickstartFunctions', // 与 cloudfunctions 下目录名一致
  data: { type: 'someAction', /* 业务字段 */ },
}).then(res => {
  // 统一约定：业务成功看 res.result.success
}).catch(err => {
  // 必须处理失败，wx.hideLoading 与提示配套
});
```

**云数据库（前端直连时）：**

```javascript
const db = wx.cloud.database();
db.collection('collectionName').where({ /* 条件 */ }).get();
```

**云存储：**

```javascript
wx.cloud.uploadFile({ cloudPath: 'dir/file.ext', filePath: tempPath });
wx.cloud.downloadFile({ fileID });
wx.cloud.deleteFile({ fileList: [fileID] });
```

**规则：**

- 前端直连数据库时，必须配合 **数据库安全规则**（见第 6 节）；敏感写操作优先放云函数。
- `cloudPath` 使用有意义的路径前缀（如 `avatars/`、`reports/`），避免全部堆在根目录。
- 所有异步操作需有 `loading`、错误提示、`finally` 或对称的 `hideLoading`。

### 4.6 样式与 UI

- 全局样式放 `app.wxss`；页面/组件样式写各自 `.wxss`，使用类选择器，避免滥用 ID 选择器。
- 适配安全区时使用 `env(safe-area-inset-*)` 等平台约定，勿假设固定机型。
- 图片优先本地 `images/`，或使用云存储 `fileID` / https 合法域名；外链须在小程序后台配置 **downloadFile 合法域名**。

### 4.7 代码风格（前端）

- 缩进：**2 空格**（与 `project.config.json` → `editorSetting.tabSize` 一致）。
- 引号：与现有文件保持一致，字符串优先单引号。
- 模块导出：使用 `module.exports` / `require`（与现有代码一致）。
- 勿引入与小程序无关的大型工具库；lodash 等需评估包体积，优先原生实现简单逻辑。
- 用户界面文案使用 **简体中文**；代码标识符使用英文。

---

## 5. 云函数规范

### 5.1 结构与入口

- 每个云函数目录至少包含 `index.js`、`package.json`。
- 入口格式固定：

```javascript
exports.main = async (event, context) => {
  // event 为小程序 callFunction 传入的 data
  // 返回可 JSON 序列化的对象
};
```

- 使用 `async/await` 处理异步；**必须** try/catch 或在顶层返回 `{ success: false, errMsg }` 结构，避免未捕获异常直接抛给客户端。

### 5.2 依赖

- 云函数依赖写在对应目录的 `package.json` 中；核心 SDK 为 `wx-server-sdk`（版本与现有函数保持一致或全项目统一升级）。
- 部署时使用微信开发者工具 **「上传并部署：云端安装依赖」**，禁止假设本地 `node_modules` 与云端一致。
- 禁止在云函数中使用仅浏览器可用的 API。

### 5.3 用户身份

- 在云函数内通过 `cloud.getWXContext()` 获取 `OPENID`、`APPID`、`UNIONID`。
- **禁止**信任客户端传来的 `openid` 作为身份依据；写库、鉴权必须以 `getWXContext()` 为准。

### 5.4 云调用（OpenAPI）

- 调用 `cloud.openapi.*` 前，在对应云函数的 `config.json` 中声明 `permissions.openapi`（参考 `quickstartFunctions/config.json` 的 `wxacode.get`）。
- 新增 OpenAPI 权限必须同步更新 `config.json` 并重新部署。

### 5.5 云函数职责划分

| 适合放云函数 | 适合前端直连 |
|--------------|--------------|
| 敏感字段读写、权限校验 | 公开只读、规则已严格限制的数据 |
| 多集合事务性逻辑 | 单条、规则允许的用户自有数据 |
| 调用 OpenAPI、第三方 HTTP | 简单列表展示（配合安全规则） |
| 复杂聚合、定时触发 | — |

- 新增业务类型时，推荐沿用现有 **单函数 + `event.type` 分发** 或 **按领域拆多函数** 之一，全项目保持同一风格，勿混用无规范。

### 5.6 返回格式约定

统一业务响应结构，便于前端处理：

```javascript
// 成功
return { success: true, data: { /* ... */ } };

// 失败
return { success: false, errMsg: '可读的错误说明' };
```

---

## 6. 云数据库规范

### 6.1 建模

- 集合名：**小写英文 + 下划线**，如 `user_profiles`、`recipes`、`user_fridge`、`meal_logs`。
- 每条记录为 JSON 文档；系统字段 `_id`、`_openid`（若由平台注入）勿手动伪造。
- 关联关系通过字段存储关联 id，勿假设 SQL 式 JOIN；复杂查询用聚合或在云函数中组装。

### 6.2 安全规则（强制）

- **任何新集合**必须在云开发控制台配置安全规则，禁止长期 `read: true, write: true` 全开放（开发期临时规则需 issue/文档记录到期时间）。
- 用户私有数据规则应包含类似 `"doc._openid == auth.openid"` 的约束。
- 前端直连的写操作，必须在规则中限定可写字段；敏感字段（角色、余额等）仅云函数可写。

**`recipes` 集合推荐安全规则**（按 §6.5 的 source 语义）：

```json
{
  "read": true,                                  // 所有登录用户可读（前端只读）
  "write": "doc.source == 'system' ? false : (doc._openid == auth.openid && get('database.recipes.$.source') == 'user_created')"
  // 简化版：仅允许改 user_created + 自己的菜；系统菜禁止前端写
}
```

**`user_fridge` 集合推荐安全规则**：

```json
{
  "read": "doc._openid == auth.openid",
  "write": "doc._openid == auth.openid"
}
```

**`pantry_staples` 集合推荐安全规则**：

```json
{
  "read": true,
  "write": false                                  // 仅云函数可写（通过控制台或 seedData）
}
```

### 6.3 查询与性能

- 使用 `where` 建立索引的字段过滤；避免全表 scan。
- 单次 `get` 注意默认 20 条限制，分页用 `skip/limit` 或游标；大数据量用 `aggregate`。
- 更新使用 `doc()` 或带唯一条件的 `where`，避免误改多条。

### 6.4 禁止事项

- 禁止在小程序端暴露管理员级读写能力。
- 禁止把密钥、第三方 Token 存入数据库明文字段（必要时加密且仅云函数可读）。

### 6.5 recipes 集合的 source 字段约定（系统共享菜 vs 用户自建菜）

为支持系统内置菜谱（25 道）跨账号共享、同时防止用户自建菜污染推荐池，recipes 集合使用 `source` 字段区分：

| `source` 取值 | 含义 | `_openid` | 可见性 |
|---|---|---|---|
| `'system'` | 系统菜（seedData 写入，运营可改） | 由 admin 注入 | **任意账号可见** |
| `'user_created'` | 用户自建菜（handleCommitRecipeDraft 写入） | 当前用户 | **仅 _openid 匹配者可见** |
| 缺字段（历史数据） | 旧版 admin 菜，可能需要升级 | — | 暂不返回给客户端；seedData 启动时启发式升级 |

**强制约束：**

- 所有读到 recipes 的云函数必须使用 `loadVisibleRecipes(openid)` helper（见 `mealFunctions/index.js`），禁止直接 `db.collection('recipes').where({})` 全量拉取（会泄漏他人隐私）。
- getRecipe/getWheelPool 单条 / 多条路径必须用 `isRecipeVisibleTo(recipe, openid)` 校验后再返回。
- 前端不应假定"能看到的所有菜都是公共的"——每条菜下发时应携带 `source` 字段以便 UI 标识（如「我的菜」徽章）。

### 6.6 pantry_staples 集合的语义

- **单文档** `id='default'`，所有账号共享读取。
- 写入仅限云函数 `mealFunctions`（运营改动后调用 `clearPantryCache` 触发重新缓存）。
- 客户端禁止直连写（前端只读）。
- 用户**个人**常备粮仍在 `user_fridge` 集合（按 `_openid` 隔离）；`pantry_staples` 仅作"系统默认模板"角色。

---

## 7. 云存储规范

- `cloudPath` 命名：`业务模块/用户或实体标识/文件名`，例如 `avatars/{openid}/profile.jpg`。
- 上传前校验文件类型与大小；图片压缩在上传前用 `wx.compressImage` 等处理。
- 删除文件时同步删除数据库中的 `fileID` 引用，避免孤儿文件。
- 访问权限依赖存储安全规则；私密文件勿设公有读。

---

## 8. 安全与合规

1. **密钥**：AppSecret、API Key 仅允许出现在云函数环境变量或云函数内存中，**禁止**写入 `miniprogram/` 下任何文件或 `project.config.json`。
2. **AppID**：`project.config.json` 中的 appid 为项目配置，勿硬编码到其他业务逻辑多处散落。
3. **输入校验**：云函数对所有 `event` 字段做类型与范围校验，防注入与越权。
4. **最小权限**：云函数 `config.json`、数据库规则、存储规则均按最小权限配置。
5. **日志**：生产环境 `console.log` 勿输出用户隐私；错误日志脱敏。
6. **HTTPS**：外链资源必须为 https，且域名已在小程序后台配置。
7. **健康文案**：涉及饮食建议时用「建议」「约」，不做医疗诊断承诺。

---

## 9. 部署与协作流程

| 步骤 | 操作 |
|------|------|
| 改云函数 | 修改 `cloudfunctions/<name>/` → 右键「上传并部署：云端安装依赖」 |
| 改数据库规则 | 云开发控制台 → 数据库 → 权限设置 |
| 改存储规则 | 云开发控制台 → 存储 → 权限设置 |
| 新增云函数 | 在 `cloudfunctions/` 建目录 + 更新 `project.config.json`（如需要）→ 部署 |
| 真机调试 | 确认已开通云开发、环境 ID 正确、基础库版本满足 |

- 提交代码前确保：小程序能编译、无语法错误、新增页面已在 `app.json` 注册。
- 不要提交 `node_modules/`、私有配置文件中的敏感信息（`project.private.config.json` 按需忽略）。

---

## 10. 命名约定

| 类型 | 约定 | 示例 |
|------|------|------|
| 页面目录 | 小写，短横线或单个单词 | `pages/user-center/` |
| 组件目录 | 小写 camelCase 或短横线 | `components/cloudTipModal/` |
| 云函数目录 | camelCase 或短横线 | `quickstartFunctions` |
| 数据库集合 | snake_case | `user_settings`、`meal_logs` |
| JS 变量/函数 | camelCase | `getOpenId`、`powerList` |
| 常量 | UPPER_SNAKE_CASE | `MAX_UPLOAD_SIZE` |
| 事件 type（云函数） | camelCase 字符串 | `'getOpenId'`、`'recommendMeal'` |

---

## 11. 新增功能检查清单（每次编码结束前自检）

- [ ] 代码是否只落在 `miniprogram/` 或 `cloudfunctions/` 规定目录内？
- [ ] 是否使用 `wx.cloud` / `wx-server-sdk`，而非 Web/Node 替代方案？
- [ ] 云环境是否在 `app.js` 正确 init，云函数是否使用 `DYNAMIC_CURRENT_ENV`？
- [ ] 新页面是否已在 `app.json`（或分包）注册？
- [ ] 新组件是否在页面 json 的 `usingComponents` 中声明？
- [ ] 涉及写库/敏感读是否走云函数或已配置安全规则？
- [ ] 云函数返回是否包含 `success` 字段，前端是否处理失败分支？
- [ ] OpenAPI 是否已写 `config.json` 并重新部署？
- [ ] 是否无密钥、无 AppSecret 泄露到前端？
- [ ] 异步 UI 是否有 loading 与错误提示？
- [ ] 缩进 2 空格、与现有文件风格一致？

---

## 12. 参考文档

- [云开发概述](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/basis/getting-started.html)
- [云函数](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/guide/functions.html)
- [云数据库](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/guide/database.html)
- [云存储](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/guide/storage.html)
- [数据库安全规则](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/guide/database/security-rules.html)
- [小程序框架](https://developers.weixin.qq.com/miniprogram/dev/framework/)

---

## 13. 文档维护

- 本文件随项目演进更新；出现与微信官方文档冲突时，**以微信官方最新文档为准**，并同步修订本文件。
- 新增全局性架构决策（如引入分包、引入 npm、多环境策略）须在本节或新章节中补充说明后再实施。

---

# 附录：Agent 快速自检（每次提交代码前）

### 产品（第一部分）

```
□ 是否仍为「自己做饭 · 帮决定」服务？
□ 菜谱是否份量明确、步骤 ≤6？
□ 推荐逻辑优先级是否正确？
□ 是否未擅自添加 MVP 范围外功能？
```

### 技术（第二部分）

```
□ 是否只使用了 wx / wx.cloud / wx-server-sdk？
□ 是否未触碰禁止技术栈？
□ 页面是否在 app.json 注册？
□ 云函数是否返回 success 结构？
□ 集合名 snake_case、安全规则是否已考虑？
□ 是否最小 diff、未过度工程？
```

### 协作

```
□ 是否未擅自 commit/push？
□ 是否说明了如何验证与是否需部署？
□ 是否用中文回复用户？
```

**Agent 宣言**：我以 SafeHut 的产品边界为边界，以微信云开发的技术边界为底线，以最小可验证增量交付为方法，不写违背本宪法的代码。
