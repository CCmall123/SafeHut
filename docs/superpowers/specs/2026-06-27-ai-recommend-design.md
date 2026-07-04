# SafeHut 大模型智能推荐功能 - 设计文档

> **日期**：2026-06-27
> **状态**：设计中
> **优先级**：MVP 增强功能

---

## 一、目标

在 SafeHut 首页「开始推荐」按钮触发后，**优先调用大模型**根据用户的冰箱食材、忌口、偏好、人数从菜谱中智能推荐 1 主推 + 2 备选，并生成个性化推荐理由。当 AI 调用失败（超时、配额、网络）时，**自动降级**到现有规则引擎，保证用户始终能拿到结果。

---

## 二、为什么需要大模型

现有 `recommendMeal` 是纯规则引擎：
- 食材匹配度排序 + 健康目标/口味/忌口加分 + 近 3 天降权
- 推荐理由是模板拼接（如 "缺「X」等 N 种"）

痛点：
1. 不会"理解"语义（如冰箱有「番茄、鸡蛋、葱」能联想到「番茄炒蛋」）
2. 推荐理由生硬，缺少烹饪场景化说明
3. 食材覆盖度低的菜直接被过滤，浪费了"差一点就够"的菜

大模型能做的：
1. **智能匹配**：根据食材组合判断"能做什么菜"
2. **场景化推荐理由**：解释为什么推荐这道菜
3. **缺料建议**：告诉用户"差 X Y 就能做"
4. **个性化表达**：结合人数/口味生成更有温度的话术

---

## 三、架构设计

### 3.1 整体流程

```
首页点击「开始推荐」
    ↓
前端调用 mealFunctions.recommendMeal
    ↓
云函数：
  1. 读取用户档案（忌口/偏好/厨具）、冰箱、近期记录、菜谱池
  2. 粗筛：基于规则的硬过滤（耗时/忌口）→ 候选菜 ≤ 30 道
  3. 调大模型 API，传入候选菜 + 用户画像 → AI 返回 Top3 + 理由
  4. 若 AI 调用成功 → 返回 AI 结果
  5. 若 AI 调用失败（超时/配额/网络） → 降级到现有规则评分排序
    ↓
前端渲染：1 主推 + 2 备选 + 推荐理由 + 缺料提示
```

### 3.2 模块拆分

| 模块 | 位置 | 职责 |
|------|------|------|
| AI 推荐云函数 | `cloudfunctions/mealFunctions/index.js` | 新增 `recommendWithAI` 类型 + AI 调用逻辑 |
| AI 调用封装 | `cloudfunctions/mealFunctions/aiRecommender.js` | 封装第三方 HTTP 调用、超时控制、错误处理 |
| 前端调用 | `miniprogram/pages/home/index.js` | 已有 `doRecommend` 复用，无前端改动 |

### 3.3 失败兜底策略

| 失败场景 | 表现 | 兜底动作 |
|----------|------|----------|
| API Key 未配置 | 环境变量缺失 | 走规则兜底 + 提示「AI 推荐暂不可用」 |
| 调用超时（> 6 秒） | 超时异常 | 走规则兜底，不阻塞用户 |
| 返回非 JSON / 字段缺失 | 解析失败 | 走规则兜底 |
| 配额耗尽 | 401/429 | 走规则兜底 |
| AI 返回的 recipeId 不在候选池 | 数据异常 | 过滤后用规则结果填充 |

**核心原则**：任何 AI 异常都不能让用户看到错误页，必须能拿到推荐结果。

---

## 四、数据契约

### 4.1 大模型 Prompt 设计

**输入（云函数构造）**：

```
你是「食安小栈」的智能菜谱推荐助手。请根据以下信息，从候选菜谱中选出最适合的 3 道菜（1 主推 + 2 备选）。

【用户信息】
- 用餐人数：{servings} 人
- 餐次：{mealType}（早餐/午餐/晚餐）
- 健康目标：{healthGoal}（轻食/均衡/饱腹/增肌）
- 口味偏好：{tastes}（如 微辣、重口）
- 忌口：{allergies}（如 海鲜、牛肉）
- 可用厨具：{tools}（如 炒锅、电饭煲）
- 冰箱现有食材（{fridgeCount} 种）：{ingredientList}
- 临期食材（需优先用掉）：{expiringList}
- 近 3 天已做过（建议降权）：{recentNames}

【候选菜谱】（共 {candidateCount} 道）
{JSON 数组，每道菜包含 _id, name, ingredients[{name, amount, unit}], 
 mealType, tasteTags, healthTags, prepMinutes, cookMinutes, difficulty, servings, tools}

【输出要求】（严格 JSON，不要任何额外文字）
{
  "primary": {
    "recipeId": "<候选菜 _id>",
    "reason": "≤40 字中文推荐理由，说明为什么适合",
    "highlights": ["亮点1", "亮点2"]
  },
  "alternatives": [
    { "recipeId": "...", "reason": "..." },
    { "recipeId": "...", "reason": "..." }
  ]
}

【约束】
- 必须从候选菜 _id 中选择，不要自创
- 理由要结合冰箱食材、人数、口味，不要套话
- 如果临期食材在某道菜里用到，必须优先推荐
- 忌口食材出现在菜里的，必须排除
```

**输出（AI 返回）**：JSON 对象，见上。

### 4.2 云函数返回结构

复用现有 `recommendMeal` 返回结构，保持前端无改动：

```javascript
{
  success: true,
  data: {
    fridgeCount: 8,
    matchedCount: 5,
    aiPowered: true,        // 新增：标记是否 AI 推荐
    primary: {
      recipeId, name,
      reason,                // AI 生成的个性化理由
      highlights,            // 新增：亮点数组（最多 2 个）
      coverage, matchedCount, totalCount, missingIngredients,
      totalMinutes, difficultyText, mainTool
    },
    alternatives: [...]
  }
}
```

---

## 五、技术实现要点

### 5.1 API Key 配置

- 在云开发控制台 → 云函数 `mealFunctions` → 配置 → 环境变量
- 变量名：`LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL`
- 默认值占位（无 Key 时降级到规则，不报错）

### 5.2 HTTP 调用

云函数使用 `wx-server-sdk` 内置的 `cloud.cloudRequest` 或 Node 内置 `https` 模块调用第三方 API。

- **超时控制**：`AbortController` + 12 秒超时
- **重试**：不重试（用户已在等，直接降级更快）
- **流式**：不用（避免云函数超时）

> **超时时间说明**：DeepSeek 复杂 JSON 输出实测 3-8 秒，留 12 秒余量；超过则视为失败，走规则兜底，不阻塞用户。

### 5.3 前端 UX 配合

- 按钮 loading 状态由 `isLoading` 控制（已有）
- 加载文案建议「AI 正在为您挑选...」（可选优化）

**超时与 UX 平衡**：
- AI 成功：~5 秒，体验顺滑
- AI 超时：12 秒降级，加载文案缓解等待焦虑
- 始终不会让用户看到错误页

### 5.3 安全与成本

- API Key 仅在云函数环境变量，不入前端代码
- 单次请求 prompt 控制在 ~3K tokens（候选菜精简字段）
- 不存储 AI 推荐结果（无持久化成本）

### 5.4 兜底复用

- 现有规则评分函数重构为 `scoreByRules(candidates, context)`，返回排序后的列表
- AI 失败时直接调用此函数

---

## 六、文件变更清单

| 文件 | 变更 |
|------|------|
| `cloudfunctions/mealFunctions/index.js` | 重构 `recommendMeal`：粗筛 → AI 调用 → 兜底 |
| `cloudfunctions/mealFunctions/aiRecommender.js` | **新增**：AI 调用封装、Prompt 构造、响应解析 |
| `cloudfunctions/mealFunctions/package.json` | 无需新依赖（用 Node 内置 https） |

**前端无改动**。`pages/home/index.js` 已有 `doRecommend` 调用 `recommendMeal`，保持不变。

---

## 七、验证方式

1. **正常路径**：云函数配置了 API Key → 首页点击「开始推荐」→ 看到 AI 生成的个性化理由（与规则模板明显不同）
2. **兜底路径**：删除环境变量 → 再次点击 → 看到原有规则结果（reason 是 "缺 X 等 N 种" 模板）
3. **超时路径**：网络断开 → 6 秒内降级，不卡住用户
4. **数据校验**：故意让 AI 返回非法 _id → 云函数过滤后用规则结果补充

---

## 八、不做什么（YAGNI）

- ❌ 不做"多轮对话"（点一次推一次）
- ❌ 不做"用户反馈学习"（点赞点踩）
- ❌ 不做"流式打字效果"（云函数不支持流式响应）
- ❌ 不做"AI 营养分析"
- ❌ 不做"自定义 Prompt"（用户不可编辑）
- ❌ 不做"AI 生成新菜谱"（只从候选中选）
- ❌ 不做"AI 替换图片/标题文案"（只生成 reason）