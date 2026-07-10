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
    tasteMap: {}, // 派生：{ light: true, spicy: false }，wxml 用对象属性访问更可靠

    healthGoals: [
      { value: 'light', label: '轻食' },
      { value: 'balance', label: '均衡' },
      { value: 'filling', label: '饱腹' },
      { value: 'muscle', label: '增肌' },
    ],
    healthGoal: 'balance',

    allergyInput: '',
    allergies: [],

    // ====== 预览态：3 道候选 ======
    candidates: [], // [{name, servings, mealType, ingredients, steps, ...}]
    selectedIndexes: [], // 多选：保存候选菜的下标数组
    regeneratingIndex: -1, // 当前正在换的那张卡（局部 spinner）
    errorMsg: '',

    healthTagMap,
    washCostText,
    calorieText,
    mealTypeMap,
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
    // 格式：<名称> [数量] [单位]
    // 例如：土豆、2个土豆、土豆 3 个、土豆2.5
    // - 名称：从开头到第一个数字之前（贪婪）
    // - 数量：第一个连续数字序列（支持小数点）
    // - 单位：数字之后的字母/中文（贪婪）
    // 注意：数字放最前的输入（2个土豆）走 fallback 不拆，保留原名
    const m = raw.match(/^([^\d]+?)\s*(\d+(?:\.\d+)?)\s*([\u4e00-\u9fa5A-Za-z]+)$/);
    let item;
    if (m) {
      item = { name: m[1].trim(), amount: parseFloat(m[2]), unit: m[3].trim() };
    } else {
      // 无数量/单位，或数字在最前面：整个字符串当名称，数量归零
      item = { name: raw, amount: 0, unit: '' };
    }
    if (!item.name) return;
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
    const has = cur.includes(v);
    const next = has ? cur.filter(x => x !== v) : [...cur, v];
    // 同时更新 selectedTastes 和 tasteMap（wxml 用对象属性更可靠）
    const tasteMap = Object.assign({}, this.data.tasteMap);
    if (has) delete tasteMap[v];
    else tasteMap[v] = true;
    this.setData({ selectedTastes: next, tasteMap });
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

  // ====== 生成（首次 3 道 / 整批换） ======
  onGenerate() {
    if (this.data.ingredients.length === 0) {
      wx.showToast({ title: '请先添加食材', icon: 'none' });
      return;
    }
    this.callGenerate({ regenerateIndex: null });
  },

  // 整批换：把全部 3 道视为不满意，重新生成 3 道新菜
  onReGenerateAll() {
    this.callGenerate({ regenerateIndex: null });
  },

  // 单张换：只换第 index 张，其余保持原样
  // 注意：selectedIndexes 的清理在 callGenerate 的 then 分支统一处理
  onReGenerateOne(e) {
    const idx = parseInt(e.currentTarget.dataset.index, 10);
    if (!Number.isFinite(idx)) return;
    this.callGenerate({ regenerateIndex: idx });
  },

  // 多选 / 取消选中某张候选卡
  onPickCandidate(e) {
    const idx = parseInt(e.currentTarget.dataset.index, 10);
    if (!Number.isFinite(idx)) return;
    const cur = this.data.selectedIndexes;
    const has = cur.indexOf(idx) >= 0;
    const next = has ? cur.filter(i => i !== idx) : [...cur, idx].sort((a, b) => a - b);
    this.syncSelectedToCandidates(next);
  },

  // 把 selectedIndexes 的状态"投影"到 candidates[i].isSelected / pickOrder，
  // 让 wxml 直接 {{item.isSelected}} 即可，避免在 wxml 里调 Array.indexOf 出现
  // 边角渲染问题；同时拿到"第几张被选中的"序号给徽章用。
  syncSelectedToCandidates(selectedIndexes) {
    const orderMap = {};
    selectedIndexes.forEach((i, n) => { orderMap[i] = n + 1; });
    const total = selectedIndexes.length;
    const nextCandidates = this.data.candidates.map((c, i) => {
      const order = orderMap[i] || 0;
      return {
        ...c,
        isSelected: order > 0,
        pickOrder: order,
        pickTotal: order > 0 ? total : 0,
      };
    });
    this.setData({
      selectedIndexes,
      candidates: nextCandidates,
    });
  },

  callGenerate({ regenerateIndex }) {
    const isBatch = regenerateIndex == null;
    this.setData({
      phase: isBatch ? 'generating' : 'preview', // 单张换不挡整页，只在卡片内打 spinner
      regeneratingIndex: isBatch ? -1 : regenerateIndex,
      errorMsg: '',
    });

    const existingCandidates = isBatch ? [] : this.data.candidates;
    const excludeNames = isBatch
      ? this.data.candidates.map(c => c && c.name).filter(Boolean)
      : [];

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
        candidateCount: isBatch ? 3 : 1,
        excludeNames,
        regenerateIndex: isBatch ? null : regenerateIndex,
        existingCandidates,
      },
    }).then(res => {
      if (res && res.result && res.result.success && res.result.data && res.result.data.candidates) {
        const newDrafts = this.decorateCandidates(res.result.data.candidates);
        if (isBatch) {
          // 全量重生成：所有 isSelected 清空
          const fresh = newDrafts.map(d => ({ ...d, isSelected: false, pickOrder: 0, pickTotal: 0 }));
          this.setData({
            phase: 'preview',
            candidates: fresh,
            selectedIndexes: [],
            regeneratingIndex: -1,
          });
        } else {
          // 单张替换：保持其它卡不动；把新菜插到对应位置。
          // 这道新菜被替换的瞬间，如果它原本是选中的，把它从 selectedIndexes 移除，
          // 然后 syncSelectedToCandidates 同步给其它卡（其它卡不动）
          let nextSel = this.data.selectedIndexes;
          const wasSelected = nextSel.indexOf(regenerateIndex) >= 0;
          if (wasSelected) nextSel = nextSel.filter(i => i !== regenerateIndex);
          const next = this.data.candidates.slice();
          next[regenerateIndex] = { ...newDrafts[0], isSelected: false, pickOrder: 0, pickTotal: 0 };
          this.syncSelectedToCandidates(nextSel);
          this.setData({
            phase: 'preview',
            candidates: next,
            regeneratingIndex: -1,
          });
        }
      } else {
        this.setData({
          phase: 'preview',
          regeneratingIndex: -1,
          errorMsg: (res && res.result && res.result.errMsg) || '生成失败，请稍后再试',
        });
      }
    }).catch((err) => {
      console.warn('[createRecipe] generate failed', err);
      this.setData({
        phase: 'preview',
        regeneratingIndex: -1,
        errorMsg: '网络异常，请稍后再试',
      });
    });
  },

  // 给每道菜加 UI 派生字段（主料/调料分离 + 显示文本）
  decorateCandidates(rawCandidates) {
    return rawCandidates.map((d) => {
      const mainIngredients = (d.ingredients || []).filter(i => !i.isCondiment);
      const condiments = (d.ingredients || []).filter(i => i.isCondiment);
      return {
        ...d,
        mainIngredients,
        condiments,
        healthTagTexts: (d.healthTags || []).map(h => healthTagMap[h] || h),
        washCostText: washCostText[d.washCost] || '少',
        calorieText: calorieText[d.calorieLevel] || '中',
        mealText: mealTypeMap[d.mealType] || '通用',
        totalMinutes: (d.prepMinutes || 0) + (d.cookMinutes || 0),
      };
    });
  },

  // ====== 入库：批量保存用户挑选的多道菜 ======
  onCommit() {
    const picks = this.data.selectedIndexes.filter(i => this.data.candidates[i]);
    if (picks.length === 0) {
      wx.showToast({ title: '请至少挑一道菜', icon: 'none' });
      return;
    }
    this.setData({ phase: 'saving' });

    const recipes = picks.map(i => ({ ...this.data.candidates[i] }));

    // 串行保存：避免数据库瞬时写入太多；某道失败也继续，给用户最终汇总
    let okCount = 0;
    const okIds = [];
    const failed = [];

    const saveOne = (idx) => {
      if (idx >= recipes.length) {
        // 全部完成
        if (okCount === recipes.length) {
          wx.showToast({
            title: `已保存 ${okCount} 道`,
            icon: 'success',
            duration: 1500,
          });
          // 切回 preview，清空选中状态，候选菜保留供继续操作
          this.setData({
            phase: 'preview',
            selectedIndexes: [],
          });
          // 同步投影到 UI（candidates 里 isSelected/pickOrder 归零）
          this.syncSelectedToCandidates([]);
        } else {
          this.setData({ phase: 'preview' });
          wx.showModal({
            title: `已保存 ${okCount} 道`,
            content: `${failed.length} 道保存失败：\n${failed.join('\n')}\n\n可重试或继续修改`,
            confirmText: '好的',
            showCancel: false,
          });
        }
        return;
      }
      const recipe = recipes[idx];
      wx.cloud.callFunction({
        name: 'mealFunctions',
        data: { type: 'commitRecipeDraft', recipe },
      }).then(res => {
        if (res && res.result && res.result.success && res.result.data && res.result.data.recipeId) {
          okCount++;
          okIds.push(res.result.data.recipeId);
        } else {
          failed.push(`${recipe.name || '未命名'}：${(res && res.result && res.result.errMsg) || '未知错误'}`);
        }
      }).catch(() => {
        failed.push(`${recipe.name || '未命名'}：网络异常`);
      }).then(() => {
        saveOne(idx + 1);
      });
    };

    saveOne(0);
  },

  // 返回上一页（导航栏返回按钮）
  onBack() {
    if (this.data.phase === 'preview') {
      // 在预览态点返回，回到输入态而不是退出页面，方便再改食材/口味
      this.setData({ phase: 'input', candidates: [], selectedIndexes: [], errorMsg: '' });
      return;
    }
    wx.navigateBack({ delta: 1 });
  },
});