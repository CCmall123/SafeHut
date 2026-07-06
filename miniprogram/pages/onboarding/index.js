const app = getApp();

Page({
  data: {
    currentStep: 0,
    isEditMode: false,
    isLoginMode: false,
    form: {
      healthGoal: [false, false, false, false],
      allergy: [false, false, false, false, false, false],
      tools: [true, true, false, false, false, false],
      taste: [false, false, false, false, false],
      maxCookMinutes: 1, // 存索引: 0=15分钟, 1=30分钟, 2=45分钟, 3=60+分钟
    },

    // 登录弹窗状态
    showLoginSheet: false,
    loginNickname: '',
    loginAvatarUrl: '',
    
    // 健康目标选项
    healthOptions: ['轻食', '均衡', '饱腹', '增肌'],
    healthIcons: ['🥗', '🍱', '🍖', '💪'],
    healthDescs: ['控制热量', '营养搭配', '能量充沛', '高蛋白'],
    
    // 忌口选项
    allergyOptions: ['无忌口', '乳制品', '坚果', '海鲜', '麸质', '鸡蛋'],
    allergyIcons: ['✓', '🥛', '🥜', '🦐', '🌾', '🥚'],
    allergyDescs: ['不限制', '牛奶奶酪', '花生杏仁', '虾蟹鱼', '小麦大麦', '过敏'],
    
    // 厨具选项
    toolOptions: ['炒锅', '电饭煲', '平底锅', '砂锅', '微波炉', '空气炸锅'],
    toolIcons: ['🍳', '🍚', '🥘', '🥣', '⚡', '🫕'],
    toolDescs: ['日常炒菜', '煮饭煲汤', '煎蛋烙饼', '炖汤煲仔', '快速加热', '无油炸制'],
    
    // 口味选项
    tasteOptions: ['清淡', '微辣', '重口', '甜食', '酸甜'],
    tasteIcons: ['🥦', '🌶️', '🔥', '🍰', '🍋'],
    tasteDescs: ['少油少盐', '微微刺激', '浓郁入味', '甜蜜治愈', '开胃爽口'],
    
    // 烹饪时间选项
    timeOptions: ['15分钟', '30分钟', '45分钟', '60分钟以上'],
    timeIcons: ['⚡', '⏱️', '🕐', '🔄'],
    timeDescs: ['快手简餐', '家常便饭', '稍费心思', '从容不迫'],
  },

  onLoad(options) {
    console.log('引导页加载', options);
    if (options.mode === 'edit') {
      this.setData({ isEditMode: true });
      wx.setNavigationBarTitle({ title: '编辑档案' });
      this.loadCurrentProfile();
    } else if (options.mode === 'login') {
      // 从「我的」页面点击登录进来，标记为登录模式
      this.setData({ isLoginMode: true });
      // 已激活用户：直接跳转首页，不需要任何界面
      if (app.globalData.isActivated) {
        wx.switchTab({ url: '/pages/home/index' });
      }
    }
  },

  goBack() {
    wx.navigateBack();
  },

  async loadCurrentProfile() {
    const profile = app.globalData.userInfo;
    if (profile) {
      // 解析健康目标（支持多选）
      const healthGoalMap = { 'light': 0, 'balance': 1, 'filling': 2, 'muscle': 3 };
      const healthGoal = [false, false, false, false];
      if (profile.healthGoal && Array.isArray(profile.healthGoal)) {
        profile.healthGoal.forEach(g => {
          if (healthGoalMap[g] !== undefined) {
            healthGoal[healthGoalMap[g]] = true;
          }
        });
      } else if (profile.healthGoal && healthGoalMap[profile.healthGoal] !== undefined) {
        // 兼容单选格式
        healthGoal[healthGoalMap[profile.healthGoal]] = true;
      }
      
      // 解析忌口
      const allergy = this.data.allergyOptions.map(a => {
        if (a === '无忌口') return false;
        return profile.allergies && profile.allergies.includes(a);
      });
      
      // 解析厨具
      const tools = this.data.toolOptions.map((t, i) => {
        return profile.tools && profile.tools.includes(t);
      });
      
      // 解析口味偏好
      const tasteMap = { 'light': 0, 'spicy': 1, 'heavy': 2, 'sweet': 3, 'sour': 4 };
      const taste = [false, false, false, false, false];
      if (profile.taste && Array.isArray(profile.taste)) {
        profile.taste.forEach(t => {
          if (tasteMap[t] !== undefined) {
            taste[tasteMap[t]] = true;
          }
        });
      }
      
      // 解析烹饪时间（分钟转索引）
      const timeMap = { 15: 0, 30: 1, 45: 2, 60: 3 };
      const maxCookMinutes = timeMap[profile.maxCookMinutes] !== undefined 
        ? timeMap[profile.maxCookMinutes] 
        : 1; // 默认30分钟
      
      this.setData({
        'form.healthGoal': healthGoal,
        'form.allergy': allergy,
        'form.tools': tools,
        'form.taste': taste,
        'form.maxCookMinutes': maxCookMinutes,
      });
    }
  },

  // 切换健康目标（多选）
  toggleHealth(e) {
    const idx = parseInt(e.currentTarget.dataset.idx);
    const form = this.data.form;
    form.healthGoal[idx] = !form.healthGoal[idx];
    this.setData({ form });
  },

  // 切换忌口（多选）
  toggleAllergy(e) {
    const idx = parseInt(e.currentTarget.dataset.idx);
    const form = this.data.form;
    
    // 如果点击"无忌口"，取消其他选择
    if (idx === 0) {
      form.allergy = form.allergy.map((v, i) => i === 0);
    } else {
      // 取消"无忌口"
      form.allergy[0] = false;
      form.allergy[idx] = !form.allergy[idx];
    }
    this.setData({ form });
  },

  // 切换厨具（多选）
  toggleTool(e) {
    const idx = parseInt(e.currentTarget.dataset.idx);
    const form = this.data.form;
    form.tools[idx] = !form.tools[idx];
    this.setData({ form });
  },

  // 切换口味（多选）
  toggleTaste(e) {
    const idx = parseInt(e.currentTarget.dataset.idx);
    const form = this.data.form;
    form.taste[idx] = !form.taste[idx];
    this.setData({ form });
  },

  // 切换烹饪时间（单选）
  selectTime(e) {
    const idx = parseInt(e.currentTarget.dataset.idx);
    const form = this.data.form;
    // 存索引: 0=15分钟, 1=30分钟, 2=45分钟, 3=60+分钟
    form.maxCookMinutes = idx;
    this.setData({ form });
  },

  nextStep() {
    const step = this.data.currentStep;
    if (step === 0) {
      // 欢迎页跳过登录，直接去首页
      wx.switchTab({ url: '/pages/home/index' });
    } else if (step < 6) {
      this.setData({ currentStep: step + 1 });
    } else {
      this.complete();
    }
  },

  prevStep() {
    const step = this.data.currentStep;
    if (step > 1) {
      this.setData({ currentStep: step - 1 });
    }
  },

  // 微信一键登录：已激活老用户直接登录，新用户弹出表单
  async onWxLoginTap() {
    wx.showLoading({ title: '登录中...', mask: true });

    try {
      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: { type: 'getOrCreateUser' },
      });
      wx.hideLoading();
      if (res.result && res.result.success && res.result.data) {
        const user = res.result.data;
        // 老用户已有昵称或头像：直接激活，跳转首页
        if (user.nickname || user.avatarUrl || user.isActivated) {
          // 只做激活，头像交给 profile 页的 chooseAvatar 处理
          app.globalData.userInfo = user;
          app.globalData.isActivated = true;
          app.globalData.isGuest = false;
          wx.setStorageSync('safehut_is_guest', false);
          wx.showToast({ title: '登录成功', icon: 'success' });
          setTimeout(() => {
            wx.switchTab({ url: '/pages/home/index' });
            setTimeout(() => {
              wx.navigateTo({ url: '/pages/profile/index' });
            }, 100);
          }, 1200);
        } else {
          // 新用户：弹出表单填写昵称头像
          let loginAvatar = user.avatarUrl || '';
          if (loginAvatar.startsWith('http://tmp/') || loginAvatar.startsWith('wxfile://')) {
            loginAvatar = '';
          }
          this.setData({
            showLoginSheet: true,
            loginNickname: user.nickname || '',
            loginAvatarUrl: loginAvatar || '',
          });
        }
      } else {
        wx.showToast({ title: '登录失败', icon: 'none' });
      }
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '登录失败', icon: 'none' });
    }
  },

  // 登录弹窗：选择微信头像，同步等待上传云存储完成后再打开编辑预览
  async onLoginChooseAvatar(e) {
    const { avatarUrl } = e.detail;
    if (!avatarUrl) return;

    this.setData({ uploadingAvatar: true });

    let finalUrl = '';
    try {
      finalUrl = avatarUrl.startsWith('cloud://')
        ? avatarUrl
        : await this._uploadAvatarToCloud(avatarUrl);
    } catch (err) {
      console.error('[登录头像] 选择失败:', err);
    }

    this.setData({
      loginAvatarUrl: finalUrl || avatarUrl,
      uploadingAvatar: false,
    });
  },

  // 将头像文件上传云存储，返回 cloud:// 永久 URL
  async _uploadAvatarToCloud(filePath) {
    try {
      const app = getApp();
      let pathToUpload = filePath;

      if (filePath.startsWith('http://tmp/')) {
        const fs = wx.getFileSystemManager();
        const tmpPath = `${wx.env.USER_DATA_PATH}/login_avatar_${Date.now()}.jpg`;
        const content = fs.readFileSync(filePath, 'base64');
        fs.writeFileSync(tmpPath, content, 'base64');
        pathToUpload = tmpPath;
      }

      const uploadRes = await wx.cloud.uploadFile({
        cloudPath: `avatars/${app.globalData.userInfo?._id || Date.now()}.jpg`,
        filePath: pathToUpload,
      });

      if (uploadRes.fileID && uploadRes.fileID.startsWith('cloud://')) {
        console.log('[登录头像] 上传成功:', uploadRes.fileID);
        return uploadRes.fileID;
      }
      return null;
    } catch (e) {
      console.error('[登录头像] 上传失败:', e);
      return null;
    }
  },

  // 登录弹窗：昵称输入
  onLoginNicknameInput(e) {
    this.setData({ loginNickname: e.detail.value });
  },

  // 登录弹窗：取消
  cancelLoginSheet() {
    this.setData({ showLoginSheet: false });
  },

  // 登录弹窗：确认登录
  async confirmLogin() {
    const { loginNickname, loginAvatarUrl } = this.data;

    // 校验：至少填一个
    if (!loginNickname.trim() && !loginAvatarUrl) {
      wx.showToast({ title: '请选择头像或输入昵称', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '登录中...', mask: true });

    // 临时文件上传到云存储
    let finalAvatarUrl = loginAvatarUrl || '';
    if (loginAvatarUrl && !loginAvatarUrl.startsWith('http') && !loginAvatarUrl.startsWith('cloud://')) {
      try {
        const uploadRes = await wx.cloud.uploadFile({
          cloudPath: `avatars/${app.globalData.userInfo?._id || Date.now()}.jpg`,
          filePath: loginAvatarUrl,
        });
        finalAvatarUrl = uploadRes.fileID;
      } catch (e) {
        console.error('上传头像失败', e);
        finalAvatarUrl = '';
      }
    }

    try {
      const result = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: {
          type: 'updateUserInfo',
          nickname: loginNickname.trim(),
          avatarUrl: finalAvatarUrl,
        },
      });
      wx.hideLoading();
      if (result.result && result.result.success) {
        app.globalData.userInfo = result.result.data;
        app.globalData.isActivated = true;
        app.globalData.isGuest = false;
        wx.setStorageSync('safehut_is_guest', false);
        this.setData({ showLoginSheet: false });
        wx.showToast({ title: '登录成功', icon: 'success' });
        // 已激活过的老用户：直接显示完成页并跳转首页
        // 未激活的新用户：进入偏好设置流程
        if (result.result.data.isActivated === true) {
          this.setData({ currentStep: 6 });
          setTimeout(() => this.goHome(), 1200);
        } else {
          this.setData({ currentStep: 1 });
        }
      } else {
        wx.showToast({ title: result.result?.errMsg || '登录失败', icon: 'none' });
      }
    } catch (e) {
      wx.hideLoading();
      console.error('登录失败', e);
      wx.showToast({ title: '登录失败', icon: 'none' });
    }
  },

  noop() {},

  // 跳过登录，直接去首页
  async onSkipTap() {
    app.globalData.isGuest = true;
    wx.setStorageSync('safehut_is_guest', true);
    // 清掉云端可能遗留的昵称/头像，防止 profile 仍显示旧数据
    try {
      await wx.cloud.callFunction({
        name: 'userFunctions',
        data: { type: 'clearGuestData' },
      });
    } catch (e) {
      console.error('清游客数据失败', e);
    }
    wx.switchTab({ url: '/pages/home/index' });
  },

  async complete() {
    await this.saveProfile();
    this.setData({ currentStep: 6 });
  },

  async saveProfile() {
    try {
      // 解析健康目标（支持多选）
      const healthMap = ['light', 'balance', 'filling', 'muscle'];
      const healthGoal = this.data.form.healthGoal
        .map((v, i) => v ? healthMap[i] : null)
        .filter(v => v !== null);
      
      // 解析忌口
      const allergies = this.data.allergyOptions.filter((a, i) => {
        if (i === 0) return false;
        return this.data.form.allergy[i];
      });
      
      // 解析厨具
      const tools = this.data.toolOptions.filter((t, i) => this.data.form.tools[i]);
      
      // 解析口味偏好
      const tasteMap = ['light', 'spicy', 'heavy', 'sweet', 'sour'];
      const taste = this.data.form.taste
        .map((v, i) => v ? tasteMap[i] : null)
        .filter(v => v !== null);
      
      const profile = {
        healthGoal,
        allergies,
        tools,
        taste,
        // 索引转分钟: 0→15, 1→30, 2→45, 3→60
        maxCookMinutes: [15, 30, 45, 60][this.data.form.maxCookMinutes] || 30,
      };

      const res = await wx.cloud.callFunction({
        name: 'userFunctions',
        data: {
          type: 'updateProfile',
          profile,
        },
      });
      if (res.result && res.result.success) {
        app.globalData.userInfo = res.result.data;
        app.globalData.isActivated = true;
        app.globalData.isGuest = false;
        wx.setStorageSync('safehut_is_guest', false);
      }
    } catch (e) {
      console.error('保存档案失败', e);
    }
  },

  goHome() {
    if (this.data.isEditMode) {
      wx.navigateBack();
    } else if (this.data.isLoginMode) {
      // 从「我的」登录进来，完成后返回上一页
      wx.navigateBack();
    } else {
      wx.switchTab({ url: '/pages/home/index' });
    }
  },
});
