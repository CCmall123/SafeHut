# 菜谱浏览页设计

**日期**：2026-06-26
**状态**：已批准实施

---

## 1. 需求

- 导航栏新增「菜谱」菜单，用户自主浏览所有菜
- 分类早/午/晚餐，午餐和晚餐菜系可重合
- 每道菜标注口味风格标签
- 点击菜名可查看详情（食材与做法）

---

## 2. 数据改造

### 2.1 recipes 集合新增字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `style` | string | 口味风格（见下表） |

**口味风格映射**：

| style 值 | 中文标签 | 说明 |
|----------|----------|------|
| `homeStyle` | 家常 | 普通家庭做法，百搭 |
| `spicy` | 麻辣 | 含辣椒/花椒 |
| `light` | 清淡 | 少油调味轻 |
| `rich` | 浓郁 | 酱汁多、味道重 |
| `fresh` | 鲜香 | 强调鲜味 |
| `sweet` | 酸甜 | 酸甜口味 |

### 2.2 现有菜谱补充

- 所有 20 道菜补充 `style` 标签
- `mealType=all` 的菜增加 `breakfast` 选项（早餐适用：清淡/鲜香/酸甜类）
- 早餐分类独立新增 4-6 道适合早餐的菜

---

## 3. 云函数

### 3.1 新增 getRecipes 云函数

**入口**：`cloudfunctions/getRecipes/index.js`

**入参**：
```javascript
{
  mealType?: 'breakfast' | 'lunch' | 'dinner' | 'all', // 默认 all
  style?: string[] // 口味风格数组，筛选交集，默认全部
}
```

**返回**：
```javascript
{
  success: true,
  data: {
    total: number,
    recipes: RecipeCard[] // 见下
  }
}
```

**RecipeCard 字段**（列表页用，轻量）：
```javascript
{
  _id: string,
  name: string,
  imageUrl: string,
  mealType: string,
  style: string,       // 口味风格
  prepMinutes: number,
  cookMinutes: number,
  difficulty: number
}
```

---

## 4. 页面设计

### 4.1 页面路径

`miniprogram/pages/recipes/index`（新增为 tabBar 页面）

### 4.2 布局结构

```
┌──────────────────────────────────┐
│  全部   早餐   午餐   晚餐         │ ← 餐次 tab（横向滚动）
├──────────────────────────────────┤
│  [全部] [家常] [麻辣] [清淡]     │ ← 口味筛选（横向滚动）
│  [浓郁] [鲜香] [酸甜]            │
├──────────────────────────────────┤
│  ┌────────┐  ┌────────┐         │
│  │  缩略图 │  │  缩略图 │         │ ← 2列网格
│  │ 菜名    │  │ 菜名    │         │
│  │ [清淡]  │  │ [麻辣]  │         │ ← 口味标签
│  │ ⏱15分钟 │  │ ⏱25分钟 │         │
│  └────────┘  └────────┘         │
│  ...                             │
└──────────────────────────────────┘
```

### 4.3 交互

- 餐次 tab 切换：点击后重新筛选（默认「全部」）
- 口味多选：可同时选多个，选中状态高亮
- 点击卡片：navigateTo 到 `pages/recipe/index?id=xxx`

---

## 5. 组件

### 5.1 recipes-card

`miniprogram/components/recipes-card/index`

**属性**：
```javascript
{
  recipe: RecipeCard,
  tagStyle: 'style' | 'difficulty' | 'time'
}
```

**样式**：圆角卡片，顶部图片，底部信息，标签角标

### 5.2 recipes-grid

`miniprogram/components/recipes-grid/index`

**属性**：
```javascript
{
  list: RecipeCard[]
}
```

**样式**：两列网格，`column-count: 2`

---

## 6. 实现清单

- [ ] 数据库：recipes 集合新增 `style` 字段
- [ ] 数据库：补充现有菜谱的 style + breakfast
- [ ] 云函数：新增 `getRecipes` 函数
- [ ] 组件：`recipes-card` 组件
- [ ] 页面：`pages/recipes/index`
- [ ] 配置：`app.json` 注册 + tabBar 配置
