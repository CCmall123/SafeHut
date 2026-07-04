# TabBar 图标说明

请将以下图标文件放入此目录：

## 所需图标（PNG 格式，建议 81x81 像素）

| 图标 | 文件名 | 说明 |
|------|--------|------|
| 首页 | home.png / home-active.png | 未选中 / 选中状态 |
| 冰箱 | fridge.png / fridge-active.png | 未选中 / 选中状态 |
| 我的 | profile.png / profile-active.png | 未选中 / 选中状态 |

## 临时解决方案

如果暂时没有图标，可以在 app.json 中注释掉 tabBar 配置，或使用 emoji 作为临时图标。

微信小程序支持 emoji 作为 tabBar 图标：
```
"iconPath": "images/icons/home.png",
"selectedIconPath": "images/icons/home-active.png",
```

可以用以下方式临时绕过：
1. 在微信开发者工具中手动上传图标
2. 使用云存储的图片 URL
3. 或者暂时去掉 tabBar，使用普通页面跳转
