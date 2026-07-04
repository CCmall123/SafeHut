const app = getApp();
const { getLunar, getWeekday, getGanZhi } = require('../../utils/lunar.js');

Page({
  data: {
    currentMeal: 'dinner',
    servings: 1,
    healthGoals: [
      { label: '轻食', value: 'light' },
      { label: '均衡', value: 'balance' },
      { label: '饱腹', value: 'filling' },
      { label: '增肌', value: 'muscle' },
    ],
    currentHealthGoal: { label: '均衡', value: 'balance' },
    tasteOptions: [
      { label: '清淡', value: 'light', icon: '🥦' },
      { label: '微辣', value: 'spicy', icon: '🌶️' },
      { label: '重口', value: 'heavy', icon: '🔥' },
      { label: '甜食', value: 'sweet', icon: '🍰' },
      { label: '酸甜', value: 'sour', icon: '🍋' },
    ],
    selectedTastes: [],
    tasteSelectedMap: {},
    isLoading: false,
    recommendation: null,
    showEmptyTip: false,
    emptyTipText: '',
    greetingText: '傍晚好',
    isGuest: false,
    // 过期相关
    hasExpired: false,
    expiredIngredients: [],
    warningTip: '',
    // 今日信息（时间/星期/农历/天气）
    currentHour: '--',
    currentMin: '--',
    currentSec: '--',
    colon1: ':',
    colon2: ':',
    currentTimeText: '',
    lunarText: '',
    weekdayText: '',
    dateText: '',
    dateCNText: '',
    ganzhiYear: '丙午年',
    festival: '',
    weatherEmoji: '🌿',
    weatherTemp: '',
    weatherDesc: '',
    weatherCity: '',
    weatherTip: '',
    weatherFeelsLike: '',
    weatherHumidity: '',
    weatherWind: '',
    weatherTrafficTip: '',
    weatherLocMode: '',
    weatherForecast: [],
    weatherUpdatedAt: '',
    weatherSource: '',
    cityPickerOpen: false,
    cityTreeArr: [],
    cityFlat: [],
    expandedProvinces: [], // 当前展开的省份列表
  },

  _clockTimer: null,
  _weatherFetched: false,

  onLoad() {
    this.updateGreeting();
    this.refreshGuestFlag();
    this.startClock();
  },

  onShow() {
    this.updateGreeting();
    this.refreshGuestFlag();
    this._checkUserActivation();
    // 重新挂载时钟：onHide 会清 timer，回到前台必须重建
    this.startClock();
    this.tickClock();
    if (!this._weatherFetched) this.fetchWeather();
  },

  onHide() {
    if (this._clockTimer) {
      clearInterval(this._clockTimer);
      this._clockTimer = null;
    }
  },

  onUnload() {
    if (this._clockTimer) {
      clearInterval(this._clockTimer);
      this._clockTimer = null;
    }
  },

  startClock() {
    this.tickClock();
    if (this._clockTimer) clearInterval(this._clockTimer);
    // 每秒更新（分钟 + 秒），保证时间实时；分钟跳变时刷新农历/星期
    let lastMin = -1;
    this._clockTimer = setInterval(() => {
      const m = new Date().getMinutes();
      if (m !== lastMin) {
        lastMin = m;
        this.tickClock(true);
      } else {
        this.tickClock(false);
      }
    }, 1000);
  },

  tickClock(refreshDate) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    // 满秒显示、半秒切换：靠字符物理变化，最稳
    const onSecondMark = now.getMilliseconds() < 500;
    const colonChar = onSecondMark ? ':' : ' ';
    this.setData({
      currentHour: hh,
      currentMin: mm,
      currentSec: ss,
      colon1: colonChar,
      colon2: colonChar,
      currentTimeText: `${hh}:${mm}:${ss}`,
    });
    if (refreshDate === false) return;
    const lunar = getLunar(now);
    const weekday = getWeekday(now);
    const m = now.getMonth() + 1;
    const d = now.getDate();
    const dateText = `${m}月${d}日`;
    const dateCNText = getGanZhi(now);
    const lunarText = lunar.fullName;
    const festival = lunar.festival || '';
    this.setData({
      lunarText,
      weekdayText: weekday,
      dateText,
      dateCNText,
      festival,
    });
  },

  fetchWeather() {
    if (!app.globalData.env) return;
    const CACHE_TTL_MS = 30 * 60 * 1000; // 30 分钟本地缓存
    const cacheKey = 'safehut_weather_payload';
    const locKey = 'safehut_weather_loc';

    const applyResult = (w, mode, fromCache) => {
      this._weatherFetched = true;
      // 优先用 LLM 给出的饮食建议（更贴合天气），其次用 tip，最后用交通提示
      const dietTip = (Array.isArray(w.dietTips) && w.dietTips.find(t => t && t.trim())) || '';
      const tip = dietTip || w.tip || w.trafficTip || '';
      this.setData({
        weatherEmoji: w.emoji || '🌤️',
        weatherTemp: w.tempC != null ? `${Math.round(w.tempC)}°` : '--',
        weatherDesc: w.desc || '',
        weatherCity: w.city || '',
        weatherTip: tip,
        weatherFeelsLike: w.feelsLikeC != null ? `体感 ${Math.round(w.feelsLikeC)}°` : '',
        weatherHumidity: w.humidity != null ? `湿度 ${Math.round(w.humidity)}%` : '',
        weatherWind: w.windDesc || '',
        weatherTrafficTip: w.trafficTip || '',
        weatherForecast: w.forecast || [],
        weatherUpdatedAt: fromCache ? '（缓存）' : '',
        weatherLocMode: mode,
        weatherSource: w.source || '',
      });
      // 给推荐函数用：3 天预报
      if (app && app.globalData) {
        app.globalData.weatherForecast = w.forecast || [];
      }
    };
    const applyFallback = (mode) => {
      this._weatherFetched = true;
      this.setData({
        weatherEmoji: '🌿',
        weatherTemp: '--',
        weatherDesc: mode === 'default' ? '点此选城市' : '暂不可用',
        weatherCity: '',
        weatherTip: '',
        weatherFeelsLike: '',
        weatherHumidity: '',
        weatherWind: '',
        weatherTrafficTip: '',
        weatherForecast: [],
        weatherUpdatedAt: '',
        weatherSource: '',
        weatherLocMode: mode,
      });
    };

    const persistCache = (payload, data) => {
      if (data && data.city) {
        wx.setStorageSync(locKey, {
          lat: payload.lat || null,
          lon: payload.lon || null,
          city: data.city,
          ts: Date.now(),
        });
      }
      if (data) {
        wx.setStorageSync(cacheKey, {
          payload,
          data,
          ts: Date.now(),
        });
      }
    };

    const callWeather = (payload, opts = {}) => {
      // 命中 TTL 内缓存直接用
      if (!opts.force) {
        const cached = wx.getStorageSync(cacheKey);
        if (cached && cached.payload && cached.data) {
          const sameTarget = JSON.stringify(cached.payload) === JSON.stringify(payload);
          if (sameTarget && Date.now() - cached.ts < CACHE_TTL_MS) {
            const mode = payload.city ? 'manual' : (payload.lat ? 'gps' : 'cache');
            applyResult(cached.data, mode, true);
            return;
          }
        }
      }
      wx.cloud.callFunction({
        name: 'mealFunctions',
        data: { type: 'getWeather', ...payload },
      }).then(res => {
        if (res && res.result && res.result.success && res.result.data) {
          const mode = payload.city ? 'manual' : (payload.lat ? 'gps' : 'cache');
          applyResult(res.result.data, mode, false);
          persistCache(payload, res.result.data);
        } else {
          // 云端失败但有缓存 → 降级到缓存显示
          const cached = wx.getStorageSync(cacheKey);
          if (cached && cached.data) {
            applyResult(cached.data, 'cache', true);
          } else {
            applyFallback('default');
          }
        }
      }).catch(() => {
        const cached = wx.getStorageSync(cacheKey);
        if (cached && cached.data) {
          applyResult(cached.data, 'cache', true);
        } else {
          applyFallback('default');
        }
      });
    };

    // 0. 用户曾手动选过城市 → 直接用它（用户偏好优先于自动定位，避免反复切换）
    const manualRaw = wx.getStorageSync('safehut_weather_manual_city');
    if (manualRaw) {
      // 兼容旧格式（直接是城市字符串）和新格式（{city, province}）
      let manual;
      try {
        const parsed = typeof manualRaw === 'string' ? JSON.parse(manualRaw) : manualRaw;
        manual = parsed && parsed.city ? parsed : { city: manualRaw, province: '' };
      } catch (e) {
        manual = { city: manualRaw, province: '' };
      }
      callWeather({ city: manual.city, province: manual.province });
      return;
    }

    // 1. 优先 wx.getLocation，定位更准
    wx.getLocation({
      type: 'gcj02',
      success: (loc) => {
        // 同步缓存坐标，便于失败时回退（与"恢复定位"行为对齐）
        wx.setStorageSync(locKey, {
          lat: loc.latitude,
          lon: loc.longitude,
          city: '',
          ts: Date.now(),
        });
        callWeather({ lat: loc.latitude, lon: loc.longitude });
      },
      fail: () => {
        // 2. 定位失败/拒绝：让用户主动选城市（不再静默用缓存坐标，避免与用户当前所在不一致）
        this.loadCityOptions();
        applyFallback('default');
      },
    });
  },

  onWeatherTap() {
    this.loadCityOptions();
    // 每次打开 picker 都优先展开当前选中城市所在的省份
    // 找不到时回退到「北京」
    const tree = this.data.cityTreeArr || [];
    const cur = this.data.weatherCity || '';
    let targetProvince = '';
    if (cur) {
      for (const p of tree) {
        const cities = p.cities || [];
        if (cities.some(c => c === cur || (c && c.key === cur) || (c && c.label === cur))) {
          targetProvince = p.provinceName;
          break;
        }
      }
    }
    if (!targetProvince && tree[0]) {
      targetProvince = tree[0].provinceName;
    }
    const expandedProvinces = targetProvince ? [targetProvince] : [];
    const annotated = this.buildAnnotatedTree(tree, expandedProvinces);
    this.setData({
      cityPickerOpen: true,
      expandedProvinces,
      cityTreeArr: annotated,
    });
    // 滚动到当前选中城市（下一帧生效，等 setData 渲染完）
    if (cur) {
      setTimeout(() => {
        // scroll-view 是 native 组件，boundingClientRect 拿不到内部节点
        // 用 scroll-into-view 直接定位到 #city-chip-{cur}
        this.setData({ cityScrollIntoView: 'city-chip-' + cur });
        // 清掉避免后续手动选择时还触发滚动
        setTimeout(() => {
          this.setData({ cityScrollIntoView: '' });
        }, 400);
      }, 80);
    }
  },

  loadCityOptions() {
    if (this.data.cityFlat && this.data.cityFlat.length) return;
    wx.cloud.callFunction({
      name: 'mealFunctions',
      data: { type: 'listWeatherCities' },
    }).then(res => {
      if (res && res.result && res.result.success && res.result.data) {
        const { tree, flat } = res.result.data;
        // 新结构：两级 省份 → [城市中文名]
        const cityTreeArr = Object.keys(tree || {}).map(provinceName => ({
          provinceName,
          cities: tree[provinceName] || [],
        }));
        const firstProvince = cityTreeArr[0]?.provinceName;
        const expandedProvinces = firstProvince ? [firstProvince] : [];
        const annotated = this.buildAnnotatedTree(cityTreeArr, expandedProvinces);
        this.setData({
          cityTreeArr: annotated,
          cityFlat: flat || [],
          expandedProvinces,
        });
      }
    }).catch((err) => {
      console.error('[cityPicker] load failed', err);
    });
  },

  buildAnnotatedTree(tree, expandedProvinces) {
    // 新结构：tree = [{ provinceName, cities: [城市中文名, ...] }, ...]
    // 直接渲染省份 + 地级市两级，无需 region 头部与消歧
    return (tree || []).map(p => ({
      provinceName: p.provinceName,
      cities: (p.cities || []).map(c => {
        // 兼容字符串（首次加载）与 {key,label}（二次进入）
        if (typeof c === 'string') return { key: c, label: c };
        if (c && typeof c === 'object' && c.key) {
          return { key: c.key, label: c.label || c.key };
        }
        return { key: String(c), label: String(c) };
      }),
      isOpen: (expandedProvinces || []).indexOf(p.provinceName) >= 0,
    }));
  },
  onToggleProvince(e) {
    const province = e.currentTarget.dataset.province;
    if (!province) return;
    const cur = this.data.expandedProvinces || [];
    const next = cur.includes(province) ? cur.filter(p => p !== province) : [...cur, province];
    this.setData({
      expandedProvinces: next,
      cityTreeArr: this.buildAnnotatedTree(this.data.cityTreeArr, next),
    });
  },

  onPickCity(e) {
    const city = e.currentTarget.dataset.city;
    const province = e.currentTarget.dataset.province || '';
    if (!city) return;
    wx.setStorageSync('safehut_weather_manual_city', JSON.stringify({ city, province }));
    // 立即更新卡片显示，避免等云函数回包前 UI 仍显示旧城市
    this.setData({ cityPickerOpen: false, weatherCity: city });
    this._weatherFetched = false;
    this.fetchWeather({ force: true });
  },

  onCloseCityPicker() {
    this.setData({ cityPickerOpen: false });
  },

  onClearManualCity() {
    wx.removeStorageSync('safehut_weather_manual_city');
    wx.removeStorageSync('safehut_weather_payload');
    this.setData({ cityPickerOpen: false });
    this._weatherFetched = false;
    this.fetchWeather({ force: true });
  },

  refreshGuestFlag() {
    const isGuest = !!(
      app.globalData.isGuest ||
      wx.getStorageSync('safehut_is_guest')
    );
    this.setData({ isGuest });
  },

  _checkUserActivation() {
    const app = getApp();
    const check = () => {
      // 已激活用户加载档案；未激活且非游客则跳转引导页
      if (app.globalData.isActivated === false && !app.globalData.isGuest) {
        wx.navigateTo({ url: '/pages/onboarding/index' });
      } else if (app.globalData.isActivated === true) {
        this.loadProfile();
      }
    };
    if (app.globalData.isActivated !== null) {
      check();
    } else {
      let retry = 0;
      const timer = setInterval(() => {
        retry++;
        if (app.globalData.isActivated !== null || retry > 20) {
          clearInterval(timer);
          check();
        }
      }, 200);
    }
  },

  onUserDataReady() {
    const app = getApp();
    if (app.globalData.isActivated === false && !app.globalData.isGuest) {
      wx.navigateTo({ url: '/pages/onboarding/index' });
    } else {
      this.loadProfile();
    }
  },

  updateGreeting() {
    const hour = new Date().getHours();
    let greeting = '傍晚好';
    if (hour >= 5 && hour < 11) greeting = '早晨好';
    else if (hour >= 11 && hour < 14) greeting = '中午好';
    else if (hour >= 14 && hour < 18) greeting = '下午好';
    else if (hour >= 18) greeting = '傍晚好';
    this.setData({ greetingText: greeting });
  },

  loadProfile() {
    const profile = app.globalData.userInfo;
    if (!profile) return;
    if (profile.healthGoal) {
      const goal = this.data.healthGoals.find(g => g.value === profile.healthGoal);
      if (goal) {
        this.setData({ currentHealthGoal: goal });
      }
    }
    if (profile.taste && Array.isArray(profile.taste)) {
      const map = {};
      profile.taste.forEach(t => { map[t] = true; });
      this.setData({ selectedTastes: profile.taste, tasteSelectedMap: map });
    }
  },

  selectMeal(e) {
    const meal = e.currentTarget.dataset.meal;
    this.setData({ currentMeal: meal });
  },

  selectServings(e) {
    const servings = parseInt(e.currentTarget.dataset.servings);
    this.setData({ servings });
  },

  selectHealthGoal(e) {
    const goal = this.data.healthGoals[e.detail.value];
    this.setData({ currentHealthGoal: goal });
  },

  toggleTaste(e) {
    const value = e.currentTarget.dataset.value;
    const map = { ...this.data.tasteSelectedMap };
    let selected;
    if (map[value]) {
      delete map[value];
      selected = this.data.selectedTastes.filter(t => t !== value);
    } else {
      map[value] = true;
      selected = [...this.data.selectedTastes, value];
    }
    this.setData({ tasteSelectedMap: map, selectedTastes: selected });
  },

  async doRecommend() {
    if (this.data.isLoading) return;
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可一键推荐菜品');
      return;
    }

    this.setData({ isLoading: true, recommendation: null, showEmptyTip: false });

    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: {
          type: 'recommendMeal',
          mealType: this.data.currentMeal,
          servings: this.data.servings,
          healthGoal: this.data.currentHealthGoal.value,
          tastes: this.data.selectedTastes,
          weatherForecast: (app.globalData && app.globalData.weatherForecast) || null,
        },
      });

      this.setData({ isLoading: false });

      if (res.result && res.result.success) {
        // 冰箱状态检查（先于推荐结果处理）
        if (res.result.fridgeWarning === 'hasExpired') {
          this.setData({
            hasExpired: true,
            expiredIngredients: res.result.expiredIngredients || [],
            warningTip: res.result.warningTip || '冰箱里有食材已过期，建议尽快处理',
          });
          // 即使有过期食材，也继续显示推荐结果
          if (res.result.data && res.result.data.primary) {
            this.setData({ recommendation: res.result.data, showEmptyTip: false });
          } else {
            this.setData({ recommendation: null, showEmptyTip: false });
          }
          return;
        }
        if (res.result.fridgeWarning) {
          this.setData({
            showEmptyTip: true,
            emptyTipText: res.result.tip + '\n\n' + res.result.suggestion,
            hasExpired: false,
            expiredIngredients: [],
          });
          return;
        }
        if (res.result.data && res.result.data.primary) {
          this.setData({
            recommendation: res.result.data,
            weatherTrend: res.result.data.weatherTrend || '',
            showEmptyTip: false,
            hasExpired: false,
            expiredIngredients: [],
          });
        } else {
          this.setData({
            showEmptyTip: true,
            emptyTipText: '当前条件暂无匹配菜谱，建议：\n① 添加更多食材\n② 放宽耗时限制\n③ 检查忌口设置',
            hasExpired: false,
            expiredIngredients: [],
          });
        }
      } else {
        wx.showToast({ title: res.result?.errMsg || '推荐失败', icon: 'none' });
      }
    } catch (e) {
      this.setData({ isLoading: false });
      wx.showToast({ title: '网络开小差了，请稍后再试', icon: 'none' });
    }
  },

  goToRecipe(e) {
    const recipeId = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/recipe/index?id=${recipeId}` });
  },

  goToWheel() {
    if (this.data.isGuest) {
      this._showGuestGuard('登录后即可使用转盘选菜');
      return;
    }
    wx.navigateTo({ url: '/pages/wheel/index' });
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

  goToFridge() {
    wx.navigateTo({ url: '/pages/fridge/index' });
  },

  goToProfile() {
    wx.navigateTo({ url: '/pages/profile/index' });
  },

  goToLogin() {
    wx.navigateTo({ url: '/pages/onboarding/index?mode=login' });
  },

  onCreateRecipe() {
    if (app && app.globalData && app.globalData.isGuest) {
      wx.showModal({
        title: '需要登录',
        content: '登录后即可使用「自己造菜」功能',
        confirmText: '去登录',
        success: (res) => {
          if (res.confirm) wx.navigateTo({ url: '/pages/onboarding/index?mode=login' });
        },
      });
      return;
    }
    wx.navigateTo({ url: '/pages/createRecipe/index' });
  },
});
