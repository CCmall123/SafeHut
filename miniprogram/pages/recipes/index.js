const app = getApp();
const { pickVisual } = require('../../utils/recipeVisual.js');

const MEAL_TYPES = [
  { key: 'all', label: '全部' },
  { key: 'breakfast', label: '早餐' },
  { key: 'lunch', label: '午餐' },
  { key: 'dinner', label: '晚餐' },
];

const STYLE_MAP = {
  homeStyle: { label: '家常', color: '#5BA88F' },
  spicy: { label: '麻辣', color: '#C0624A' },
  light: { label: '清淡', color: '#7BAF8F' },
  rich: { label: '浓郁', color: '#B8854A' },
  fresh: { label: '鲜香', color: '#4A8BC0' },
  sweet: { label: '酸甜', color: '#C08A4A' },
};

Page({
  data: {
    mealTypes: MEAL_TYPES,
    currentMealType: 'all',
    styles: Object.entries(STYLE_MAP).map(([key, val]) => ({ key, ...val })),
    selectedStyles: [],
    recipes: [],
    loading: false,
    showEmpty: false,
  },

  onLoad() {
    this.loadRecipes();
  },

  onShow() {
    this.loadRecipes();
  },

  async loadRecipes() {
    const { currentMealType, selectedStyles } = this.data;
    this.setData({ loading: true });
    try {
      const res = await wx.cloud.callFunction({
        name: 'getRecipes',
        data: {
          mealType: currentMealType,
          style: selectedStyles.length > 0 ? selectedStyles : null,
        },
      });
      if (res.result && res.result.success) {
        const rawRecipes = res.result.data.recipes || [];

        // 跳过 getTempFileURL（免费版云存储权限受限），统一走 emoji 兜底
        const recipes = rawRecipes.map(r => {
          const v = pickVisual(r);
          return {
            ...r,
            _imageUrl: null,
            _hasImg: false,
            _emoji: v.emoji,
            _bg: v.bg,
            _text: v.text,
            styleLabel: STYLE_MAP[r.style]?.label || '',
            styleColor: STYLE_MAP[r.style]?.color || '#5BA88F',
            totalMinutes: (r.prepMinutes || 0) + (r.cookMinutes || 0),
          };
        });

        this.setData({ recipes, showEmpty: recipes.length === 0 });
      }
    } catch (e) {
      console.error('加载菜谱失败', e);
    } finally {
      this.setData({ loading: false });
    }
  },

  // 图片加载失败兜底
  onImageError(e) {
    const idx = e.currentTarget.dataset.idx;
    const { recipes } = this.data;
    if (recipes[idx]) {
      recipes[idx]._imageUrl = null;
      this.setData({ recipes });
    }
  },

  switchMealType(e) {
    const mealType = e.currentTarget.dataset.mealType;
    if (mealType === this.data.currentMealType) return;
    this.setData({ currentMealType: mealType, selectedStyles: [] });
    this.loadRecipes();
  },

  toggleStyle(e) {
    const styleKey = e.currentTarget.dataset.style;
    const { selectedStyles } = this.data;
    const idx = selectedStyles.indexOf(styleKey);
    if (idx > -1) {
      selectedStyles.splice(idx, 1);
    } else {
      selectedStyles.push(styleKey);
    }
    this.setData({ selectedStyles });
    this.loadRecipes();
  },

  goToDetail(e) {
    const recipeId = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/recipe/index?id=${recipeId}` });
  },

  goToCreateRecipe() {
    wx.navigateTo({ url: '/pages/createRecipe/index' });
  },
});
