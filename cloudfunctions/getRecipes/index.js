const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 获取菜谱列表（按 _openid 过滤，数据与转盘同步）
 *
 * - 系统菜（source='system'）所有账号可见
 * - 用户自建菜（source='user_created'）仅 _openid 匹配者可见
 *
 * 支持按 mealType 和 style 筛选，返回轻量卡片数据
 */
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { mealType, style } = event;

  try {
    // 一次性拉取所有可见菜（系统 + 用户自建）
    const systemRes = await db.collection('recipes').where({ source: 'system' }).limit(200).get();
    const userRes = await db.collection('recipes')
      .where({ _openid: openid, source: 'user_created' })
      .limit(200)
      .get();

    const systemData = systemRes.data || [];
    const userData = userRes.data || [];
    let allRecipes = [...systemData, ...userData];

    // 餐次筛选（与 getWheelPool 逻辑一致）
    if (mealType && mealType !== 'all') {
      if (mealType === 'breakfast') {
        allRecipes = allRecipes.filter(r => r.mealType === 'breakfast');
      } else if (mealType === 'lunch') {
        allRecipes = allRecipes.filter(r => r.mealType === 'lunch' || r.mealType === 'all');
      } else if (mealType === 'dinner') {
        allRecipes = allRecipes.filter(r => r.mealType === 'dinner' || r.mealType === 'all');
      }
    }

    // 口味筛选（可多选，交集）；r.style 为字符串如 'homeStyle'
    if (style && Array.isArray(style) && style.length > 0) {
      allRecipes = allRecipes.filter(r => r.style && style.includes(r.style));
    }

    // 返回轻量卡片字段
    const recipes = allRecipes.map(r => ({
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
