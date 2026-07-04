# SafeHut 食安小栈 - 快速启动指南

## 项目结构

```
SafeHut/
├── miniprogram/           # 小程序前端
│   ├── app.js             # 全局入口
│   ├── app.json           # 全局配置
│   ├── app.wxss           # 全局样式
│   └── pages/
│       ├── home/          # 首页 - 推荐决策
│       ├── fridge/        # 冰箱 - 食材管理
│       ├── recipe/        # 菜谱详情
│       ├── profile/      # 我的 - 档案设置
│       ├── onboarding/    # 引导页 - 首次设置
│       └── wheel/        # 转盘 - 随机选菜
├── cloudfunctions/        # 云函数
│   ├── userFunctions/     # 用户相关
│   ├── mealFunctions/     # 餐食相关
│   └── seedData/         # 初始化数据
└── docs/
    ├── Database_Setup.md # 数据库配置指南
    └── seed_recipes.json # 菜谱数据
```

## 环境配置

1. **云环境 ID**：`cloud1-d5g3od9qrab84f43e`（已配置）

2. **部署云函数**（在微信开发者工具中）：
   - 右键 `cloudfunctions/userFunctions` → 「上传并部署：云端安装依赖」
   - 右键 `cloudfunctions/mealFunctions` → 「上传并部署：云端安装依赖」
   - 右键 `cloudfunctions/seedData` → 「上传并部署：云端安装依赖」

3. **创建数据库集合**（在云开发控制台）：
   - `recipes` - 菜谱库
   - `user_profiles` - 用户档案
   - `user_fridge` - 用户冰箱
   - `meal_logs` - 做饭记录
   - `favorites` - 收藏

4. **配置安全规则**：详见 `docs/Database_Setup.md`

5. **初始化菜谱数据**：
   - 方法一：调用 `seedData` 云函数
   - 方法二：在控制台导入 `docs/seed_recipes.json`

## 功能概览

### 首页
- 餐次选择（早餐/午餐/晚餐）
- 用餐人数（壹/贰/叁/肆）
- 健康目标（轻食/均衡/饱腹/增肌）
- 一键推荐（1主推+2备选）
- 转盘选菜入口

### 冰箱
- 分类浏览（蔬菜/肉类/蛋奶/调料/其他）
- 勾选管理
- 临期标记
- 快捷添加+自定义添加

### 菜谱详情
- 步骤展示（一二三四五）
- 缺料提示
- 做菜模式
- 收藏功能

### 引导页
- 四步设置流程
- 健康目标→忌口→厨具→耗时

### 我的
- 统计数据（收藏/做饭/连续天数）
- 档案设置入口
- 切换账号

## 设计风格

中国风视觉：
- 朱砂红 #A72F2F
- 金色 #D4AF37
- 墨色 #2C2C2C
- 宣纸底 #F5F0E8
- 中文数字（壹贰叁肆/一二三四五）
