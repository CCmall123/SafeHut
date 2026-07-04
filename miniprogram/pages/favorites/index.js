const app = getApp();

Page({
  data: {
    favorites: [],
    loading: false,
  },

  onLoad() {
    this.loadFavorites();
  },

  onShow() {
    this.loadFavorites();
  },

  async loadFavorites() {
    this.setData({ loading: true });
    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: { type: 'getFavorites' },
      });
      if (res.result && res.result.success) {
        const list = (res.result.data || []).map(item => ({
          ...item,
          addedAtStr: this.formatDate(item.addedAt),
        }));
        this.setData({ favorites: list, loading: false });
      } else {
        this.setData({ loading: false });
      }
    } catch (e) {
      console.error('加载收藏失败', e);
      this.setData({ loading: false });
    }
  },

  formatDate(date) {
    if (!date) return '';
    const d = date instanceof Date ? date : new Date(date);
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  },

  goBack() {
    wx.navigateBack();
  },

  goToRecipe(e) {
    const recipeId = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/recipe/index?recipeId=${recipeId}` });
  },

  async removeFavorite(e) {
    const idx = e.currentTarget.dataset.idx;
    const item = this.data.favorites[idx];
    wx.showModal({
      title: '取消收藏',
      content: `确定取消收藏「${item.recipeName}」？`,
      success: async (res) => {
        if (res.confirm) {
          try {
            const r = await wx.cloud.callFunction({
              name: 'mealFunctions',
              data: { type: 'toggleFavorite', recipeId: item.recipeId },
            });
            if (r.result && r.result.success) {
              wx.showToast({ title: '已取消', icon: 'success' });
              this.loadFavorites();
            }
          } catch (e) {
            wx.showToast({ title: '操作失败', icon: 'none' });
          }
        }
      },
    });
  },
});
