const app = getApp();

Page({
  data: {
    currentCategory: 'all',
    items: [],
    totalCount: 0,
    expiringCount: 0,
    expiredCount: 0,
    expiringItems: [],
    expiredItems: [],
    normalItems: [],
    showAddModal: false,
    _timeTimer: null,
    isGuest: false,
    quickIngredients: [
      { name: '番茄', icon: '🍅', category: 'vegetable' },
      { name: '鸡蛋', icon: '🥚', category: 'egg' },
      { name: '牛腩', icon: '🥩', category: 'meat' },
      { name: '土豆', icon: '🥔', category: 'vegetable' },
      { name: '青菜', icon: '🥬', category: 'vegetable' },
      { name: '豆腐', icon: '🧈', category: 'other' },
      { name: '葱姜蒜', icon: '🧅', category: 'seasoning' },
      { name: '盐', icon: '🧂', category: 'seasoning' },
      { name: '油', icon: '🛢️', category: 'seasoning' },
      { name: '酱油', icon: '🍶', category: 'seasoning' },
    ],
    units: ['个', '克', '千克', '毫升', '升', '把', '块', '根'],
    // 弹窗数据
    selectedQuick: null,    // 当前选中的快捷食材
    quickAmount: 1,
    quickUnit: '个',
    // 自定义
    customName: '',
    customAmount: '',
    customUnit: '个',
    // 存储方式
    storage: 'fresh',         // fresh 冷藏 / frozen 冷冻
    _storageUserSet: false,   // 用户是否手动切过；自动推断被覆盖后冻结
    // 时间
    addedTime: '',           // Date 对象，选中的添加时间
    addedTimeText: '',       // 显示文本 "06-25 21:30"
    useNow: true,            // 是否使用当前时间
    timeMultiArray: [],      // picker 多列数据
    timeMultiIndex: [0, 0],  // picker 选中索引
  },

  onLoad() {
    this.refreshGuestFlag();
    this.loadFridge();
  },

  onShow() {
    this.refreshGuestFlag();
    this.loadFridge();
  },

  refreshGuestFlag() {
    const isGuest = !!(
      app.globalData.isGuest ||
      wx.getStorageSync('safehut_is_guest')
    );
    this.setData({ isGuest });
  },

  async loadFridge() {
    if (this.data.isGuest) {
      // 游客态不加载冰箱数据
      this.setData({
        items: [],
        normalItems: [],
        expiringItems: [],
        expiringCount: 0,
        totalCount: 0,
      });
      return;
    }
    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: { type: 'getFridge' },
      });
      if (res.result && res.result.success && res.result.data) {
        const items = res.result.data.items || [];
        items.forEach(item => {
          if (item.addedAt) {
            item.addedTimeText = this._formatCardTime(new Date(item.addedAt));
          } else {
            item.addedTimeText = '';
          }
          // bestDaysLeft / shelfDaysLeft 已由云函数计算好，直接用
          // level: 'danger' | 'warning' | 'normal'
          if (item.bestDaysLeft != null) {
            if (item.bestDaysLeft < 0) {
              item.freshnessText = `已过${-item.bestDaysLeft}天`;
              item.freshnessLevel = 'danger';
            } else if (item.bestDaysLeft === 0) {
              item.freshnessText = '今天内用完';
              item.freshnessLevel = 'danger';
            } else if (item.bestDaysLeft <= 3) {
              item.freshnessText = `临期·剩${item.bestDaysLeft}天`;
              item.freshnessLevel = 'warning';
            } else {
              item.freshnessText = `剩${item.bestDaysLeft}天`;
              item.freshnessLevel = 'normal';
            }
          } else {
            item.freshnessText = '';
            item.freshnessLevel = '';
          }
        });
        const summary = res.result.data.summary || {};
        const expiringItems = items.filter(i => i.isExpiring && !i.isExpired);
        const expiredItems = items.filter(i => i.isExpired);
        const normalItems = items.filter(i => !i.isExpiring && !i.isExpired);
        const totalCount = summary.totalCount || items.length;
        const expiringCount = summary.expiringCount || expiringItems.length;
        const expiredCount = summary.expiredCount || expiredItems.length;
        this.setData({ items, expiringItems, expiredItems, normalItems, totalCount, expiringCount, expiredCount });
      }
    } catch (e) {
      console.error('加载冰箱失败', e);
    }
  },

  selectCategory(e) {
    const category = e.currentTarget.dataset.category;
    const items = this.data.items;
    let filtered = items;
    if (category === 'expiring') {
      filtered = items.filter(i => i.isExpiring && !i.isExpired);
    } else if (category === 'expired') {
      filtered = items.filter(i => i.isExpired);
    } else if (category !== 'all') {
      filtered = items.filter(i => i.category === category);
    }
    const expiringItems = filtered.filter(i => i.isExpiring && !i.isExpired);
    const expiredItems = filtered.filter(i => i.isExpired);
    const normalItems = filtered.filter(i => !i.isExpiring && !i.isExpired);
    this.setData({ currentCategory: category, expiringItems, expiredItems, normalItems });
  },

  displayedItems() {
    const { items, currentCategory, expiringItems, expiredItems, normalItems } = this.data;
    if (currentCategory === 'all') return items;
    if (currentCategory === 'expired') return expiredItems;
    if (currentCategory === 'expiring') return expiringItems;
    return items.filter(item => item.category === currentCategory);
  },

  async deleteIngredient(e) {
    const idx = e.currentTarget.dataset.idx;
    const displayed = this.displayedItems();
    const item = displayed[idx];
    if (!item) return;
    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: {
          type: 'deleteIngredient',
          ingredientId: item.ingredientId,
        },
      });
      if (res.result && res.result.success) {
        wx.showToast({ title: '已删除', icon: 'success' });
        this.loadFridge();
      }
    } catch (e) {
      wx.showToast({ title: '删除失败', icon: 'none' });
    }
  },

  showAddModal() {
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可管理您的冰箱食材');
      return;
    }
    const now = new Date();
    const timeMulti = this._buildTimeMulti(now);
    this.setData({
      showAddModal: true,
      selectedQuick: null,
      quickAmount: 1,
      quickUnit: '个',
      customName: '',
      customAmount: '',
      customUnit: '个',
      storage: 'fresh',
      _storageUserSet: false,
      addedTime: now,
      addedTimeText: this._formatTime(now),
      useNow: true,
      timeMultiArray: timeMulti.array,
      timeMultiIndex: timeMulti.index,
    });
    this._startTimeTick();
  },

  _buildTimeMulti(date) {
    // 月份 1-12，日期 1-31，时 00-23，分 00-59（每5分钟一格），秒 00-59（每10秒一格）
    const months = Array.from({ length: 12 }, (_, i) => (i + 1).toString().padStart(2, '0') + '月');
    const days = Array.from({ length: 31 }, (_, i) => (i + 1).toString().padStart(2, '0') + '日');
    const hours = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0') + '时');
    const mins = Array.from({ length: 12 }, (_, i) => (i * 5).toString().padStart(2, '0') + '分');
    const secs = Array.from({ length: 6 }, (_, i) => (i * 10).toString().padStart(2, '0') + '秒');
    const array = [months, days, hours, mins, secs];
    const index = [
      date.getMonth(),
      date.getDate() - 1,
      date.getHours(),
      Math.floor(date.getMinutes() / 5),
      Math.floor(date.getSeconds() / 10),
    ];
    return { array, index };
  },

  hideAddModal() {
    if (this.data._timeTimer) {
      clearInterval(this.data._timeTimer);
      this.data._timeTimer = null;
    }
    this.setData({ showAddModal: false });
  },

  _formatTime(date) {
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const h = date.getHours().toString().padStart(2, '0');
    const mi = date.getMinutes().toString().padStart(2, '0');
    const s = date.getSeconds().toString().padStart(2, '0');
    return `${m}-${d} ${h}:${mi}:${s}`;
  },

  _formatCardTime(date) {
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const d = date.getDate().toString().padStart(2, '0');
    const h = date.getHours().toString().padStart(2, '0');
    const mi = date.getMinutes().toString().padStart(2, '0');
    const daysAgo = Math.floor((Date.now() - date.getTime()) / 86400000);
    const tag = daysAgo === 0 ? '今日加入' : daysAgo === 1 ? '昨日加入' : `已存${daysAgo}天`;
    return `${m}-${d} ${h}:${mi} · ${tag}`;
  },

  // 点击快捷食材 → 选中并显示步进器
  tapQuickItem(e) {
    const item = e.currentTarget.dataset.item;
    const isSelected = this.data.selectedQuick?.name === item.name;
    if (isSelected) {
      // 再次点击取消选择
      this.setData({ selectedQuick: null });
    } else {
      this.setData({
        selectedQuick: item,
        quickAmount: 1,
        quickUnit: item.category === 'seasoning' ? '克' : '个',
        // 肉/禽/海鲜默认冷冻；其余默认冷藏
        storage: this._defaultStorageFor(item.category),
        useNow: true,
        addedTime: new Date(),
        addedTimeText: this._formatTime(new Date()),
      });
    }
  },

  // 按食材分类推断默认存储方式
  _defaultStorageFor(category) {
    if (category === 'meat' || category === 'poultry' || category === 'seafood') {
      return 'frozen';
    }
    return 'fresh';
  },

  // 自定义食材：根据名称关键字推断默认存储方式
  // 命中肉/禽/海相关字 → 冷冻；其余 → 冷藏
  _inferStorageFromName(name) {
    if (!name) return 'fresh';
    const frozenKeywords = ['肉', '牛', '羊', '猪', '鸡', '鸭', '鹅', '鱼', '虾', '蟹', '贝', '排', '翅', '腿', '里脊', '腩', '培根', '火腿', '腊', '香肠', '肉馅'];
    return frozenKeywords.some(k => name.includes(k)) ? 'frozen' : 'fresh';
  },

  quickMinus() {
    if (this.data.quickAmount > 1) {
      this.setData({ quickAmount: this.data.quickAmount - 1 });
    }
  },

  quickPlus() {
    this.setData({ quickAmount: this.data.quickAmount + 1 });
  },

  onQuickAmountInput(e) {
    const val = parseInt(e.detail.value);
    if (val > 0) this.setData({ quickAmount: val });
  },

  onQuickUnitChange(e) {
    this.setData({ quickUnit: this.data.units[e.detail.value] });
  },

  onCustomNameInput(e) {
    const name = e.detail.value;
    const patch = { customName: name };
    if (!this.data._storageUserSet) {
      patch.storage = this._inferStorageFromName(name);
    }
    this.setData(patch);
  },

  onCustomAmountInput(e) {
    this.setData({ customAmount: e.detail.value });
  },

  onCustomUnitChange(e) {
    this.setData({ customUnit: this.data.units[e.detail.value] });
  },

  // 切换存储方式
  switchStorage(e) {
    const storage = e.currentTarget.dataset.storage;
    if (storage && (storage === 'fresh' || storage === 'frozen')) {
      this.setData({ storage, _storageUserSet: true });
    }
  },

  // 时间选择器变化（multiSelector: [月, 日, 时, 分]）
  onTimeChange(e) {
    const idx = e.detail.value; // [monthIdx, dayIdx, hourIdx, minIdx]
    const now = new Date();
    const year = now.getFullYear();
    const month = idx[0] + 1;
    const day = idx[1] + 1;
    const hour = idx[2];
    const min = idx[3] * 5;
    const date = new Date(year, month - 1, day, hour, min);
    this.setData({
      addedTime: date,
      addedTimeText: this._formatTime(date),
      useNow: false,
      timeMultiIndex: idx,
    });
  },

  // 一键此刻
  useNowTime() {
    const now = new Date();
    const timeMulti = this._buildTimeMulti(now);
    this.setData({
      addedTime: now,
      addedTimeText: this._formatTime(now),
      useNow: true,
      timeMultiArray: timeMulti.array,
      timeMultiIndex: timeMulti.index,
    });
    this._startTimeTick();
  },

  _startTimeTick() {
    if (this.data._timeTimer) {
      clearInterval(this.data._timeTimer);
    }
    this.data._timeTimer = setInterval(() => {
      if (this.data.useNow) {
        this.setData({ addedTimeText: this._formatTime(new Date()) });
      }
    }, 1000);
  },

  // 提交快捷添加
  async submitQuick() {
    const { selectedQuick, quickAmount, quickUnit, addedTime, useNow, storage } = this.data;
    if (!selectedQuick) return;
    const finalTime = useNow ? new Date() : addedTime;
    await this.addIngredient({
      name: selectedQuick.name,
      category: selectedQuick.category,
      amount: quickAmount,
      unit: quickUnit,
      addedAt: finalTime,
      storage,
    });
    this.setData({ selectedQuick: null, quickAmount: 1, storage: 'fresh', _storageUserSet: false });
  },

  // 提交自定义添加
  async addCustom() {
    const { customName, customAmount, customUnit, addedTime, useNow, storage } = this.data;
    if (!customName.trim()) {
      wx.showToast({ title: '请输入食材名称', icon: 'none' });
      return;
    }
    const finalTime = useNow ? new Date() : addedTime;
    const name = customName.trim();
    // 没手动切过时（仍是 fresh），按名字推断一次；用户手动选过的尊重其选择
    // 实现：用 onCustomNameInput 时已经写过 storage 推断，data 里就是最新值
    await this.addIngredient({
      name,
      category: 'other',
      amount: customAmount || 1,
      unit: customUnit,
      addedAt: finalTime,
      storage,
    });
    this.setData({ customName: '', customAmount: '', storage: 'fresh', _storageUserSet: false });
  },

  async addIngredient(item) {
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可添加食材到冰箱');
      return;
    }
    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: {
          type: 'addIngredient',
          ingredient: item,
        },
      });
      if (res.result && res.result.success) {
        wx.showToast({ title: '添加成功', icon: 'success' });
        this.loadFridge();
      }
    } catch (e) {
      wx.showToast({ title: '添加失败', icon: 'none' });
    }
  },

  // 过期/临期食材：弹确认后从冰箱删除
  discardExpired(e) {
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可管理冰箱食材');
      return;
    }
    const { id, name, section } = e.currentTarget.dataset;
    if (!id) return;
    const isExpired = section === 'expired';
    const confirmText = isExpired ? '已扔掉' : '丢弃';
    const title = isExpired ? '确认扔掉' : '确认丢弃';
    const content = isExpired
      ? `「${name}」已经过期，扔掉后将从冰箱移除。建议先检查是否污染了其他食材。`
      : `「${name}」将直接从冰箱移除，不会进入做饭记录。`;

    wx.showModal({
      title,
      content,
      confirmText,
      cancelText: '再想想',
      confirmColor: '#C94030',
      success: (res) => {
        if (!res.confirm) return;
        this._doDiscard(id, name, isExpired);
      },
    });
  },

  async _doDiscard(id, name, isExpired) {
    wx.showLoading({ title: '处理中', mask: true });
    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: { type: 'deleteIngredient', ingredientId: id },
      });
      wx.hideLoading();
      if (res.result && res.result.success) {
        wx.showToast({
          title: isExpired ? `已扔掉「${name}」` : `已丢弃「${name}」`,
          icon: 'success',
        });
        this.loadFridge();
      } else {
        wx.showToast({ title: res.result.errMsg || '操作失败', icon: 'none' });
      }
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '网络异常', icon: 'none' });
    }
  },

  // 长按删除（用于正常食材，避免误触）
  deleteIngredient(e) {
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可管理冰箱食材');
      return;
    }
    const { id, name } = e.currentTarget.dataset || {};
    if (!id) {
      // 兼容旧的只传 idx 的事件
      wx.showToast({ title: '请用右侧按钮删除', icon: 'none' });
      return;
    }
    wx.showModal({
      title: '确认删除',
      content: `确定要从冰箱移除「${name || '该食材'}」吗？`,
      confirmText: '删除',
      confirmColor: '#C94030',
      success: (res) => {
        if (res.confirm) this._doDiscard(id, name, false);
      },
    });
  },

  _showGuestGuard(message) {
    wx.showModal({
      title: '请先登录',
      content: message || '「先看看再说」仅供浏览，登录后即可使用全部功能',
      confirmText: '去登录',
      cancelText: '再看看',
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({ url: '/pages/onboarding/index?mode=login' });
        }
      },
    });
  },

  goToHome() {
    wx.navigateTo({ url: '/pages/home/index' });
  },

  goToProfile() {
    wx.navigateTo({ url: '/pages/profile/index' });
  },

  goToLoginFromFridge() {
    wx.navigateTo({ url: '/pages/onboarding/index?mode=login' });
  },
});
