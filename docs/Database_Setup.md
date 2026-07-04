# 数据库安全规则配置指南

## 集合列表

请在微信云开发控制台配置以下集合的安全规则：

### 1. recipes（菜谱库）
```json
{
  "read": true,
  "write": false
}
```
> 说明：菜谱为只读数据，由管理员维护，用户只能读取

### 2. user_profiles（用户档案）
```json
{
  "read": "doc._openid == auth.openid",
  "write": "doc._openid == auth.openid"
}
```
> 说明：用户只能读写自己的档案

### 3. user_fridge（用户冰箱）
```json
{
  "read": "doc._openid == auth.openid",
  "write": "doc._openid == auth.openid"
}
```
> 说明：用户只能读写自己的冰箱数据

### 4. meal_logs（做饭记录）
```json
{
  "read": "doc._openid == auth.openid",
  "write": "doc._openid == auth.openid"
}
```
> 说明：用户只能读写自己的做饭记录

### 5. favorites（收藏）
```json
{
  "read": "doc._openid == auth.openid",
  "write": "doc._openid == auth.openid"
}
```
> 说明：用户只能读写自己的收藏

## 配置步骤

1. 打开 [微信云开发控制台](https://cloud.weixin.qq.com/)
2. 选择你的环境
3. 点击左侧菜单「数据库」
4. 选择对应的集合，点击「权限设置」
5. 粘贴上述 JSON 规则
6. 点击「保存」

## 初始化菜谱数据

### 方法一：云函数初始化（推荐）
1. 在微信开发者工具中，右键 `cloudfunctions/seedData`
2. 选择「上传并部署：云端安装依赖」
3. 部署完成后，在控制台调用该云函数

### 方法二：手动导入
1. 在云开发控制台 → 数据库 → recipes 集合
2. 点击「导入」
3. 将 `docs/seed_recipes.json` 的内容导入

## 检查清单

- [ ] recipes 集合已创建且有数据
- [ ] user_profiles 集合安全规则已配置
- [ ] user_fridge 集合安全规则已配置
- [ ] meal_logs 集合安全规则已配置
- [ ] favorites 集合安全规则已配置
- [ ] seedData 云函数已部署
- [ ] userFunctions 云函数已部署
- [ ] mealFunctions 云函数已部署
