/**
 * 食材常识库
 *
 * 数据来源：国内家庭冰箱常用食材的常识性保质期参考
 * - bestDays: 最佳食用期（口感/营养最优）
 * - shelfDays: 最久保质期（仍可食用但品质下降）
 * - 速冻/腌制/干货时间远长于鲜品，注意区分
 *
 * 查询策略：
 * 1. 精确匹配 → 命中
 * 2. 包含匹配（最长 key 优先）→ 命中
 * 3. 未命中 → 调用 AI 兜底
 */

const CATEGORIES = {
  meat:     { name: '肉类',   emoji: '🥩' },
  poultry:  { name: '禽类',   emoji: '🍗' },
  seafood:  { name: '海鲜',   emoji: '🐟' },
  egg:      { name: '蛋类',   emoji: '🥚' },
  dairy:    { name: '乳制品', emoji: '🥛' },
  vegetable:{ name: '蔬菜',   emoji: '🥬' },
  fruit:    { name: '水果',   emoji: '🍎' },
  grain:    { name: '主食',   emoji: '🌾' },
  condiment:{ name: '调料',   emoji: '🧂' },
  frozen:   { name: '冷冻',   emoji: '🧊' },
  other:    { name: '其他',   emoji: '🍽️' },
};

/**
 * 食材 → { category, bestDays, shelfDays }
 *
 * 冷鲜（冷藏）下的参考值（单位：天）
 * 冷冻可延长 3-6 个月（不在此体现，因为用户不会把"冷冻"标记为单独食材分类）
 */
const KNOWLEDGE = {
  // ============ 肉类（红肉） ============
  '猪肉':       { category: 'meat',     bestDays: 2,  shelfDays: 3 },
  '猪里脊':     { category: 'meat',     bestDays: 2,  shelfDays: 3 },
  '猪五花':     { category: 'meat',     bestDays: 2,  shelfDays: 3 },
  '猪排骨':     { category: 'meat',     bestDays: 2,  shelfDays: 3 },
  '猪蹄':       { category: 'meat',     bestDays: 2,  shelfDays: 3 },
  '猪肝':       { category: 'meat',     bestDays: 1,  shelfDays: 2 },
  '牛肉':       { category: 'meat',     bestDays: 2,  shelfDays: 5 },
  '牛排':       { category: 'meat',     bestDays: 3,  shelfDays: 7 },
  '牛腩':       { category: 'meat',     bestDays: 2,  shelfDays: 3 },
  '羊肉':       { category: 'meat',     bestDays: 2,  shelfDays: 3 },
  '羊排':       { category: 'meat',     bestDays: 2,  shelfDays: 3 },
  '腊肉':       { category: 'meat',     bestDays: 90, shelfDays: 180 },
  '香肠':       { category: 'meat',     bestDays: 30, shelfDays: 60 },
  '火腿':       { category: 'meat',     bestDays: 60, shelfDays: 90 },
  '培根':       { category: 'meat',     bestDays: 7,  shelfDays: 14 },
  '肉馅':       { category: 'meat',     bestDays: 1,  shelfDays: 2 },

  // ============ 禽类（白肉） ============
  '鸡肉':       { category: 'poultry',  bestDays: 2,  shelfDays: 3 },
  '鸡腿':       { category: 'poultry',  bestDays: 2,  shelfDays: 3 },
  '鸡胸':       { category: 'poultry',  bestDays: 2,  shelfDays: 3 },
  '鸡翅':       { category: 'poultry',  bestDays: 2,  shelfDays: 3 },
  '整鸡':       { category: 'poultry',  bestDays: 2,  shelfDays: 3 },
  '鸭肉':       { category: 'poultry',  bestDays: 2,  shelfDays: 3 },
  '鸭腿':       { category: 'poultry',  bestDays: 2,  shelfDays: 3 },
  '鹅肉':       { category: 'poultry',  bestDays: 2,  shelfDays: 3 },
  '鸡爪':       { category: 'poultry',  bestDays: 2,  shelfDays: 3 },
  '鸭血':       { category: 'poultry',  bestDays: 1,  shelfDays: 2 },

  // ============ 海鲜 ============
  '鱼':         { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '草鱼':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '鲤鱼':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '鲫鱼':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '带鱼':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '黄花鱼':     { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '三文鱼':     { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '金枪鱼':     { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '鳕鱼':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '虾':         { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '基围虾':     { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '对虾':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '虾仁':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '螃蟹':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '梭子蟹':     { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '大闸蟹':     { category: 'seafood',  bestDays: 2,  shelfDays: 3 },
  '蛤蜊':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '花蛤':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '扇贝':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '生蚝':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '鱿鱼':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '墨鱼':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '章鱼':       { category: 'seafood',  bestDays: 1,  shelfDays: 2 },
  '海带':       { category: 'seafood',  bestDays: 7,  shelfDays: 30 },
  '紫菜':       { category: 'seafood',  bestDays: 90, shelfDays: 180 },
  '干贝':       { category: 'seafood',  bestDays: 90, shelfDays: 365 },

  // ============ 蛋类 ============
  '鸡蛋':       { category: 'egg',      bestDays: 14, shelfDays: 30 },
  '土鸡蛋':     { category: 'egg',      bestDays: 14, shelfDays: 30 },
  '鸭蛋':       { category: 'egg',      bestDays: 21, shelfDays: 45 },
  '鹅蛋':       { category: 'egg',      bestDays: 21, shelfDays: 45 },
  '鹌鹑蛋':     { category: 'egg',      bestDays: 14, shelfDays: 30 },
  '鸽子蛋':     { category: 'egg',      bestDays: 10, shelfDays: 21 },
  '皮蛋':       { category: 'egg',      bestDays: 60, shelfDays: 120 },
  '咸鸭蛋':     { category: 'egg',      bestDays: 60, shelfDays: 180 },

  // ============ 乳制品 ============
  '牛奶':       { category: 'dairy',    bestDays: 3,  shelfDays: 7 },
  '鲜牛奶':     { category: 'dairy',    bestDays: 3,  shelfDays: 7 },
  '酸奶':       { category: 'dairy',    bestDays: 7,  shelfDays: 18 },
  '奶酪':       { category: 'dairy',    bestDays: 14, shelfDays: 30 },
  '黄油':       { category: 'dairy',    bestDays: 30, shelfDays: 60 },
  '奶油':       { category: 'dairy',    bestDays: 5,  shelfDays: 14 },

  // ============ 蔬菜（叶菜） ============
  '白菜':       { category: 'vegetable',bestDays: 3,  shelfDays: 7 },
  '大白菜':     { category: 'vegetable',bestDays: 5,  shelfDays: 14 },
  '菠菜':       { category: 'vegetable',bestDays: 2,  shelfDays: 4 },
  '生菜':       { category: 'vegetable',bestDays: 3,  shelfDays: 5 },
  '油麦菜':     { category: 'vegetable',bestDays: 2,  shelfDays: 4 },
  '小白菜':     { category: 'vegetable',bestDays: 2,  shelfDays: 4 },
  '空心菜':     { category: 'vegetable',bestDays: 2,  shelfDays: 4 },
  '韭菜':       { category: 'vegetable',bestDays: 3,  shelfDays: 7 },
  '芹菜':       { category: 'vegetable',bestDays: 4,  shelfDays: 7 },
  '香菜':       { category: 'vegetable',bestDays: 2,  shelfDays: 4 },
  '葱':         { category: 'vegetable',bestDays: 5,  shelfDays: 14 },
  '大葱':       { category: 'vegetable',bestDays: 7,  shelfDays: 21 },
  '小葱':       { category: 'vegetable',bestDays: 3,  shelfDays: 7 },
  '蒜':         { category: 'vegetable',bestDays: 30, shelfDays: 90 },
  '蒜苗':       { category: 'vegetable',bestDays: 5,  shelfDays: 14 },
  '姜':         { category: 'vegetable',bestDays: 14, shelfDays: 30 },

  // ============ 蔬菜（根茎/瓜茄） ============
  '土豆':       { category: 'vegetable',bestDays: 14, shelfDays: 30 },
  '红薯':       { category: 'vegetable',bestDays: 14, shelfDays: 30 },
  '萝卜':       { category: 'vegetable',bestDays: 7,  shelfDays: 21 },
  '白萝卜':     { category: 'vegetable',bestDays: 7,  shelfDays: 21 },
  '胡萝卜':     { category: 'vegetable',bestDays: 14, shelfDays: 30 },
  '山药':       { category: 'vegetable',bestDays: 14, shelfDays: 30 },
  '莲藕':       { category: 'vegetable',bestDays: 5,  shelfDays: 10 },
  '芋头':       { category: 'vegetable',bestDays: 14, shelfDays: 30 },
  '洋葱':       { category: 'vegetable',bestDays: 30, shelfDays: 60 },
  '南瓜':       { category: 'vegetable',bestDays: 14, shelfDays: 30 },
  '冬瓜':       { category: 'vegetable',bestDays: 14, shelfDays: 30 },
  '黄瓜':       { category: 'vegetable',bestDays: 5,  shelfDays: 10 },
  '苦瓜':       { category: 'vegetable',bestDays: 5,  shelfDays: 10 },
  '丝瓜':       { category: 'vegetable',bestDays: 4,  shelfDays: 7 },
  '茄子':       { category: 'vegetable',bestDays: 5,  shelfDays: 10 },
  '西红柿':     { category: 'vegetable',bestDays: 5,  shelfDays: 10 },
  '番茄':       { category: 'vegetable',bestDays: 5,  shelfDays: 10 },
  '辣椒':       { category: 'vegetable',bestDays: 7,  shelfDays: 14 },
  '青椒':       { category: 'vegetable',bestDays: 7,  shelfDays: 14 },
  '彩椒':       { category: 'vegetable',bestDays: 5,  shelfDays: 10 },
  '豆角':       { category: 'vegetable',bestDays: 4,  shelfDays: 7 },
  '四季豆':     { category: 'vegetable',bestDays: 4,  shelfDays: 7 },
  '豇豆':       { category: 'vegetable',bestDays: 4,  shelfDays: 7 },
  '西兰花':     { category: 'vegetable',bestDays: 3,  shelfDays: 7 },
  '花椰菜':     { category: 'vegetable',bestDays: 3,  shelfDays: 7 },
  '菜花':       { category: 'vegetable',bestDays: 3,  shelfDays: 7 },

  // ============ 蔬菜（菌菇/豆制品） ============
  '蘑菇':       { category: 'vegetable',bestDays: 3,  shelfDays: 5 },
  '香菇':       { category: 'vegetable',bestDays: 5,  shelfDays: 10 },
  '平菇':       { category: 'vegetable',bestDays: 3,  shelfDays: 5 },
  '金针菇':     { category: 'vegetable',bestDays: 3,  shelfDays: 5 },
  '木耳':       { category: 'vegetable',bestDays: 1,  shelfDays: 3 },
  '豆腐':       { category: 'vegetable',bestDays: 2,  shelfDays: 4 },
  '老豆腐':     { category: 'vegetable',bestDays: 3,  shelfDays: 5 },
  '豆腐皮':     { category: 'vegetable',bestDays: 5,  shelfDays: 14 },
  '腐竹':       { category: 'vegetable',bestDays: 30, shelfDays: 90 },
  '豆干':       { category: 'vegetable',bestDays: 7,  shelfDays: 14 },

  // ============ 水果 ============
  '苹果':       { category: 'fruit',    bestDays: 14, shelfDays: 30 },
  '梨':         { category: 'fruit',    bestDays: 10, shelfDays: 21 },
  '香蕉':       { category: 'fruit',    bestDays: 3,  shelfDays: 7 },
  '橙子':       { category: 'fruit',    bestDays: 14, shelfDays: 30 },
  '橘子':       { category: 'fruit',    bestDays: 10, shelfDays: 21 },
  '柚子':       { category: 'fruit',    bestDays: 21, shelfDays: 45 },
  '柠檬':       { category: 'fruit',    bestDays: 21, shelfDays: 45 },
  '葡萄':       { category: 'fruit',    bestDays: 5,  shelfDays: 10 },
  '提子':       { category: 'fruit',    bestDays: 5,  shelfDays: 10 },
  '草莓':       { category: 'fruit',    bestDays: 2,  shelfDays: 4 },
  '蓝莓':       { category: 'fruit',    bestDays: 5,  shelfDays: 14 },
  '树莓':       { category: 'fruit',    bestDays: 2,  shelfDays: 4 },
  '西瓜':       { category: 'fruit',    bestDays: 5,  shelfDays: 14 },
  '哈密瓜':     { category: 'fruit',    bestDays: 7,  shelfDays: 14 },
  '甜瓜':       { category: 'fruit',    bestDays: 5,  shelfDays: 14 },
  '桃子':       { category: 'fruit',    bestDays: 4,  shelfDays: 10 },
  '李子':       { category: 'fruit',    bestDays: 5,  shelfDays: 14 },
  '杏':         { category: 'fruit',    bestDays: 4,  shelfDays: 10 },
  '樱桃':       { category: 'fruit',    bestDays: 3,  shelfDays: 7 },
  '芒果':       { category: 'fruit',    bestDays: 5,  shelfDays: 10 },
  '菠萝':       { category: 'fruit',    bestDays: 5,  shelfDays: 10 },
  '凤梨':       { category: 'fruit',    bestDays: 5,  shelfDays: 10 },
  '猕猴桃':     { category: 'fruit',    bestDays: 7,  shelfDays: 21 },
  '奇异果':     { category: 'fruit',    bestDays: 7,  shelfDays: 21 },
  '火龙果':     { category: 'fruit',    bestDays: 7,  shelfDays: 14 },
  '榴莲':       { category: 'fruit',    bestDays: 3,  shelfDays: 7 },
  '山竹':       { category: 'fruit',    bestDays: 3,  shelfDays: 5 },
  '荔枝':       { category: 'fruit',    bestDays: 3,  shelfDays: 7 },
  '龙眼':       { category: 'fruit',    bestDays: 3,  shelfDays: 7 },
  '椰子':       { category: 'fruit',    bestDays: 14, shelfDays: 30 },
  '石榴':       { category: 'fruit',    bestDays: 14, shelfDays: 30 },
  '柿子':       { category: 'fruit',    bestDays: 7,  shelfDays: 21 },
  '枣':         { category: 'fruit',    bestDays: 30, shelfDays: 90 },
  '红枣':       { category: 'fruit',    bestDays: 60, shelfDays: 180 },
  '葡萄干':     { category: 'fruit',    bestDays: 90, shelfDays: 365 },
  '蔓越莓干':   { category: 'fruit',    bestDays: 90, shelfDays: 365 },
  '牛油果':     { category: 'fruit',    bestDays: 5,  shelfDays: 10 },
  '椰浆':       { category: 'fruit',    bestDays: 5,  shelfDays: 14 },

  // ============ 主食/谷物/豆 ============
  '大米':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '米饭':       { category: 'grain',    bestDays: 1,  shelfDays: 3 },
  '糯米':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '小米':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '面粉':       { category: 'grain',    bestDays: 90, shelfDays: 180 },
  '面条':       { category: 'grain',    bestDays: 2,  shelfDays: 5 },
  '挂面':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '面包':       { category: 'grain',    bestDays: 2,  shelfDays: 5 },
  '吐司':       { category: 'grain',    bestDays: 3,  shelfDays: 7 },
  '馒头':       { category: 'grain',    bestDays: 2,  shelfDays: 5 },
  '包子':       { category: 'grain',    bestDays: 2,  shelfDays: 4 },
  '饺子':       { category: 'grain',    bestDays: 30, shelfDays: 90 },
  '汤圆':       { category: 'grain',    bestDays: 60, shelfDays: 180 },
  '玉米':       { category: 'grain',    bestDays: 3,  shelfDays: 7 },
  '红薯':       { category: 'grain',    bestDays: 14, shelfDays: 30 },
  '燕麦':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '红豆':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '绿豆':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '黄豆':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '黑豆':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '花生':       { category: 'grain',    bestDays: 90, shelfDays: 180 },
  '瓜子':       { category: 'grain',    bestDays: 90, shelfDays: 180 },
  '腰果':       { category: 'grain',    bestDays: 90, shelfDays: 180 },
  '核桃':       { category: 'grain',    bestDays: 90, shelfDays: 180 },
  '芝麻':       { category: 'grain',    bestDays: 180, shelfDays: 365 },
  '粉丝':       { category: 'grain',    bestDays: 180, shelfDays: 365 },

  // ============ 调料 ============
  '盐':         { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '糖':         { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '白砂糖':     { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '冰糖':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '酱油':       { category: 'condiment',bestDays: 180, shelfDays: 365 },
  '生抽':       { category: 'condiment',bestDays: 180, shelfDays: 365 },
  '老抽':       { category: 'condiment',bestDays: 180, shelfDays: 365 },
  '醋':         { category: 'condiment',bestDays: 180, shelfDays: 730 },
  '米醋':       { category: 'condiment',bestDays: 180, shelfDays: 730 },
  '陈醋':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '料酒':       { category: 'condiment',bestDays: 180, shelfDays: 730 },
  '蚝油':       { category: 'condiment',bestDays: 90, shelfDays: 180 },
  '豆瓣酱':     { category: 'condiment',bestDays: 90, shelfDays: 180 },
  '甜面酱':     { category: 'condiment',bestDays: 90, shelfDays: 180 },
  '辣椒酱':     { category: 'condiment',bestDays: 90, shelfDays: 180 },
  '番茄酱':     { category: 'condiment',bestDays: 30, shelfDays: 90 },
  '沙拉酱':     { category: 'condiment',bestDays: 60, shelfDays: 180 },
  '花生酱':     { category: 'condiment',bestDays: 60, shelfDays: 180 },
  '芝麻酱':     { category: 'condiment',bestDays: 60, shelfDays: 180 },
  '蜂蜜':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '油':         { category: 'condiment',bestDays: 180, shelfDays: 365 },
  '花生油':     { category: 'condiment',bestDays: 180, shelfDays: 365 },
  '玉米油':     { category: 'condiment',bestDays: 180, shelfDays: 365 },
  '橄榄油':     { category: 'condiment',bestDays: 180, shelfDays: 730 },
  '芝麻油':     { category: 'condiment',bestDays: 180, shelfDays: 540 },
  '香油':       { category: 'condiment',bestDays: 180, shelfDays: 540 },
  '八角':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '花椒':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '桂皮':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '香叶':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '孜然':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '胡椒粉':     { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '五香粉':     { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '味精':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },
  '鸡精':       { category: 'condiment',bestDays: 365, shelfDays: 1825 },

  // ============ 冷冻（成品/半成品） ============
  '速冻饺子':   { category: 'frozen',   bestDays: 60, shelfDays: 180 },
  '速冻馄饨':   { category: 'frozen',   bestDays: 60, shelfDays: 180 },
  '速冻汤圆':   { category: 'frozen',   bestDays: 60, shelfDays: 180 },
  '速冻包子':   { category: 'frozen',   bestDays: 30, shelfDays: 90 },
  '速冻馒头':   { category: 'frozen',   bestDays: 30, shelfDays: 90 },
  '速冻披萨':   { category: 'frozen',   bestDays: 60, shelfDays: 180 },
  '速冻薯条':   { category: 'frozen',   bestDays: 90, shelfDays: 365 },
  '速冻鸡块':   { category: 'frozen',   bestDays: 90, shelfDays: 365 },
  '冰淇淋':     { category: 'frozen',   bestDays: 90, shelfDays: 365 },
};

/**
 * 查表（不调 AI）
 * 优先精确匹配，再按 key 长度倒序做包含匹配
 * @returns {category, bestDays, shelfDays} | null
 */
function lookup(name) {
  if (!name) return null;
  const trimmed = String(name).trim();

  // 1. 精确匹配
  if (KNOWLEDGE[trimmed]) return { ...KNOWLEDGE[trimmed] };

  // 2. 包含匹配（key 长的优先，避免 "番茄酱" 命中 "番茄"）
  const keys = Object.keys(KNOWLEDGE).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (trimmed.includes(key) || key.includes(trimmed)) {
      return { ...KNOWLEDGE[key] };
    }
  }

  return null;
}

/**
 * 兜底：未知食材的默认保质期
 * 选 5 天 + 7 天，是国内家庭冰箱"不知道就扔"的最常见口径
 */
const DEFAULT = { category: 'other', bestDays: 5, shelfDays: 7 };

module.exports = {
  CATEGORIES,
  KNOWLEDGE,
  DEFAULT,
  lookup,
  /**
   * 冷冻保质期（-18℃ 下）
   *
   * 设计原则：相比冷鲜延长 3-6 个月；强调"吃得安全"而非"无限期"
   * - 红肉（猪牛羊）：90/180 天
   * - 禽类（鸡鸭）：60/120 天
   * - 海鲜：60/120 天（脂肪高的鱼如三文鱼建议更短）
   * - 加工肉（腊肠/火腿/培根）：本身耐放，冷冻延长有限
   * - 速冻品：维持原值（出厂已是冷冻）
   * - 蔬果蛋奶：用户一般不会冻，不在此配
   */
  FROZEN_OVERRIDE: {
    meat:    { bestDays: 90,  shelfDays: 180 },
    poultry: { bestDays: 60,  shelfDays: 120 },
    seafood: { bestDays: 60,  shelfDays: 120 },
  },
};