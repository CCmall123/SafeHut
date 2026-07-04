const app = getApp();
const { pickVisual } = require('../../utils/recipeVisual.js');

const healthTagMap = {
  highProtein: '高蛋白',
  lowOil: '少油',
  highFiber: '高纤维',
  light: '清淡',
};

const ingredientEmoji = {
  ing_tomato: '🍅', ing_egg: '🥚', ing_rice: '🍚', ing_pork: '🥩',
  ing_beef: '🥩', ing_chicken: '🍗', ing_chicken_wing: '🍗',
  ing_tofu: '🧈', ing_minced_pork: '🥩', ing_seaweed: '🌿',
  ing_broccoli: '🥦', ing_vegetable: '🥬', ing_potato: '🥔',
  ing_winter_melon: '🍈', ing_corn: '🌽', ing_cucumber: '🥒',
  ing_green_pepper: '🫑', ing_fish: '🐟', ing_salmon: '🐟',
  ing_shrimp: '🦐', ing_pork_ribs: '🍖', ing_peanut: '🥜',
  ing_lemon: '🍋',
  // 调料默认
  ing_oil: '🫗', ing_salt: '🧂', ing_sugar: '🍬', ing_soy_sauce: '🫗',
  ing_old_soy: '🫗', ing_vinegar: '🫗', ing_garlic: '🧄', ing_scallion: '🧅',
  ing_ginger: '🫚', ing_chicken_bouillon: '🧂', ing_huajiao: '🌶',
  ing_huajiaofen: '🌶', ing_doubanjiang: '🫙', ing_cooking_wine: '🍶',
  ing_steamed_fish_soy: '🫗', ing_sesame_oil: '🫗', ing_starch: '🧈',
  ing_cola: '🥤', ing_sesame_oil: '🫗', ing_starch: '🧈',
  ing_chili: '🌶', ing_pepper: '🌶', ing_noodles: '🍜',
};

const mealTypeMap = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐',
};

Page({
  data: {
    recipe: null,
    visual: { emoji: '🍽️', bg: '', text: '' },
    isFavorited: false,
    isCookingMode: false,
    currentStep: 1,
    currentStepContent: '',
    chineseNumbers: ['一', '二', '三', '四', '五', '六'],
  },

  onLoad(options) {
    if (options.id) {
      this.loadRecipe(options.id);
      this.checkFavorite(options.id);
    }
  },

  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
    } else {
      wx.switchTab({ url: '/pages/home/index' });
    }
  },

  async loadRecipe(recipeId) {
    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: {
          type: 'getRecipe',
          recipeId,
        },
      });
      if (res.result && res.result.success) {
        const recipe = res.result.data;
        recipe.totalMinutes = recipe.prepMinutes + recipe.cookMinutes;

        // 云存储 fileID → https URL
        if (recipe.imageUrl && recipe.imageUrl.startsWith('cloud://')) {
          try {
            const urlRes = await wx.cloud.getTempFileURL({
              fileList: [recipe.imageUrl],
            });
            if (urlRes.fileList && urlRes.fileList[0].tempFileURL) {
              recipe._imageUrl = urlRes.fileList[0].tempFileURL;
            }
          } catch (e) {
            console.warn('getTempFileURL 失败', e);
          }
        }
        // 标记 imageUrl 是否可安全渲染（仅 cloud:// 或 http(s):// 可用，避免本地路径 500）
        recipe._hasImg = !!(recipe.imageUrl && (
          recipe.imageUrl.startsWith('cloud://') ||
          recipe.imageUrl.startsWith('http://') ||
          recipe.imageUrl.startsWith('https://')
        ));
        recipe.difficultyText = recipe.difficulty === 1 ? '简单' : recipe.difficulty === 2 ? '中等' : '较难';
        recipe.washCostText = recipe.washCost === 'low'
          ? '少（简单冲洗）'
          : recipe.washCost === 'medium'
            ? '中（需要刷洗）'
            : '多（油污较重）';
        recipe.healthTags = recipe.healthTags || [];
        recipe.healthTagMap = healthTagMap;
        recipe.mealTypeText = mealTypeMap[recipe.mealType] || '';
        recipe.tip = this.getTip(recipe);
        // 拆分主食材与调料，并注入 emoji
        const all = (recipe.ingredients || []).map(i => ({
          ...i,
          emoji: ingredientEmoji[i.ingredientId] || (i.isCondiment ? '🧂' : '🥗'),
        }));
        recipe.mainIngredients = all.filter(i => !i.isCondiment);
        recipe.condiments = all.filter(i => i.isCondiment);
        // 同步到 data 顶层（兼容老 wxml 写法）
        const visual = pickVisual(recipe);
        this.setData({
          recipe,
          visual,
          mainIngredients: recipe.mainIngredients,
          condiments: recipe.condiments,
        });
      }
    } catch (e) {
      console.error('加载菜谱失败', e);
      wx.showToast({ title: '加载失败', icon: 'none' });
    }
  },

  async checkFavorite(recipeId) {
    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: {
          type: 'checkFavorite',
          recipeId,
        },
      });
      if (res.result && res.result.success) {
        this.setData({ isFavorited: res.result.isFavorited });
      }
    } catch (e) {
      console.error('检查收藏失败', e);
    }
  },

  getTip(recipe) {
    const tips = {
      highProtein: '搭配蔬菜一起吃，营养更均衡',
      lowOil: '少油烹饪方式，有助控制热量摄入',
      highFiber: '高纤维食材有助消化，建议细嚼慢咽',
      light: '清淡口味，有助减轻肠胃负担',
    };
    const tagTips = (recipe.healthTags || []).map(tag => tips[tag]).filter(Boolean);
    return tagTips.length > 0 ? tagTips[0] : '祝您用餐愉快！';
  },

  async toggleFavorite() {
    const { recipe, isFavorited } = this.data;
    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: {
          type: 'toggleFavorite',
          recipeId: recipe._id,
        },
      });
      if (res.result && res.result.success) {
        this.setData({ isFavorited: !isFavorited });
        wx.showToast({
          title: isFavorited ? '已取消收藏' : '收藏成功',
          icon: 'success',
        });
      }
    } catch (e) {
      wx.showToast({ title: '操作失败', icon: 'none' });
    }
  },

  enterCookingMode(e) {
    const step = (e && e.currentTarget && e.currentTarget.dataset.step) || 0;
    this.setData({
      isCookingMode: true,
      currentStep: step + 1,
      currentStepContent: this.data.recipe.steps[step].text,
    });
  },

  prevStep() {
    const { currentStep } = this.data;
    if (currentStep > 1) {
      const newStep = currentStep - 1;
      this.setData({
        currentStep: newStep,
        currentStepContent: this.data.recipe.steps[newStep - 1].text,
      });
    }
  },

  nextStep() {
    const { currentStep, recipe } = this.data;
    if (currentStep < recipe.steps.length) {
      const newStep = currentStep + 1;
      this.setData({
        currentStep: newStep,
        currentStepContent: recipe.steps[newStep - 1].text,
      });
    }
  },

  async finishCooking() {
    const { recipe } = this.data;
    try {
      await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: {
          type: 'logMeal',
          recipeId: recipe._id,
          recipeName: recipe.name,
          mealType: recipe.mealType,
          servings: recipe.servings,
        },
      });
      wx.showToast({ title: '记录成功！', icon: 'success' });
      this.setData({ isCookingMode: false });
    } catch (e) {
      wx.showToast({ title: '记录失败', icon: 'none' });
    }
  },
});