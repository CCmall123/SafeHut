const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const recipes = [
  { name: '番茄炒蛋', style: 'homeStyle', mealType: 'all', servings: 1 },
  { name: '蒜蓉西兰花', style: 'light', mealType: 'lunch', servings: 1 },
  { name: '番茄牛腩煲', style: 'rich', mealType: 'dinner', servings: 2 },
  { name: '紫菜蛋花汤', style: 'light', mealType: 'dinner', servings: 1 },
  { name: '清炒时蔬', style: 'light', mealType: 'lunch', servings: 1 },
  { name: '红烧肉', style: 'rich', mealType: 'dinner', servings: 2 },
  { name: '蛋炒饭', style: 'homeStyle', mealType: 'lunch', servings: 1 },
  { name: '宫保鸡丁', style: 'spicy', mealType: 'dinner', servings: 2 },
  { name: '麻婆豆腐', style: 'spicy', mealType: 'lunch', servings: 1 },
  { name: '可乐鸡翅', style: 'sweet', mealType: 'dinner', servings: 1 },
  { name: '酸辣土豆丝', style: 'spicy', mealType: 'lunch', servings: 1 },
  { name: '冬瓜排骨汤', style: 'light', mealType: 'dinner', servings: 2 },
  { name: '青椒肉丝', style: 'homeStyle', mealType: 'lunch', servings: 1 },
  { name: '清蒸鱼', style: 'fresh', mealType: 'dinner', servings: 1 },
  { name: '凉拌黄瓜', style: 'light', mealType: 'lunch', servings: 1 },
  { name: '西红柿鸡蛋面', style: 'homeStyle', mealType: 'all', servings: 1 },
  { name: '香煎三文鱼', style: 'fresh', mealType: 'dinner', servings: 1 },
  { name: '玉米排骨汤', style: 'homeStyle', mealType: 'lunch', servings: 2 },
  { name: '蒜蓉蒸虾', style: 'fresh', mealType: 'dinner', servings: 1 },
  { name: '肉末豆腐', style: 'homeStyle', mealType: 'lunch', servings: 1 },
  { name: '鸡蛋饼', style: 'homeStyle', mealType: 'breakfast', servings: 1 },
  { name: '小米粥', style: 'light', mealType: 'breakfast', servings: 1 },
  { name: '燕麦牛奶', style: 'light', mealType: 'breakfast', servings: 1 },
  { name: '葱油拌面', style: 'homeStyle', mealType: 'breakfast', servings: 1 },
  { name: '豆浆煮蛋', style: 'homeStyle', mealType: 'breakfast', servings: 1 },
];

exports.main = async (event, context) => {
  try {
    const { data: existing } = await db.collection('recipes').limit(1).get();
    const hasExisting = existing.length > 0;

    if (!hasExisting) {
      return { success: false, errMsg: '数据库暂无 recipes 数据，请先在微信开发者工具调用 seedData 云函数' };
    }

    // 更新现有记录：补充 style 字段
    const { data: all } = await db.collection('recipes').get();
    let updated = 0;
    for (const recipe of all) {
      const found = recipes.find(r => r.name === recipe.name);
      if (found && !recipe.style) {
        await db.collection('recipes').doc(recipe._id).update({
          data: {
            style: found.style,
            _version: 3,
          },
        });
        updated++;
      }
    }

    return { success: true, message: `已为 ${updated} 道菜补充 style 字段` };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
};
