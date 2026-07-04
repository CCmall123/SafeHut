# SafeHut 部署指南

## 一、前置准备

### 1. 打开微信开发者工具
打开 `D:\SafeHut` 项目

### 2. 检查云环境
确保 `miniprogram/app.js` 中云环境 ID 正确：
```javascript
env: 'cloud1-d5g3od9qrab84f43e',
```

---

## 二、部署云函数（按顺序）

### 第一步：部署 userFunctions
1. 在左侧文件树中找到 `cloudfunctions/userFunctions`
2. **右键** → 「上传并部署：云端安装依赖」
3. 等待部署完成（约 10-30 秒）

### 第二步：部署 mealFunctions
1. 找到 `cloudfunctions/mealFunctions`
2. **右键** → 「上传并部署：云端安装依赖」
3. 等待部署完成

### 第三步：部署 seedData
1. 找到 `cloudfunctions/seedData`
2. **右键** → 「上传并部署：云端安装依赖」
3. 等待部署完成

---

## 三、创建数据库集合

### 在云开发控制台操作

1. 打开微信开发者工具
2. 点击顶部「云开发」按钮
3. 进入「数据库」标签

### 创建以下集合（逐一创建）：

| 集合名 | 说明 |
|--------|------|
| `recipes` | 菜谱库 |
| `user_profiles` | 用户档案 |
| `user_fridge` | 用户冰箱 |
| `meal_logs` | 做饭记录 |
| `favorites` | 收藏 |

**创建方法**：
1. 点击「新建集合」
2. 输入集合名称
3. 点击「确定」

---

## 四、配置安全规则

对每个集合点击「权限设置」，粘贴对应规则：

### recipes（只读）
```json
{"read": true, "write": false}
```

### user_profiles
```json
{"read": "doc._openid == auth.openid", "write": "doc._openid == auth.openid"}
```

### user_fridge
```json
{"read": "doc._openid == auth.openid", "write": "doc._openid == auth.openid"}
```

### meal_logs
```json
{"read": "doc._openid == auth.openid", "write": "doc._openid == auth.openid"}
```

### favorites
```json
{"read": "doc._openid == auth.openid", "write": "doc._openid == auth.openid"}
```

---

## 五、初始化菜谱数据

### 方法 A：调用云函数（推荐）

1. 在云开发控制台 → 「云函数」标签
2. 找到 `seedData` 函数
3. 点击「测试」
4. 查看返回结果：`{"success": true, "message": "成功导入 20 道菜谱"}`

### 方法 B：手动导入

1. 在云开发控制台 → 数据库 → `recipes` 集合
2. 点击「导入」
3. 选择文件：`D:\SafeHut\docs\seed_recipes.json`
4. 格式选择「JSON」
5. 点击「确认导入」

---

## 六、验证部署

### 检查清单

- [ ] `userFunctions` 云函数已部署
- [ ] `mealFunctions` 云函数已部署
- [ ] `seedData` 云函数已部署
- [ ] 5 个数据库集合已创建
- [ ] 安全规则已配置
- [ ] 菜谱数据已导入

### 测试小程序

1. 在微信开发者工具中点击「编译」
2. 点击「预览」用手机扫码测试
3. 首次打开应进入引导页
4. 完成设置后可看到首页

---

## 常见问题

### Q：云函数部署失败？
**A**：确保网络畅通，等待 1 分钟后重试。如果持续失败，检查云环境是否开通。

### Q：数据库集合创建失败？
**A**：确保使用英文名称，不要包含特殊字符。

### Q：导入数据格式错误？
**A**：确保选择「JSON」格式，且文件编码为 UTF-8。
