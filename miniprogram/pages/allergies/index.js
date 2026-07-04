const app = getApp();

Page({
  data: {
    allergies: [],
    addedSet: {},
    customValue: '',
    quickAllergies: [
      '鸡蛋', '牛奶', '大豆', '小麦', '花生', '坚果',
      '海鲜', '虾蟹', '牛肉', '羊肉', '辣椒', '香菜',
      '蘑菇', '芒果', '菠萝', '韭菜',
    ],
  },

  onLoad() {
    this.loadAllergies();
  },

  onShow() {
    this.loadAllergies();
  },

  async loadAllergies() {
    try {
      wx.showLoading({ title: '加载中...', mask: true });
      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: { type: 'getAllergies' },
      });
      if (res.result && res.result.success) {
        const data = res.result.data || [];
        const addedSet = {};
        data.forEach(a => (addedSet[a] = true));
        this.setData({ allergies: data, addedSet });
      }
    } catch (e) {
      console.error('[忌口] 加载失败:', e);
    } finally {
      wx.hideLoading();
    }
  },

  onCustomInput(e) {
    this.setData({ customValue: e.detail.value });
  },

  async toggleAllergy(e) {
    const item = e.currentTarget.dataset.item;
    const isAdded = !!this.data.addedSet[item];
    const newAddedSet = { ...this.data.addedSet };
    const newAllergies = [...this.data.allergies];
    if (isAdded) {
      delete newAddedSet[item];
      const idx = newAllergies.indexOf(item);
      if (idx > -1) newAllergies.splice(idx, 1);
    } else {
      newAddedSet[item] = true;
      newAllergies.push(item);
    }
    this.setData({ addedSet: newAddedSet, allergies: newAllergies });

    try {
      if (isAdded) {
        await this.removeAllergyFromCloud(item);
      } else {
        await this.addAllergyToCloud(item);
      }
    } catch (e) {
      this.setData({ addedSet: this.data.addedSet, allergies: this.data.allergies });
      wx.showToast({ title: '操作失败', icon: 'none' });
    }
  },

  async addCustom() {
    const name = this.data.customValue.trim();
    if (!name) {
      wx.showToast({ title: '请输入食材名称', icon: 'none' });
      return;
    }
    if (this.data.addedSet[name]) {
      wx.showToast({ title: '已存在', icon: 'none' });
      return;
    }
    const newAddedSet = { ...this.data.addedSet, [name]: true };
    const newAllergies = [...this.data.allergies, name];
    this.setData({ addedSet: newAddedSet, allergies: newAllergies, customValue: '' });
    await this.addAllergyToCloud(name);
  },

  async removeAllergy(e) {
    const item = e.currentTarget.dataset.item;
    wx.showModal({
      title: '移除忌口',
      content: `确定要移除「${item}」吗？`,
      success: async (res) => {
        if (res.confirm) {
          const newAddedSet = { ...this.data.addedSet };
          delete newAddedSet[item];
          const newAllergies = [...this.data.allergies];
          const idx = newAllergies.indexOf(item);
          if (idx > -1) newAllergies.splice(idx, 1);
          this.setData({ addedSet: newAddedSet, allergies: newAllergies });
          await this.removeAllergyFromCloud(item);
        }
      },
    });
  },

  async addAllergyToCloud(name) {
    try {
      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: { type: 'setAllergy', action: 'add', value: name },
      });
      if (res.result && res.result.success) {
        wx.showToast({ title: '已添加', icon: 'success', duration: 1000 });
      } else {
        wx.showToast({ title: res.result?.errMsg || '添加失败', icon: 'none' });
      }
    } catch (e) {
      wx.showToast({ title: '添加失败', icon: 'none' });
    }
  },

  async removeAllergyFromCloud(name) {
    try {
      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: { type: 'setAllergy', action: 'remove', value: name },
      });
      if (res.result && res.result.success) {
        wx.showToast({ title: '已移除', icon: 'success', duration: 1000 });
      } else {
        wx.showToast({ title: res.result?.errMsg || '移除失败', icon: 'none' });
      }
    } catch (e) {
      wx.showToast({ title: '移除失败', icon: 'none' });
    }
  },

  goBack() {
    wx.navigateBack();
  },
});
