const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

// 云存储域名（与 quickstartFunctions 保持一致）
const CLOUD_DOMAIN = 'cloud://cloud1-d5g3od9qrab84f43e.636c-cloud1-d5g3od9qrab84f43e-1445999575/';
const FOOD_PREFIX = 'recipe-images/food/';

// 把本地占位图（/images/recipes/<pinyin>.jpg）替换为云存储 cloud:// 协议 URL。
// 云存储文件命名规则：recipe-images/food/{菜名}.jpg（与 quickstartFunctions 探测一致）
function resolveImageUrl(recipe) {
  const oldUrl = recipe.imageUrl;
  // 已经是 cloud:// 协议的直接保留
  if (oldUrl && /^cloud:\/\//.test(oldUrl)) return oldUrl;
  // 没有 imageUrl 或本地路径：按菜名生成云存储 URL
  if (recipe.name && typeof recipe.name === 'string') {
    return CLOUD_DOMAIN + FOOD_PREFIX + recipe.name + '.jpg';
  }
  return oldUrl || null;
}

const recipes = [
  {
    name: '番茄炒蛋',
    servings: 1,
    mealType: 'all',
    style: 'homeStyle',
    imageUrl: '/images/recipes/fanqiechaodan.jpg',
    ingredients: [
      { ingredientId: 'ing_tomato', name: '番茄', amount: 2, unit: '个' },
      { ingredientId: 'ing_egg', name: '鸡蛋', amount: 2, unit: '个' },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '番茄洗净切块，鸡蛋打散加少许盐' },
      { order: 2, text: '热油，先炒鸡蛋至凝固，盛出备用' },
      { order: 3, text: '锅中再加少许油，炒番茄出汁' },
      { order: 4, text: '加入鸡蛋翻炒均匀，加盐调味，出锅' },
    ],
    prepMinutes: 5,
    cookMinutes: 10,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  {
    name: '蒜蓉西兰花',
    servings: 1,
    mealType: 'lunch',
    style: 'light',
    imageUrl: '/images/recipes/suanrongxilanhua.jpg',
    ingredients: [
      { ingredientId: 'ing_broccoli', name: '西兰花', amount: 200, unit: '克' },
      { ingredientId: 'ing_garlic', name: '大蒜', amount: 3, unit: '瓣' },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_chicken_bouillon', name: '鸡精', amount: 0.5, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '西兰花切小朵，用淡盐水浸泡10分钟' },
      { order: 2, text: '大蒜切末' },
      { order: 3, text: '烧开水，加少许盐和油，焯烫西兰花1分钟' },
      { order: 4, text: '热油，爆香蒜末，倒入西兰花翻炒' },
      { order: 5, text: '加盐、少许鸡精调味，出锅' },
    ],
    prepMinutes: 10,
    cookMinutes: 5,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highFiber', 'lowOil', 'light'],
    calorieLevel: 'light',
    difficulty: 1,
  },
  {
    name: '番茄牛腩煲',
    servings: 2,
    mealType: 'dinner',
    style: 'rich',
    imageUrl: '/images/recipes/fanqieniunan.jpg',
    ingredients: [
      { ingredientId: 'ing_tomato', name: '番茄', amount: 2, unit: '个' },
      { ingredientId: 'ing_beef', name: '牛腩', amount: 300, unit: '克' },
      { ingredientId: 'ing_ginger', name: '生姜', amount: 3, unit: '片' },
      { ingredientId: 'ing_cooking_wine', name: '料酒', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_soy_sauce', name: '生抽', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_old_soy', name: '老抽', amount: 0.5, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_scallion', name: '葱', amount: 2, unit: '根', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '牛腩切块，冷水下锅焯水，撇去浮沫捞出' },
      { order: 2, text: '番茄切块，生姜切片，葱切段' },
      { order: 3, text: '热锅少油，下姜片爆香，加入牛腩翻炒至微焦' },
      { order: 4, text: '加入番茄、料酒与适量清水，大火煮开后转小火炖30分钟' },
      { order: 5, text: '出锅前加盐调味，撒少许葱花' },
    ],
    prepMinutes: 10,
    cookMinutes: 35,
    tools: ['wok'],
    washCost: 'medium',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 2,
  },
  {
    name: '紫菜蛋花汤',
    servings: 1,
    mealType: 'dinner',
    style: 'light',
    imageUrl: '/images/recipes/zicaidanhuatang.jpg',
    ingredients: [
      { ingredientId: 'ing_seaweed', name: '紫菜', amount: 5, unit: '克' },
      { ingredientId: 'ing_egg', name: '鸡蛋', amount: 1, unit: '个' },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_sesame_oil', name: '香油', amount: 3, unit: '滴', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '紫菜撕碎，鸡蛋打散' },
      { order: 2, text: '锅中加水烧开' },
      { order: 3, text: '放入紫菜煮1分钟' },
      { order: 4, text: '淋入蛋液形成蛋花' },
      { order: 5, text: '加盐、香油调味即可' },
    ],
    prepMinutes: 2,
    cookMinutes: 5,
    tools: ['soupPot'],
    washCost: 'low',
    healthTags: ['lowOil', 'light'],
    calorieLevel: 'light',
    difficulty: 1,
  },
  {
    name: '清炒时蔬',
    servings: 1,
    mealType: 'lunch',
    style: 'light',
    imageUrl: '/images/recipes/qingchaoshishu.jpg',
    ingredients: [
      { ingredientId: 'ing_vegetable', name: '时令青菜', amount: 200, unit: '克' },
      { ingredientId: 'ing_oil', name: '食用油', amount: 2, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '青菜洗净，沥干水分' },
      { order: 2, text: '热锅宽油，大火快炒' },
      { order: 3, text: '青菜变软后加盐调味' },
      { order: 4, text: '翻炒均匀即可出锅' },
    ],
    prepMinutes: 5,
    cookMinutes: 3,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highFiber', 'lowOil'],
    calorieLevel: 'light',
    difficulty: 1,
  },
  {
    name: '红烧肉',
    servings: 2,
    mealType: 'dinner',
    style: 'rich',
    imageUrl: '/images/recipes/hongshaorou.jpg',
    ingredients: [
      { ingredientId: 'ing_pork', name: '五花肉', amount: 300, unit: '克' },
      { ingredientId: 'ing_sugar', name: '冰糖', amount: 20, unit: '克', isCondiment: true },
      { ingredientId: 'ing_soy_sauce', name: '生抽', amount: 2, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_old_soy', name: '老抽', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_cooking_wine', name: '料酒', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_ginger', name: '姜', amount: 3, unit: '片', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '五花肉切块，冷水下锅焯水' },
      { order: 2, text: '锅中放少许油，加冰糖小火炒至焦糖色' },
      { order: 3, text: '下入肉块翻炒上色' },
      { order: 4, text: '加生抽、老抽、料酒、姜片，加水没过肉' },
      { order: 5, text: '大火烧开转小火炖40分钟，收汁' },
    ],
    prepMinutes: 10,
    cookMinutes: 50,
    tools: ['wok'],
    washCost: 'high',
    healthTags: [],
    calorieLevel: 'high',
    difficulty: 2,
  },
  {
    name: '蛋炒饭',
    servings: 1,
    mealType: 'lunch',
    style: 'homeStyle',
    imageUrl: '/images/recipes/dachaofan.jpg',
    ingredients: [
      { ingredientId: 'ing_rice', name: '米饭', amount: 1, unit: '碗' },
      { ingredientId: 'ing_egg', name: '鸡蛋', amount: 2, unit: '个' },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_scallion', name: '葱', amount: 1, unit: '根', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '米饭提前打散，鸡蛋打散，葱切末' },
      { order: 2, text: '热油，先炒鸡蛋至半熟' },
      { order: 3, text: '加入米饭快速翻炒' },
      { order: 4, text: '加盐、少许葱花调味' },
      { order: 5, text: '翻炒均匀出锅' },
    ],
    prepMinutes: 5,
    cookMinutes: 5,
    tools: ['wok'],
    washCost: 'medium',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  {
    name: '宫保鸡丁',
    servings: 2,
    mealType: 'dinner',
    style: 'spicy',
    imageUrl: '/images/recipes/gongbaojiding.jpg',
    ingredients: [
      { ingredientId: 'ing_chicken', name: '鸡胸肉', amount: 150, unit: '克' },
      { ingredientId: 'ing_peanut', name: '花生', amount: 30, unit: '克' },
      { ingredientId: 'ing_chili', name: '干辣椒', amount: 5, unit: '个', isCondiment: true },
      { ingredientId: 'ing_huajiao', name: '花椒', amount: 10, unit: '粒', isCondiment: true },
      { ingredientId: 'ing_garlic', name: '大蒜', amount: 2, unit: '瓣', isCondiment: true },
      { ingredientId: 'ing_soy_sauce', name: '生抽', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_vinegar', name: '醋', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_sugar', name: '白糖', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_starch', name: '淀粉', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_cooking_wine', name: '料酒', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 2, unit: '勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '鸡胸肉切丁，加料酒、生抽、淀粉腌制15分钟' },
      { order: 2, text: '调酱汁：生抽、醋、糖、淀粉、水拌匀' },
      { order: 3, text: '热油滑炒鸡丁至变色盛出' },
      { order: 4, text: '爆香花椒、干辣椒，下鸡丁翻炒' },
      { order: 5, text: '淋入酱汁翻炒均匀，撒入花生米出锅' },
    ],
    prepMinutes: 15,
    cookMinutes: 10,
    tools: ['wok'],
    washCost: 'medium',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 2,
  },
  {
    name: '麻婆豆腐',
    servings: 1,
    mealType: 'lunch',
    style: 'spicy',
    imageUrl: '/images/recipes/mapodoufu.jpg',
    ingredients: [
      { ingredientId: 'ing_tofu', name: '豆腐', amount: 200, unit: '克' },
      { ingredientId: 'ing_minced_pork', name: '肉末', amount: 50, unit: '克' },
      { ingredientId: 'ing_doubanjiang', name: '豆瓣酱', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_huajiao', name: '花椒粉', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_garlic', name: '蒜', amount: 2, unit: '瓣', isCondiment: true },
      { ingredientId: 'ing_scallion', name: '葱', amount: 1, unit: '根', isCondiment: true },
      { ingredientId: 'ing_starch', name: '淀粉', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 2, unit: '勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '豆腐切小块，焯水去豆腥' },
      { order: 2, text: '热油，下肉末炒散' },
      { order: 3, text: '加入豆瓣酱、花椒粉炒出红油' },
      { order: 4, text: '加适量水，下豆腐轻轻推动' },
      { order: 5, text: '水淀粉勾芡，出锅撒葱花' },
    ],
    prepMinutes: 5,
    cookMinutes: 15,
    tools: ['wok'],
    washCost: 'medium',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  {
    name: '可乐鸡翅',
    servings: 1,
    mealType: 'dinner',
    style: 'sweet',
    imageUrl: '/images/recipes/kelejichi.jpg',
    ingredients: [
      { ingredientId: 'ing_chicken_wing', name: '鸡翅', amount: 6, unit: '个' },
      { ingredientId: 'ing_cola', name: '可乐', amount: 200, unit: '毫升', isCondiment: true },
      { ingredientId: 'ing_soy_sauce', name: '生抽', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_old_soy', name: '老抽', amount: 0.5, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '鸡翅洗净，两面划几刀方便入味' },
      { order: 2, text: '冷水下锅焯水，捞出沥干' },
      { order: 3, text: '热油，将鸡翅煎至两面金黄' },
      { order: 4, text: '加入可乐、生抽、老抽没过鸡翅' },
      { order: 5, text: '大火烧开转小火炖20分钟，收汁' },
    ],
    prepMinutes: 10,
    cookMinutes: 30,
    tools: ['wok'],
    washCost: 'medium',
    healthTags: [],
    calorieLevel: 'high',
    difficulty: 1,
  },
  {
    name: '酸辣土豆丝',
    servings: 1,
    mealType: 'lunch',
    style: 'spicy',
    imageUrl: '/images/recipes/suanlatudousi.jpg',
    ingredients: [
      { ingredientId: 'ing_potato', name: '土豆', amount: 1, unit: '个' },
      { ingredientId: 'ing_chili', name: '干辣椒', amount: 3, unit: '个', isCondiment: true },
      { ingredientId: 'ing_garlic', name: '大蒜', amount: 2, unit: '瓣', isCondiment: true },
      { ingredientId: 'ing_vinegar', name: '白醋', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_sugar', name: '白糖', amount: 0.5, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 2, unit: '勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '土豆去皮切细丝，用清水浸泡去淀粉' },
      { order: 2, text: '锅中烧开水，焯烫土豆丝30秒，捞出过凉水' },
      { order: 3, text: '热油，爆香干辣椒、蒜片' },
      { order: 4, text: '下土豆丝大火快炒' },
      { order: 5, text: '加醋、盐、白糖调味，翻炒均匀出锅' },
    ],
    prepMinutes: 10,
    cookMinutes: 5,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highFiber'],
    calorieLevel: 'light',
    difficulty: 1,
  },
  {
    name: '冬瓜排骨汤',
    servings: 2,
    mealType: 'dinner',
    style: 'light',
    imageUrl: '/images/recipes/dongguapaigutang.jpg',
    ingredients: [
      { ingredientId: 'ing_pork_ribs', name: '排骨', amount: 300, unit: '克' },
      { ingredientId: 'ing_winter_melon', name: '冬瓜', amount: 200, unit: '克' },
      { ingredientId: 'ing_ginger', name: '姜', amount: 3, unit: '片', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '排骨切段，冷水下锅焯水' },
      { order: 2, text: '冬瓜去皮切块' },
      { order: 3, text: '锅中加水，放入排骨、姜片，大火烧开' },
      { order: 4, text: '转小火炖30分钟' },
      { order: 5, text: '加入冬瓜再炖15分钟，加盐调味' },
    ],
    prepMinutes: 10,
    cookMinutes: 45,
    tools: ['soupPot'],
    washCost: 'medium',
    healthTags: ['highProtein', 'light'],
    calorieLevel: 'light',
    difficulty: 2,
  },
  {
    name: '青椒肉丝',
    servings: 1,
    mealType: 'lunch',
    style: 'homeStyle',
    imageUrl: '/images/recipes/qingjiaorousi.jpg',
    ingredients: [
      { ingredientId: 'ing_pork', name: '瘦肉', amount: 150, unit: '克' },
      { ingredientId: 'ing_green_pepper', name: '青椒', amount: 2, unit: '个' },
      { ingredientId: 'ing_cooking_wine', name: '料酒', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_soy_sauce', name: '生抽', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_starch', name: '淀粉', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 2, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '瘦肉切丝，加料酒、生抽、淀粉腌制' },
      { order: 2, text: '青椒切丝' },
      { order: 3, text: '热油滑炒肉丝至变色盛出' },
      { order: 4, text: '锅中再加少许油，炒青椒丝' },
      { order: 5, text: '加入肉丝翻炒均匀，调味出锅' },
    ],
    prepMinutes: 10,
    cookMinutes: 10,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  {
    name: '清蒸鱼',
    servings: 1,
    mealType: 'dinner',
    style: 'fresh',
    imageUrl: '/images/recipes/qingzhengyu.jpg',
    ingredients: [
      { ingredientId: 'ing_fish', name: '鲈鱼', amount: 300, unit: '克' },
      { ingredientId: 'ing_ginger', name: '姜', amount: 5, unit: '片' },
      { ingredientId: 'ing_scallion', name: '葱', amount: 2, unit: '根' },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_cooking_wine', name: '料酒', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_steamed_fish_soy', name: '蒸鱼豉油', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '鱼处理干净，两面划几刀，擦干水分' },
      { order: 2, text: '鱼身抹盐、料酒，放上姜片' },
      { order: 3, text: '水开后放入蒸锅，大火蒸8-10分钟' },
      { order: 4, text: '出锅倒掉蒸出的水，撒葱丝' },
      { order: 5, text: '淋上热油和蒸鱼豉油' },
    ],
    prepMinutes: 10,
    cookMinutes: 10,
    tools: ['steamer'],
    washCost: 'low',
    healthTags: ['highProtein', 'lowOil'],
    calorieLevel: 'light',
    difficulty: 1,
  },
  {
    name: '凉拌黄瓜',
    servings: 1,
    mealType: 'lunch',
    style: 'light',
    imageUrl: '/images/recipes/liangbanhuanggua.jpg',
    ingredients: [
      { ingredientId: 'ing_cucumber', name: '黄瓜', amount: 1, unit: '根' },
      { ingredientId: 'ing_garlic', name: '蒜', amount: 2, unit: '瓣', isCondiment: true },
      { ingredientId: 'ing_vinegar', name: '醋', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_soy_sauce', name: '生抽', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_sesame_oil', name: '香油', amount: 3, unit: '滴', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '黄瓜洗净，用刀拍扁后切段' },
      { order: 2, text: '蒜末、醋、生抽、香油调成酱汁' },
      { order: 3, text: '将酱汁淋在黄瓜上' },
      { order: 4, text: '拌匀即可享用' },
    ],
    prepMinutes: 5,
    cookMinutes: 0,
    tools: [],
    washCost: 'low',
    healthTags: ['highFiber', 'lowOil', 'light'],
    calorieLevel: 'light',
    difficulty: 1,
  },
  {
    name: '西红柿鸡蛋面',
    servings: 1,
    mealType: 'all',
    style: 'homeStyle',
    imageUrl: '/images/recipes/xihongshijidanmian.jpg',
    ingredients: [
      { ingredientId: 'ing_tomato', name: '番茄', amount: 1, unit: '个' },
      { ingredientId: 'ing_egg', name: '鸡蛋', amount: 1, unit: '个' },
      { ingredientId: 'ing_noodles', name: '面条', amount: 100, unit: '克' },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '番茄切块，鸡蛋打散' },
      { order: 2, text: '水烧开，下面条煮熟，捞出过凉水' },
      { order: 3, text: '热油炒番茄出汁' },
      { order: 4, text: '加入适量水烧开，淋入蛋液' },
      { order: 5, text: '面条放入汤中，加盐调味即可' },
    ],
    prepMinutes: 5,
    cookMinutes: 15,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  {
    name: '香煎三文鱼',
    servings: 1,
    mealType: 'dinner',
    style: 'fresh',
    imageUrl: '/images/recipes/xiangjiansanwenyu.jpg',
    ingredients: [
      { ingredientId: 'ing_salmon', name: '三文鱼', amount: 150, unit: '克' },
      { ingredientId: 'ing_lemon', name: '柠檬', amount: 0.5, unit: '个', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_pepper', name: '黑胡椒', amount: 0.5, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '三文鱼用厨房纸吸干水分，撒盐黑胡椒腌制5分钟' },
      { order: 2, text: '热锅，中火将鱼皮面朝下煎3分钟' },
      { order: 3, text: '翻面再煎2分钟' },
      { order: 4, text: '挤上柠檬汁即可享用' },
    ],
    prepMinutes: 5,
    cookMinutes: 5,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highProtein', 'lowOil'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  {
    name: '玉米排骨汤',
    servings: 2,
    mealType: 'lunch',
    style: 'homeStyle',
    imageUrl: '/images/recipes/yumpaigutang.jpg',
    ingredients: [
      { ingredientId: 'ing_pork_ribs', name: '排骨', amount: 300, unit: '克' },
      { ingredientId: 'ing_corn', name: '玉米', amount: 1, unit: '根' },
      { ingredientId: 'ing_ginger', name: '姜', amount: 3, unit: '片', isCondiment: true },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '排骨焯水，玉米切段' },
      { order: 2, text: '锅中加水，放入排骨、姜片' },
      { order: 3, text: '大火烧开后转小火炖30分钟' },
      { order: 4, text: '加入玉米继续炖15分钟' },
      { order: 5, text: '加盐调味即可' },
    ],
    prepMinutes: 10,
    cookMinutes: 45,
    tools: ['soupPot'],
    washCost: 'low',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  {
    name: '蒜蓉蒸虾',
    servings: 1,
    mealType: 'dinner',
    style: 'fresh',
    imageUrl: '/images/recipes/suanrongzhengxia.jpg',
    ingredients: [
      { ingredientId: 'ing_shrimp', name: '鲜虾', amount: 200, unit: '克' },
      { ingredientId: 'ing_garlic', name: '大蒜', amount: 5, unit: '瓣' },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_scallion', name: '葱', amount: 1, unit: '根', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '虾去头开背，挑去虾线，洗净沥干' },
      { order: 2, text: '蒜末加盐、油调成蒜蓉酱' },
      { order: 3, text: '将蒜蓉铺在虾上' },
      { order: 4, text: '水开后蒸5分钟' },
      { order: 5, text: '出锅撒葱花，淋热油' },
    ],
    prepMinutes: 10,
    cookMinutes: 5,
    tools: ['steamer'],
    washCost: 'low',
    healthTags: ['highProtein', 'lowOil'],
    calorieLevel: 'light',
    difficulty: 1,
  },
  {
    name: '肉末豆腐',
    servings: 1,
    mealType: 'lunch',
    style: 'homeStyle',
    imageUrl: '/images/recipes/rouloudufu.jpg',
    ingredients: [
      { ingredientId: 'ing_tofu', name: '豆腐', amount: 200, unit: '克' },
      { ingredientId: 'ing_minced_pork', name: '肉末', amount: 50, unit: '克' },
      { ingredientId: 'ing_doubanjiang', name: '豆瓣酱', amount: 0.5, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_scallion', name: '葱', amount: 1, unit: '根', isCondiment: true },
      { ingredientId: 'ing_garlic', name: '蒜', amount: 2, unit: '瓣', isCondiment: true },
      { ingredientId: 'ing_starch', name: '淀粉', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 2, unit: '勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '豆腐切小块，焯水备用' },
      { order: 2, text: '热油炒肉末至变色' },
      { order: 3, text: '加入豆瓣酱炒出红油，下蒜末葱花爆香' },
      { order: 4, text: '加适量水，放入豆腐' },
      { order: 5, text: '水淀粉勾芡，撒葱花出锅' },
    ],
    prepMinutes: 5,
    cookMinutes: 10,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  // ===== 早餐菜谱 =====
  {
    name: '鸡蛋饼',
    servings: 1,
    mealType: 'breakfast',
    style: 'homeStyle',
    imageUrl: '/images/recipes/jidanbing.jpg',
    ingredients: [
      { ingredientId: 'ing_egg', name: '鸡蛋', amount: 2, unit: '个' },
      { ingredientId: 'ing_flour', name: '面粉', amount: 100, unit: '克' },
      { ingredientId: 'ing_water', name: '清水', amount: 150, unit: '毫升' },
      { ingredientId: 'ing_salt', name: '盐', amount: 1, unit: '小勺', isCondiment: true },
      { ingredientId: 'ing_oil', name: '食用油', amount: 1, unit: '勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '面粉加清水和盐搅拌成稀糊状' },
      { order: 2, text: '鸡蛋打散备用' },
      { order: 3, text: '平底锅刷薄油，倒入面糊摊开' },
      { order: 4, text: '蛋液均匀淋在面糊上' },
      { order: 5, text: '两面煎至金黄，出锅切块' },
    ],
    prepMinutes: 5,
    cookMinutes: 10,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highProtein'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  {
    name: '小米粥',
    servings: 1,
    mealType: 'breakfast',
    style: 'light',
    imageUrl: '/images/recipes/xiaomizhou.jpg',
    ingredients: [
      { ingredientId: 'ing_millet', name: '小米', amount: 50, unit: '克' },
      { ingredientId: 'ing_water', name: '清水', amount: 800, unit: '毫升' },
    ],
    steps: [
      { order: 1, text: '小米洗净，提前浸泡30分钟' },
      { order: 2, text: '锅中加水烧开' },
      { order: 3, text: '下入小米，大火煮开后转小火' },
      { order: 4, text: '煮至粥稠，约20分钟' },
    ],
    prepMinutes: 5,
    cookMinutes: 25,
    tools: ['soupPot'],
    washCost: 'low',
    healthTags: ['light', 'highFiber'],
    calorieLevel: 'light',
    difficulty: 1,
  },
  {
    name: '燕麦牛奶',
    servings: 1,
    mealType: 'breakfast',
    style: 'light',
    imageUrl: '/images/recipes/yanmaijiuni.jpg',
    ingredients: [
      { ingredientId: 'ing_oatmeal', name: '燕麦片', amount: 40, unit: '克' },
      { ingredientId: 'ing_milk', name: '牛奶', amount: 200, unit: '毫升' },
      { ingredientId: 'ing_honey', name: '蜂蜜', amount: 1, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '燕麦片和牛奶放入锅中' },
      { order: 2, text: '小火煮至燕麦软烂，约3分钟' },
      { order: 3, text: '盛出稍凉后加蜂蜜调味' },
    ],
    prepMinutes: 2,
    cookMinutes: 5,
    tools: ['soupPot'],
    washCost: 'low',
    healthTags: ['highFiber', 'lowOil'],
    calorieLevel: 'light',
    difficulty: 1,
  },
  {
    name: '葱油拌面',
    servings: 1,
    mealType: 'breakfast',
    style: 'homeStyle',
    imageUrl: '/images/recipes/congyoubanmian.jpg',
    ingredients: [
      { ingredientId: 'ing_noodles', name: '挂面', amount: 100, unit: '克' },
      { ingredientId: 'ing_scallion', name: '小葱', amount: 3, unit: '根' },
      { ingredientId: 'ing_oil', name: '食用油', amount: 2, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_soy_sauce', name: '生抽', amount: 1, unit: '勺', isCondiment: true },
      { ingredientId: 'ing_sugar', name: '白糖', amount: 0.5, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '小葱切段，留葱叶备用' },
      { order: 2, text: '油烧热，下葱段小火炸至焦香' },
      { order: 3, text: '另起锅煮面，捞出沥干' },
      { order: 4, text: '面条加生抽，白糖、葱油拌匀' },
      { order: 5, text: '撒上葱花即可' },
    ],
    prepMinutes: 5,
    cookMinutes: 10,
    tools: ['wok'],
    washCost: 'low',
    healthTags: ['highFiber'],
    calorieLevel: 'medium',
    difficulty: 1,
  },
  {
    name: '豆浆煮蛋',
    servings: 1,
    mealType: 'breakfast',
    style: 'homeStyle',
    imageUrl: '/images/recipes/doujiangzhudan.jpg',
    ingredients: [
      { ingredientId: 'ing_soy_milk', name: '豆浆', amount: 300, unit: '毫升' },
      { ingredientId: 'ing_egg', name: '鸡蛋', amount: 1, unit: '个' },
      { ingredientId: 'ing_sugar', name: '白糖', amount: 1, unit: '小勺', isCondiment: true },
    ],
    steps: [
      { order: 1, text: '豆浆加热至微沸' },
      { order: 2, text: '鸡蛋打散，慢慢淋入豆浆中' },
      { order: 3, text: '用筷子轻搅形成蛋花' },
      { order: 4, text: '加糖调味即可' },
    ],
    prepMinutes: 2,
    cookMinutes: 5,
    tools: ['soupPot'],
    washCost: 'low',
    healthTags: ['highProtein'],
    calorieLevel: 'light',
    difficulty: 1,
  },
];

// ============ 系统菜谱契约 ============
// 每条系统菜写入 recipes 集合时必须携带 source: 'system'，
// 使任意账号可见、无 _openid 限制、运营可改但用户改不了（云函数安全规则配合）。
const SYSTEM_RECIPE_SOURCE = 'system';
const CURRENT_VERSION = 4;

exports.main = async (event, context) => {
  try {
    const force = event && event.force === true;

    // 拉取所有 source: 'system' 的菜（小幅数据集，25 道）
    const existingRes = await db.collection('recipes')
      .where({ source: SYSTEM_RECIPE_SOURCE })
      .limit(100)
      .get();
    const existing = existingRes.data || existingRes.docs || [];
    const existingByName = new Map();
    for (const doc of existing) existingByName.set(doc.name, doc);

    // 启发式升级：扫一遍历史菜（无 source 字段的 admin 旧菜），
    // 给它们打 source=system，避免误删用户自建菜（source=user_created 或无 _openid 字段的历史菜）
    if (!force && existing.length === 0) {
      try {
        const legacy = await db.collection('recipes').where({ source: db.command.exists(false) }).limit(100).get();
        const legacyDocs = legacy.data || legacy.docs || [];
        let upgraded = 0;
        for (const doc of legacyDocs) {
          // 仅当 _openid 不属于"用户自建"模式才升级；保守起见，
          // 已经在 handleCommitRecipeDraft 路径下设置的 source 已包含 user_created，
          // 因此 _openid 不在 admin_openid 集合中的极有可能是用户菜，不动它。
          // 这里只对 _openid 在常见固定集合的（admin）打 source
          // 为安全起见，仅当 _openid 与 admin_openid 匹配（通过菜品名集合启发）再升级；
          // 简单做：如果当前 recipes 集合里 25 道菜的 name 命中了 recipes[]，把它们打 tag。
          const matchedSeed = recipes.find(r => r.name === doc.name);
          if (matchedSeed) {
            await db.collection('recipes').doc(doc._id).update({
              data: {
                source: SYSTEM_RECIPE_SOURCE,
                _version: CURRENT_VERSION,
                imageUrl: resolveImageUrl(matchedSeed),
              },
            });
            upgraded++;
          }
        }
        if (upgraded > 0) console.log('[seedData] 自动升级了 ' + upgraded + ' 条历史系统菜到 source=system');
      } catch (e) {
        console.warn('[seedData] 启发式升级失败（可忽略）:', e.message);
      }
    }

    // 再次拉取 system 菜（可能上面升级影响了）
    const finalExistingRes = await db.collection('recipes')
      .where({ source: SYSTEM_RECIPE_SOURCE })
      .limit(100)
      .get();
    const finalExisting = finalExistingRes.data || finalExistingRes.docs || [];
    const finalByName = new Map();
    for (const doc of finalExisting) finalByName.set(doc.name, doc);

    let added = 0;
    let updated = 0;
    let skipped = 0;

    // 幂等写入：存在则 update（当版本过期或 force），不存在则 add
    for (const recipe of recipes) {
      const finalRecipe = {
        ...recipe,
        imageUrl: resolveImageUrl(recipe),
        source: SYSTEM_RECIPE_SOURCE,
        _version: CURRENT_VERSION,
      };

      const existingDoc = finalByName.get(recipe.name);
      if (existingDoc && !force) {
        // 已是当前版本：跳过
        if ((existingDoc._version || 0) >= CURRENT_VERSION) {
          skipped++;
          continue;
        }
        await db.collection('recipes').doc(existingDoc._id).update({ data: finalRecipe });
        updated++;
      } else {
        if (existingDoc && force) {
          await db.collection('recipes').doc(existingDoc._id).update({ data: finalRecipe });
          updated++;
        } else {
          await db.collection('recipes').add({ data: finalRecipe });
          added++;
        }
      }
    }

    return {
      success: true,
      message: `seedData 幂等完成: added=${added}, updated=${updated}, skipped=${skipped}, total=${recipes.length}`,
      stats: { added, updated, skipped, total: recipes.length },
    };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
};