# 安食小栈 SafeHut

> 智能食材推荐工具，快速决策餐食，告别选择困难。
> SafeHut: Smart recipe recommender that cuts through clutter – input ingredients + taste, get quick cooking decisions.

---

## 产品定位

不知道今晚吃什么？打开 SafeHut，勾选冰箱里的食材，一键生成今日推荐。

**核心链路：** 冰箱食材 → 推荐决策 → 菜谱步骤 → 记录轮换

## 功能特性

| 模块 | 说明 |
|------|------|
| 一键推荐 | 勾选现有食材，马上告诉你做什么、怎么做 |
| 菜谱详情 | 步骤、耗时、份量、健康标签、缺料提示 |
| 我的冰箱 | 记录常用食材，支持临期提醒 |
| 收藏夹 | 保存拿手菜和偏好菜 |
| 忌口管理 | 设置过敏与饮食禁忌，推荐更精准 |
| 做饭记录 | 记录做过的菜，避免天天重复 |

## 大模型集成

系统集成 DeepSeek / OpenAI 兼容 API，提供智能增强能力：

| 模块 | 云函数 | 说明 |
|------|--------|------|
| 智能推荐 | `mealFunctions` | 规则引擎初筛 → LLM 选主推 + 备选 + 生成推荐理由 |
| 自建菜谱 | `mealFunctions` | 用户输入食材 → LLM 生成完整菜谱草稿（预览后入库） |
| 天气解读 | `mealFunctions` | LLM 解析天气数据，生成饮食建议 |
| 食材分类 | `mealFunctions` | 新食材入库时 LLM 推断类别与保质期 |

**环境变量配置（云函数控制台）：**

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `LLM_API_KEY` | — | **必填**，API Key |
| `LLM_BASE_URL` | `https://api.deepseek.com/v1` | API 地址，换 OpenAI 等填此处 |
| `LLM_MODEL` | `deepseek-chat` | 模型名称 |

LLM 不可用时（未配置 Key 或调用超时），所有模块自动降级到纯规则逻辑，服务不中断。

## 技术栈

- **前端**：微信小程序（`miniprogram/`），WXML + WXSS + JS
- **后端**：微信云开发（`cloudfunctions/`），`wx-server-sdk`
- **数据库**：云数据库（JSON 文档型 NoSQL）
- **存储**：云存储（菜谱图片、用户头像）

```
SafeHut/
├── miniprogram/          # 小程序前端
│   ├── pages/            # 页面
│   ├── components/        # 自定义组件
│   └── utils/            # 工具函数
├── cloudfunctions/       # 云函数
└── AGENTS.md             # 项目宪法
```

## 快速开始

1. 克隆仓库

```bash
git clone https://github.com/CCmall123/SafeHut.git
```

2. 在微信开发者工具中导入项目，`miniprogramRoot` 指向 `miniprogram/`，`cloudfunctionRoot` 指向 `cloudfunctions/`

3. 开通云开发并创建环境

4. 在 `miniprogram/app.js` 中配置云环境 ID

5. 部署云函数（右键 → 上传并部署）

## 推荐逻辑

按以下优先级过滤与排序：

1. **能不能做** — 现有食材 + 厨具 + 耗时是否满足
2. **能不能吃** — 忌口、过敏过滤
3. **要不要先用** — 临期食材优先
4. **健不健康** — 匹配用户健康目标
5. **腻不腻** — 近 3 天做过的菜降权
6. **怎么决策** — 输出 1 主推 + 2 备选，或转盘随机

## 数据库集合

| 集合 | 说明 |
|------|------|
| `user_profiles` | 用户档案（口味、厨具、健康目标） |
| `user_fridge` | 用户冰箱食材及临期状态 |
| `recipes` | 菜谱（含 source: 'system' 共享菜 / 'user_created' 自建菜） |
| `meal_logs` | 做饭记录（去重轮换） |
| `user_favorites` | 用户收藏 |
| `pantry_staples` | 系统默认常备粮模板（仅云函数可写） |

## License

MIT
