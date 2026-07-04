---
name: safehut-cookery
description: SafeHut 项目对 ai-image-prompts-skill 的场景化约束。覆盖菜品封面、步骤插图、分享卡三类真实用例的 prompt 选型与风格基调。仅在用户明确要求"给菜配图/生成分享图"或菜谱 image 字段缺失时触发，不主动污染菜谱页。
---

# SafeHut × ai-image-prompts-skill 场景化约束

> 本文件是 **上层收口**，不改 `ai-image-prompts-skill/SKILL.md` 的逻辑；上游 `pnpm run sync` 升级时也不会覆盖本文件。
> 使用顺序：先按 `ai-image-prompts-skill/SKILL.md` 的标准流程读 `references/manifest.json`、匹配分类、返回候选；**再用本文件约束选型与风格**。

## 1. 何时触发（避免过度工程）

| 触发 | 处理 |
|------|------|
| 用户明确说"给这道菜配张图""生成分享卡""画一个步骤" | ✅ 走本 skill |
| 菜谱记录里 `image` 字段缺失，需要补一张 | ✅ 走本 skill（标 P2） |
| 用户只是打开菜谱页、看步骤 | ❌ 不主动配图；用现有 `miniprogram/images/recipes/*.jpg` 兜底 |
| 群分享、朋友圈分享 | ✅ 走"分享卡"场景 |
| MVP 早期还没人提需求 | ❌ 不主动启用 |

依据：`AGENTS.md` 第一部分第七条（MVP 范围禁止擅自添加）与第八条（产品边界优先）。

## 2. SafeHut 三个真实场景

### 2.1 菜品封面（替换 / 补充 `recipes/*.jpg`）

- **入库位置**：`miniprogram/images/recipes/<菜名>.jpg` 或云存储 `recipes/<菜名>.jpg`
- **首选分类**：`product-marketing.json`（食品类目）→ `social-media-post.json`（家常菜晒图）
- **风格关键词（必带）**：自然光、家常、写实、暖色调、俯拍或 45° 角、蒸汽感、家用瓷盘、餐布背景
- **构图**：主体居中、留白 15–20% 给文案；横版 4:3 或 1:1（适配详情页 banner 与首页卡片）
- **禁用**：卡通/Q 版/赛博朋克/霓虹/3D 渲染/西方摆盘（与现有 20 张图基调冲突）
- **尺寸建议**：1024×1024（详情页用），微信云存储免费额度内

### 2.2 步骤插图（菜谱详情页分步配图）

- **首选分类**：`infographic-edu-visual.json` → `comic-storyboard.json`
- **风格关键词**：极简、扁平、线条插画、明亮背景、单色或双色（与 SafeHut 浅色调一致）、顶部视角或侧面视角
- **构图**：单步单一动作、食材/锅/铲清晰可辨、不要人物特写（避免脸）
- **尺寸建议**：800×800 方形，方便 6 步网格排版
- **数量约束**：每道菜 ≤ 6 张，对应 `AGENTS.md` 3.3「步骤 ≤ 6 步」
- **文案规范**：不出现在图里——步骤文字用 WXML 渲染，避免 AI 模型生成错别字

### 2.3 分享卡（朋友圈 / 群分享成品图）

- **首选分类**：`poster-flyer.json` → `social-media-post.json`
- **风格关键词**：成品俯拍、暖光、家常氛围、底部留白 30% 给 SafeHut logo + 菜名
- **构图**：成品满铺 + 顶部 SafeHut 角标 + 底部"今晚做的：[菜名] · SafeHut"标语
- **尺寸建议**：1080×1920（朋友圈竖图）或 1080×1080（方形）
- **品牌元素**：右上角 SafeHut logo（来自 `miniprogram/images/logo.svg` 转 PNG 后叠图），不要让模型自创 logo

## 3. 风格基调：与现有 20 张菜谱图一致

参照资产（来自 `miniprogram/images/recipes/`）：

| 维度 | 现有基调 | 在 prompt 中体现 |
|------|----------|------------------|
| 主体 | 中式家常菜实物 | Chinese home-style dish, real food photography |
| 光线 | 自然光 + 暖白 | natural daylight, warm white tone |
| 角度 | 俯拍或 45° | overhead shot or 45-degree angle |
| 背景 | 木桌 / 白瓷盘 / 餐布 | wooden table, white porcelain plate, linen napkin |
| 后期 | 微饱和高光 | slightly saturated, soft highlight |
| 文字 | 无文字（菜名由 WXML 渲染） | no text, no letters, no watermark |

## 4. 输出格式（必须）

每次给候选时**严格遵循**上游 SKILL.md「⚠️ Sample Images Are MANDATORY」：

```
菜名：<中文> / <English>
场景：<菜品封面 | 步骤插图 | 分享卡>
分类来源：<slug（如 product-marketing）>
候选 prompt：
  [英文 prompt for AI 模型]
风格参考图：<sourceMedia[0] 路径>
建议入库路径：<miniprogram/images/recipes/xxx.jpg | cloud://recipes/xxx.jpg>
推荐比例：<1:1 | 4:3 | 9:16>
```

**禁止**：
- ❌ 只给 prompt 文本、不附示例图（违反上游硬规则）
- ❌ 推荐卡通 / 霓虹 / 西方摆盘风格
- ❌ 在 prompt 里出现具体人脸、明星、品牌 logo（除 SafeHut 自己）

## 5. 安全与合规

- 涉及饮食建议的图，按 `AGENTS.md` 8.7 用"建议 / 约"，不做医疗承诺（如不写"降血压""治疗"等）
- 不暴露用户 `_openid`、家庭住址、饮食偏好等隐私到 prompt 输入
- 图片最终落库到 `recipes/` 前必须通过云函数鉴权（不能由前端直接上传）

## 6. 与上游升级的兼容性

- 上游 `pnpm run sync` 会刷新 `references/*.json` 与 `ai-image-prompts-skill/SKILL.md`
- 本文件 `safehut-cookery.md` 不在 `references/` 下，**升级时不会被覆盖**
- 当上游新增分类（如"recipe"、"food-photography"）时，回到本文件第 2 节，更新"首选分类"映射即可

---

**生效条件**：本 skill 文件夹与 `ai-image-prompts-skill/` 同级，位于 `d:\SafeHut\.cursor\skills\safehut-cookery\`。agent 调度优先级见 `AGENTS.md` 第八条。