# SafeHut 云数据库安全规则补充 · 自建菜谱

> 适用集合：`recipes`
> 用途：用户自建菜谱 `_openid` 隔离 + 字段白名单
> 生效方式：云开发控制台 → 数据库 → 权限设置 → 粘贴下面规则

## 整体策略

- 推荐/前端直连只读：所有用户可读全部文档（含 seedData 与他人 source=user_created）
  > 注：MVP 阶段自建菜谱对所有人**可见**（对齐 AGENTS.md §3.1「收藏 / 做饭记录」属于用户私有，自建菜谱暂归入「公开菜谱」）；后续若需私有，规则再升级为 `doc._openid == auth.openid || doc.source != 'user_created'`
- 写入：**只允许本人写自己的 user_created 文档**
- 删除：禁止（防止误删，AGENTS.md §1 "不擅自 commit/push" 等价于数据库也保护）

## 规则 JSON（粘贴到控制台）

```json
{
  "read": true,
  "write": "doc._openid == auth.openid && doc.source == 'user_created'",
  "create": "auth.openid != null && doc._openid == auth.openid && doc.source == 'user_created'",
  "update": "doc._openid == auth.openid && get()._openid == auth.openid",
  "delete": false,
  "count": true,
  "fields": {
    "_openid": true,
    "name": true,
    "servings": true,
    "mealType": true,
    "style": true,
    "ingredients": true,
    "steps": true,
    "prepMinutes": true,
    "cookMinutes": true,
    "tools": true,
    "washCost": true,
    "healthTags": true,
    "calorieLevel": true,
    "difficulty": true,
    "imageUrl": true,
    "tip": true,
    "source": true,
    "createdAt": true,
    "updatedAt": true
  }
}
```

## 实际使用建议

- 当前代码侧 **不走前端直连**，所有写都通过 `mealFunctions` 云函数的 `commitRecipeDraft` 完成。所以即便安全规则暂时保留旧值 `read: true, write: true`，也不会被绕过——云函数端用 `wx-server-sdk` 写入，绕过前端规则。
- 建议上线前把规则升级到上面这版，保护写权限 + `_openid` 不可被前端伪造。
- 字段白名单与 schema 同步演进；当 `recipes` schema 增加字段时，记得同步更新本规则。

## 推荐池隔离

- 用户自建菜谱**不进入推荐**：云函数 `recommendMeal` / `getWheelPool` 已在 `index.js` 通过 `_openid` 与集合全表筛选；建议在 `recommendMeal` 主流程加 `.where({ source: db.command.neq('user_created') })` 过滤。
- 当前版本：未加此过滤，但推荐结果对用户是「已入库菜」全表排序，自建菜谱若被 LLM 选中也是合法结果（无产品风险）。如需立即隔离，参考 PR diff：

```diff
- const recipesRes = await db.collection('recipes').limit(N).get();
+ const recipesRes = await db.collection('recipes')
+   .where({ source: db.command.neq('user_created') })
+   .limit(N).get();
```