const app = getApp();

const healthTagMap = {
  highProtein: '高蛋白',
  lowOil: '少油',
  highFiber: '高纤维',
  light: '清淡',
};

const mealTypeMap = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  all: '通用',
};

const washCostText = { low: '少', medium: '中', high: '多' };
const calorieText = { light: '低', medium: '中', high: '高' };
const healthGoalLabel = {
  light: '轻食',
  balance: '均衡',
  filling: '饱腹',
  muscle: '增肌',
};

Page({
  data: {
    phase: 'input', // input | generating | preview | saving

    ingredientInput: '',
    ingredients: [], // [{name, amount, unit}]

    mealOptions: [
      { value: 'breakfast', label: '早餐' },
      { value: 'lunch', label: '午餐' },
      { value: 'dinner', label: '晚餐' },
      { value: 'all', label: '通用' },
    ],
    mealType: 'dinner',

    servings: 1,

    tasteOptions: [
      { value: 'light', label: '清淡' },
      { value: 'spicy', label: '微辣' },
      { value: 'heavy', label: '重口' },
      { value: 'sweet', label: '甜' },
      { value: 'sour', label: '酸' },
    ],
    selectedTastes: [],

    healthGoals: [
      { value: 'light', label: '轻食' },
      { value: 'balance', label: '均衡' },
      { value: 'filling', label: '饱腹' },
      { value: 'muscle', label: '增肌' },
    ],
    healthGoal: 'balance',

    allergyInput: '',
    allergies: [],

    draft: null,
    draftName: '',
    draftServings: 1,
    draftMealType: 'dinner',
    errorMsg: '',
  },

  onLoad() {
    if (app && app.globalData && app.globalData.isGuest) {
      wx.showModal({
        title: '需要登录',
        content: '登录后即可使用「自己造菜」功能',
        confirmText: '去登录',
        success: (res) => {
          if (res.confirm) {
            wx.navigateBack({ delta: 1 });
          }
        },
      });
    }
  },

  // ====== 食材输入 ======
  onIngredientInput(e) {
    this.setData({ ingredientInput: e.detail.value });
  },

  onIngredientConfirm() {
    const raw = (this.data.ingredientInput || '').trim();
    if (!raw) return;
    // 支持 "番茄 2 个" / "五花肉 300 克" / "鸡蛋 2 个" 这类简写；解析失败则纯文本
    const m = raw.match(/^([^\d]+?)\s*(\d+(?:\.\d+)?)?\s*([\u4e00-\u9fa5A-Za-z]+)?$/);
    let item;
    if (m) {
      const name = m[1].trim();
      const amount = m[2] ? parseFloat(m[2]) : 0;
      const unit = (m[3] || '').trim();
      item = { name, amount, unit };
    } else {
      item = { name: raw, amount: 0, unit: '' };
    }
    const ingredients = [...this.data.ingredients, item];
    this.setData({ ingredients, ingredientInput: '' });
  },

  onRemoveIngredient(e) {
    const idx = e.currentTarget.dataset.index;
    const ingredients = this.data.ingredients.filter((_, i) => i !== idx);
    this.setData({ ingredients });
  },

  // ====== 份数 / 餐次 / 口味 / 健康目标 / 忌口 ======
  onServingsChange(e) {
    const n = parseInt(e.detail.value, 10);
    this.setData({ servings: Number.isFinite(n) && n > 0 ? Math.min(n, 8) : 1 });
  },

  onPickMealType(e) {
    const v = e.currentTarget.dataset.value;
    this.setData({ mealType: v });
  },

  onToggleTaste(e) {
    const v = e.currentTarget.dataset.value;
    const cur = this.data.selectedTastes;
    const next = cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v];
    this.setData({ selectedTastes: next });
  },

  onPickHealthGoal(e) {
    const v = e.currentTarget.dataset.value;
    this.setData({ healthGoal: v });
  },

  onAllergyInput(e) {
    this.setData({ allergyInput: e.detail.value });
  },

  onAddAllergy() {
    const raw = (this.data.allergyInput || '').trim();
    if (!raw) return;
    const allergies = [...this.data.allergies, raw];
    this.setData({ allergies, allergyInput: '' });
  },

  onRemoveAllergy(e) {
    const idx = e.currentTarget.dataset.index;
    const allergies = this.data.allergies.filter((_, i) => i !== idx);
    this.setData({ allergies });
  },

  // ====== 生成 ======
  onGenerate() {
    if (this.data.ingredients.length === 0) {
      wx.showToast({ title: '请先添加食材', icon: 'none' });
      return;
    }
    this.setData({ phase: 'generating', errorMsg: '' });

    wx.cloud.callFunction({
      name: 'mealFunctions',
      data: {
        type: 'generateRecipeDraft',
        ingredients: this.data.ingredients,
        servings: this.data.servings,
        mealType: this.data.mealType,
        tastes: this.data.selectedTastes,
        healthGoal: this.data.healthGoal,
        allergies: this.data.allergies,
      },
    }).then(res => {
      if (res && res.result && res.result.success && res.result.data) {
        const draft = res.result.data;
        // 主料 / 调料分离（详情页已有逻辑）
        const mainIngredients = draft.ingredients.filter(i => !i.isCondiment);
        const condiments = draft.ingredients.filter(i => i.isCondiment);
        this.setData({
          phase: 'preview',
          draft,
          draftName: draft.name,
          draftServings: draft.servings,
          draftMealType: draft.mealType,
          mainIngredients,
          condiments,
          draftHealthTagMap: healthTagMap,
          draftWashCostText: washCostText[draft.washCost] || '少',
          draftCalorieText: calorieText[draft.calorieLevel] || '中',
          draftMealText: mealTypeMap[draft.mealType] || '通用',
          draftTotalMinutes: (draft.prepMinutes || 0) + (draft.cookMinutes || 0),
        });
      } else {
        this.setData({
          phase: 'input',
          errorMsg: (res && res.result && res.result.errMsg) || '生成失败，请稍后再试',
        });
      }
    }).catch((err) => {
      console.warn('[createRecipe] generate failed', err);
      this.setData({
        phase: 'input',
        errorMsg: '网络异常，请稍后再试',
      });
    });
  },

  onReGenerate() {
    this.setData({ phase: 'input' });
  },

  // ====== 预览态微调 ======
  onDraftNameInput(e) {
    this.setData({ draftName: e.detail.value });
  },

  onDraftServingsChange(e) {
    const n = parseInt(e.detail.value, 10);
    this.setData({ draftServings: Number.isFinite(n) && n > 0 ? Math.min(n, 8) : 1 });
  },

  onDraftMealChange(e) {
    const v = e.currentTarget.dataset.value;
    this.setData({ draftMealType: v, draftMealText: mealTypeMap[v] || '通用' });
  },

  // ====== 入库 ======
  onCommit() {
    if (!this.data.draft) return;
    this.setData({ phase: 'saving' });

    const recipe = { ...this.data.draft };
    recipe.name = (this.data.draftName || '').trim() || recipe.name;
    recipe.servings = this.data.draftServings;
    recipe.mealType = this.data.draftMealType;

    wx.cloud.callFunction({
      name: 'mealFunctions',
      data: { type: 'commitRecipeDraft', recipe },
    }).then(res => {
      if (res && res.result && res.result.success && res.result.data && res.result.data.recipeId) {
        wx.showToast({ title: '已加入我的菜谱', icon: 'success' });
        setTimeout(() => {
          wx.redirectTo({ url: '/pages/recipe/index?id=' + res.result.data.recipeId });
        }, 600);
      } else {
        wx.showToast({
          title: (res && res.result && res.result.errMsg) || '保存失败',
          icon: 'none',
        });
        this.setData({ phase: 'preview' });
      }
    }).catch(() => {
      wx.showToast({ title: '保存失败', icon: 'none' });
      this.setData({ phase: 'preview' });
    });
  },

  onBack() {
    wx.navigateBack({ delta: 1 });
  },
});