App({
  globalData: {
    env: 'cloud1-d5g3od9qrab84f43e',
    userInfo: null,
    isActivated: false,
    isGuest: false,
  },

  onLaunch() {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力');
    } else {
      wx.cloud.init({
        env: this.globalData.env,
        traceUser: true,
      });
    }
    this.initUser();
  },

  async initUser() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: { type: 'getOrCreateUser' },
      });
      if (res.result && res.result.success) {
        this.globalData.userInfo = res.result.data;
        this.globalData.isActivated = res.result.data.isActivated || false;
        // 如果用户已激活，清除游客标记
        if (this.globalData.isActivated) {
          this.globalData.isGuest = false;
          wx.setStorageSync('safehut_is_guest', false);
        } else {
          // 否则读取本地游客标记
          this.globalData.isGuest = wx.getStorageSync('safehut_is_guest') || false;
        }
      }
    } catch (e) {
      console.error('初始化用户失败', e);
    }
    // 静默触发一次 seedData：仅首次启动或本地无标记时执行
    this.ensureSeedData();
  },

  ensureSeedData() {
    const flag = wx.getStorageSync('safehut_seed_done');
    if (flag === 'v2') {
      console.log('[seedData] 已标记为v2，跳过');
      return;
    }
    console.log('[seedData] 开始检查，数据标记:', flag);
    wx.cloud.callFunction({
      name: 'seedData',
      data: {},
    }).then(res => {
      console.log('[seedData] 云函数返回:', JSON.stringify(res));
      if (res && res.result) {
        const msg = res.result.message || '';
        const success = res.result.success;
        if (success && msg.indexOf('成功导入') !== -1) {
          wx.setStorageSync('safehut_seed_done', 'v2');
          console.log('[seedData] 标记v2成功');
        } else if (success && msg.indexOf('已是最新') !== -1) {
          // 旧数据无imageUrl字段，也算需要重建
          console.log('[seedData] 检测到旧数据，将强制重建');
          wx.cloud.callFunction({ name: 'seedData', data: { force: true } })
            .then(r => console.log('[seedData] 强制重建结果:', JSON.stringify(r)))
            .catch(e => console.error('[seedData] 强制重建失败:', e));
        }
      }
    }).catch(err => {
      console.error('[seedData] 调用失败:', err);
    });
  },

  checkAndRedirect() {
    const app = getApp();
    // 已激活的用户跳过引导；游客（isGuest）也直接进首页
    if (!app.globalData.isActivated && !app.globalData.isGuest) {
      wx.navigateTo({ url: '/pages/onboarding/index' });
    }
  },
});
