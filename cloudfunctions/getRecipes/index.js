const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 获取菜谱列表
 *
 * 支持按 mealType 和 style 筛选，返回轻量卡片数据
 */
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const { mealType, style } = event;

  try {
    // 组合筛选条件
    const conditions = [];

    // 餐次筛选
    if (mealType && mealType !== 'all') {
      // 早餐只返回 breakfast；午餐/晚餐返回对应或 all
      if (mealType === 'breakfast') {
        conditions.push({ mealType: 'breakfast' });
      } else if (mealType === 'lunch') {
        conditions.push(db.command.or({ mealType: 'lunch' }, { mealType: 'all' }));
      } else if (mealType === 'dinner') {
        conditions.push(db.command.or({ mealType: 'dinner' }, { mealType: 'all' }));
      }
    }

    // 口味筛选（可多选，交集）
    if (style && Array.isArray(style) && style.length > 0) {
      conditions.push({ style: db.command.in(style) });
    }

    // 构建查询
    let query = db.collection('recipes');
    if (conditions.length > 0) {
      query = query.where(db.command.and(conditions));
    }

    const { data } = await query.get();

    // 返回轻量卡片字段
    const recipes = data.map(r => ({
      _id: r._id,
      name: r.name,
      imageUrl: r.imageUrl,
      mealType: r.mealType,
      style: r.style,
      prepMinutes: r.prepMinutes,
      cookMinutes: r.cookMinutes,
      difficulty: r.difficulty,
    }));

    return { success: true, data: { total: recipes.length, recipes } };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
};
