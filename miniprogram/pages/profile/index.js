const app = getApp();

Page({
  data: {
    nickname: '',
    avatarUrl: '',
    isLoggedIn: false,
    isGuest: false,
    stats: {
      favorites: 0,
      cooked: 0,
      streak: 0,
    },
    showEditSheet: false,
    editNickname: '',
    editAvatarUrl: '',
    showUploadLoading: false,
  },

  onLoad() {
    this.refreshGuestFlag();
    this.loadUserInfo();
    this.loadStats();
  },

  onShow() {
    this.refreshGuestFlag();
    this.loadUserInfo();
    this.loadStats();
  },

  refreshGuestFlag() {
    const isGuest = !!(
      app.globalData.isGuest ||
      wx.getStorageSync('safehut_is_guest')
    );
    this.setData({ isGuest });
  },

  async loadUserInfo() {
    if (this.data.isGuest) {
      this.setData({ nickname: '', avatarUrl: '', isLoggedIn: false });
      return;
    }
    try {
      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: { type: 'getOrCreateUser' },
      });
      if (res.result && res.result.success && res.result.data) {
        const user = res.result.data;
        let avatarUrl = user.avatarUrl || '';
        // 过滤本地临时文件路径（无效值，直接清空）
        const isLocalTmp = avatarUrl.startsWith('http://tmp/') || avatarUrl.startsWith('wxfile://');
        if (isLocalTmp) avatarUrl = '';

        // 过滤过期的云存储临时 URL（?sign=...&t=... 签名过期后会 403）
        // 一律视为脏数据，让用户重新选头像；数据库里的临时 URL 也会被清理
        const isExpiredTempUrl = /^https:\/\/.*\.tcb\.qcloud\.la\//.test(avatarUrl);
        if (isExpiredTempUrl) avatarUrl = '';

        // 处理 cloud:// 格式
        if (avatarUrl.startsWith('cloud://')) {
          try {
            const urlRes = await wx.cloud.getTempFileURL({ fileList: [avatarUrl] });
            if (urlRes.fileList && urlRes.fileList[0] && urlRes.fileList[0].tempFileURL) {
              avatarUrl = urlRes.fileList[0].tempFileURL;
            } else {
              // 转换失败（云存储文件可能已被删除或无权限），清空头像
              // 不要弹出编辑框干扰用户，用户可在个人中心主动编辑
              avatarUrl = '';
            }
          } catch (e) {
            console.error('获取头像临时链接失败', e);
            avatarUrl = '';
          }
        }

        const nickname = user.nickname || '';
        // 用 isActivated 判断是否登录（老用户即使无昵称/头像也算已激活）
        const isLoggedIn = !!(user.isActivated);
        const hadLocalTmp = isLocalTmp || isExpiredTempUrl; // 记录是否刚清理过无效头像
        this.setData({
          nickname,
          avatarUrl,
          isLoggedIn,
          isGuest: !isLoggedIn,
        });
        // 存入全局，cloud:// 已被转成可渲染的临时 URL
        app.globalData.userInfo = { ...user, avatarUrl };

        // 如果检测到本地临时路径已清空，异步通知后端清理数据库中的脏数据
        if (hadLocalTmp) {
          wx.cloud.callFunction({
            name: 'userFunctions',
            data: { type: 'clearInvalidAvatar' },
          }).catch(() => {});
        }

        // 不自动弹编辑框，用户可主动点头像区域选择新头像
      } else {
        this.setData({ isLoggedIn: false });
      }
    } catch (e) {
      console.error('[我的] 加载用户信息失败', e);
      this.setData({ isLoggedIn: false });
    }
  },

  async loadStats() {
    if (this.data.isGuest) {
      this.setData({
        stats: { favorites: 0, cooked: 0, streak: 0 },
      });
      return;
    }
    try {
      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: { type: 'getStats' },
      });
      if (res.result && res.result.success) {
        this.setData({ stats: res.result.data });
      }
    } catch (e) {
      console.error('[我的] 加载统计失败', e);
    }
  },

  // 点击头像/昵称区域：未登录→打开登录弹窗，已登录→打开编辑弹窗
  openEditSheet() {
    this.setData({
      showEditSheet: true,
      editNickname: this.data.nickname,
      editAvatarUrl: this.data.avatarUrl,
    });
  },

  onNicknameInput(e) {
    this.setData({ editNickname: e.detail.value });
  },

  // 选择微信头像（通过 button open-type="chooseAvatar"）
  // 同步等待上传完成，确保 editAvatarUrl 保存的是 cloud:// 永久 URL
  async onChooseAvatar(e) {
    const { avatarUrl } = e.detail;
    if (!avatarUrl) return;

    this.setData({ showUploadLoading: true });

    let finalUrl = '';
    try {
      // 只要不是 cloud://，就上传云存储
      finalUrl = avatarUrl.startsWith('cloud://')
        ? avatarUrl
        : await this._uploadAvatarToCloud(avatarUrl);
    } catch (err) {
      console.error('[头像] 选择失败:', err);
    }

    if (!finalUrl) {
      // 上传失败，不打开编辑框，让用户重试
      wx.showToast({ title: '头像上传失败，请重试', icon: 'none' });
      this.setData({ showUploadLoading: false });
      return;
    }

    // 新头像已入云存储，后续 binderror 不再清数据库
    this._clearedInvalidAvatar = true;
    this.setData({
      editAvatarUrl: finalUrl,
      showEditSheet: true,
      showUploadLoading: false,
    });
  },

  // 将头像文件上传云存储，返回 cloud:// 永久 URL（失败返回 null）
  async _uploadAvatarToCloud(filePath) {
    try {
      const app = getApp();
      let pathToUpload = filePath;

      // 微信临时文件需要先写入可访问路径
      if (filePath.startsWith('http://tmp/')) {
        const fs = wx.getFileSystemManager();
        const tmpPath = `${wx.env.USER_DATA_PATH}/avatar_upload_${Date.now()}.jpg`;
        const content = fs.readFileSync(filePath, 'base64');
        fs.writeFileSync(tmpPath, content, 'base64');
        pathToUpload = tmpPath;
      }

      const uploadRes = await wx.cloud.uploadFile({
        cloudPath: `avatars/${app.globalData.userInfo?._id || Date.now()}.jpg`,
        filePath: pathToUpload,
      });

      if (uploadRes.fileID && uploadRes.fileID.startsWith('cloud://')) {
        console.log('[头像] 上传成功:', uploadRes.fileID);
        return uploadRes.fileID;
      }
      return null;
    } catch (e) {
      console.error('[头像] 上传失败:', e);
      return null;
    }
  },

  // 头像图片加载失败（403 / 404 / 网络错误）
  // 注意：不清数据库！云存储文件本身是永久的，渲染失败通常是 getTempFileURL
  // 签名抖动，重新打开页面会重新拿临时 URL。不清数据库避免下次打开又弹编辑框。
  // 如果用户想换头像，可以主动点编辑框选新的。
  onAvatarError() {
    console.warn('[头像] 加载失败（getTempFileURL 抖动或网络问题），仅清前端显示');
    this.setData({ avatarUrl: '' });
    const app = getApp();
    if (app && app.globalData && app.globalData.userInfo) {
      app.globalData.userInfo.avatarUrl = '';
    }
  },

  // 取消编辑
  cancelEdit() {
    this.setData({
      showEditSheet: false,
      showUploadLoading: false,
    });
  },

  // 保存头像昵称
  async saveUserInfo() {
    const { editNickname, editAvatarUrl } = this.data;
    // 至少要填一个
    if (!editNickname.trim() && !editAvatarUrl) {
      wx.showToast({ title: '请选择头像或输入昵称', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '保存中...', mask: true });

    // 如果是本地临时文件（wxfile:// / http://tmp），先上传云存储，保存永久 cloud://
// 微信官方头像（https://thirdwx.qlogo.cn）直接可用
// 绝不能存 https://tcb.qcloud.la 临时链接，会过期
    let finalAvatarUrl = editAvatarUrl || '';
    const isLocalTemp = editAvatarUrl && !editAvatarUrl.startsWith('https://') && !editAvatarUrl.startsWith('cloud://');
    console.log('[头像] isLocalTemp:', isLocalTemp, '原始路径:', editAvatarUrl);
    if (isLocalTemp) {
      try {
        const fs = wx.getFileSystemManager();
        let filePathToUpload = editAvatarUrl;
        if (editAvatarUrl.startsWith('http://tmp/')) {
          const tmpPath = `${wx.env.USER_DATA_PATH}/avatar_upload_${Date.now()}.jpg`;
          const content = fs.readFileSync(editAvatarUrl, 'base64');
          fs.writeFileSync(tmpPath, content, 'base64');
          filePathToUpload = tmpPath;
        }
        const uploadRes = await wx.cloud.uploadFile({
          cloudPath: `avatars/${app.globalData.userInfo._id || Date.now()}.jpg`,
          filePath: filePathToUpload,
        });
        console.log('[头像] 上传 cloudPath:', uploadRes.fileID);
        // 关键：直接保存永久 cloud:// 协议 URL，不转临时 HTTPS（临时链接会过期）
        finalAvatarUrl = (uploadRes.fileID && uploadRes.fileID.startsWith('cloud://')) ? uploadRes.fileID : '';
        console.log('[头像] 上传分支 finalAvatarUrl:', finalAvatarUrl);
      } catch (e) {
        console.error('[我的] 上传头像失败', e);
        finalAvatarUrl = '';
      }
    }
    // cloud:// / https:// 微信头像直接保留（云函数会校验）

    console.log('[头像] 最终传给云函数的 avatarUrl:', finalAvatarUrl);

    try {
      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: {
          type: 'updateUserInfo',
          nickname: editNickname.trim(),
          avatarUrl: finalAvatarUrl,
        },
      });
      wx.hideLoading();
      if (res.result && res.result.success) {
        this.setData({
          nickname: editNickname.trim(),
          avatarUrl: finalAvatarUrl,
          isLoggedIn: true,
          isGuest: false,
          showEditSheet: false,
        });
        // 清除游客标记，同步全局状态
        app.globalData.isGuest = false;
        app.globalData.isActivated = true;
        wx.setStorageSync('safehut_is_guest', false);
        app.globalData.userInfo = res.result.data;
        wx.showToast({ title: '登录成功', icon: 'success' });
      } else {
        wx.showToast({ title: res.result?.errMsg || '保存失败', icon: 'none' });
      }
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '保存失败', icon: 'none' });
    }
  },

  // 一键登录：仅激活账户，不填昵称头像
  async quickActivate() {
    wx.showLoading({ title: '登录中...', mask: true });
    try {
      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: { type: 'activateAccount' },
      });
      wx.hideLoading();
      if (res.result && res.result.success) {
        let avatarUrl = res.result.data.avatarUrl || '';
        // cloud:// 格式的头像需转临时 URL
        if (avatarUrl.startsWith('cloud://')) {
          try {
            const urlRes = await wx.cloud.getTempFileURL({ fileList: [avatarUrl] });
            if (urlRes.fileList && urlRes.fileList[0] && urlRes.fileList[0].tempFileURL) {
              avatarUrl = urlRes.fileList[0].tempFileURL;
            }
          } catch (e) {
            console.error('获取头像临时链接失败', e);
          }
        }
        app.globalData.isGuest = false;
        app.globalData.isActivated = true;
        wx.setStorageSync('safehut_is_guest', false);
        app.globalData.userInfo = { ...res.result.data, avatarUrl };
        this.setData({
          nickname: res.result.data.nickname || '',
          avatarUrl,
          isLoggedIn: !!(res.result.data.nickname || res.result.data.avatarUrl),
          isGuest: false,
        });
        wx.showToast({ title: '登录成功', icon: 'success' });
      } else {
        wx.showToast({ title: res.result?.errMsg || '登录失败', icon: 'none' });
      }
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '登录失败', icon: 'none' });
    }
  },

  noop() {},

  goToFavorites() {
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可查看收藏的菜谱');
      return;
    }
    wx.navigateTo({ url: '/pages/favorites/index' });
  },

  goToLogs() {
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可查看做饭记录');
      return;
    }
    wx.navigateTo({ url: '/pages/logs/index' });
  },

  goToSettings() {
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可设置健康档案');
      return;
    }
    wx.navigateTo({ url: '/pages/onboarding/index?mode=edit' });
  },

  goToAllergies() {
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可设置忌口与过敏');
      return;
    }
    wx.navigateTo({ url: '/pages/allergies/index' });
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

  switchAccount() {
    wx.showModal({
      title: '切换账号',
      content: '确定要切换账号吗？当前数据将被清空。',
      success: async (res) => {
        if (res.confirm) {
          try {
            await wx.cloud.callFunction({
              name: 'userFunctions',
              data: { type: 'clearUserData' },
            });
            wx.clearStorageSync();
            app.globalData.userInfo = null;
            app.globalData.isActivated = false;
            app.globalData.isGuest = false;
            wx.reLaunch({ url: '/pages/onboarding/index' });
          } catch (e) {
            wx.showToast({ title: '切换失败', icon: 'none' });
          }
        }
      },
    });
  },

  goToHome() {
    wx.navigateTo({ url: '/pages/home/index' });
  },

  goToFridge() {
    wx.navigateTo({ url: '/pages/fridge/index' });
  },
});
