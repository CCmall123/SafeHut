const app = getApp();

const MEAL_TYPES = [
  { key: 'all', label: '全部' },
  { key: 'breakfast', label: '早餐' },
  { key: 'lunch', label: '午餐' },
  { key: 'dinner', label: '晚餐' },
];

Page({
  data: {
    wheelRotation: 0,
    spinDuration: 4,
    isSpinning: false,
    result: null,
    candidates: [],
    showPicker: false,
    selectableList: [],
    selectedIndices: [],
    selectedSet: {},
    wheelGradientStyle: '',
    wheelLinesStyle: '',
    segments: [],
    currentTargetIndex: 0,
    mealTypes: MEAL_TYPES,
    currentPickerMealType: 'all',
  },

  onLoad() {
    this._currentMealType = this.guessMealType();
    this.loadCandidates();
  },

  guessMealType() {
    const h = new Date().getHours();
    if (h >= 5 && h < 10) return 'breakfast';
    if (h >= 11 && h < 14) return 'lunch';
    if (h >= 17 && h < 21) return 'dinner';
    return 'all';
  },

  async loadCandidates(mealTypeOverride) {
    const mealType = mealTypeOverride !== undefined ? mealTypeOverride : (this._currentMealType || 'all');
    let candidates = [];
    try {
      const res = await wx.cloud.callFunction({
        name: 'mealFunctions',
        data: {
          type: 'getWheelPool',
          mealType: mealType,
        },
      });
      if (res.result && res.result.success && res.result.data && res.result.data.length > 0) {
        candidates = res.result.data;
      }
    } catch (e) {
      console.error('加载候选失败', e);
    }

    if (candidates.length === 0) {
      candidates = this.getDefaultCandidates();
    }

    this.setData({ selectableList: candidates });
    this.buildWheel(candidates.slice(0, 8));
  },

  getDefaultCandidates() {
    return [
      { name: '番茄炒蛋', _id: 'd1', difficulty: 1, prepMinutes: 5, cookMinutes: 10 },
      { name: '蒜蓉西兰花', _id: 'd2', difficulty: 1, prepMinutes: 5, cookMinutes: 8 },
      { name: '紫菜蛋花汤', _id: 'd3', difficulty: 1, prepMinutes: 3, cookMinutes: 10 },
      { name: '红烧肉', _id: 'd4', difficulty: 2, prepMinutes: 15, cookMinutes: 40 },
      { name: '清蒸鱼', _id: 'd5', difficulty: 2, prepMinutes: 10, cookMinutes: 15 },
      { name: '蛋炒饭', _id: 'd6', difficulty: 1, prepMinutes: 5, cookMinutes: 8 },
      { name: '宫保鸡丁', _id: 'd7', difficulty: 2, prepMinutes: 10, cookMinutes: 15 },
      { name: '麻婆豆腐', _id: 'd8', difficulty: 2, prepMinutes: 5, cookMinutes: 15 },
    ];
  },

  buildWheel(candidates) {
    if (!candidates || candidates.length === 0) return;

    const count = Math.min(candidates.length, 8);
    const items = candidates.slice(0, count);

    // 每个扇形的角度（包含间隔）
    const slotAngle = 360 / count;
    // 间隔角度
    const gapAngle = 3;
    // 扇形实际角度
    const segmentAngle = slotAngle - gapAngle;

    // 颜色
    const colors = ['#C8E4D4', '#E0EDE6', '#F0E8D8', '#D8ECD8', '#B8DCC8', '#D0E8D8', '#E4F0E8', '#CCDECE'];

    // 生成带间隔的 conic-gradient
    let gradientParts = [];
    for (let i = 0; i < count; i++) {
      const startAngle = i * slotAngle;
      const segEndAngle = startAngle + segmentAngle;
      gradientParts.push(`${colors[i % colors.length]} ${startAngle}deg ${segEndAngle}deg`);
    }
    const wheelGradientStyle = `background: conic-gradient(${gradientParts.join(', ')});`;

    // 转盘尺寸 280x280，中心点 (140, 140)
    const wheelSize = 280;
    const centerX = wheelSize / 2;
    const centerY = wheelSize / 2;
    // 文字距离中心约 90px
    const textRadius = 90;

    const segments = items.map((item, i) => {
      // 扇区中心角度（从顶部开始，顺时针排列）
      // 扇区 i 的中心在 i * slotAngle + segmentAngle / 2
      const segmentCenterAngle = i * slotAngle + segmentAngle / 2;
      // 转换为弧度（-90度偏移使 0 度在顶部）
      const angleRad = (segmentCenterAngle - 90) * Math.PI / 180;

      // 计算文字位置
      const textX = centerX + textRadius * Math.cos(angleRad);
      const textY = centerY + textRadius * Math.sin(angleRad);

      return {
        name: item.name,
        textX: textX,
        textY: textY,
        // 扇区信息（用于命中判断）
        slotStart: i * slotAngle,
        slotEnd: (i + 1) * slotAngle,
        slotCenter: segmentCenterAngle,
        segmentStart: i * slotAngle,
        segmentEnd: i * slotAngle + segmentAngle,
        recipe: item,
      };
    });

    // 存储 slotAngle 供 startSpin 使用
    this._slotAngle = slotAngle;
    this._segmentAngle = segmentAngle;
    this._gapAngle = gapAngle;

    this.setData({
      segments,
      candidates: items,
      wheelGradientStyle,
      wheelLinesStyle: '',
    });
  },

  startSpin() {
    if (this.data.isSpinning) return;

    const { candidates, segments } = this.data;
    if (!candidates || candidates.length === 0) {
      wx.showToast({ title: '请先添加菜品', icon: 'none' });
      return;
    }

    const count = segments.length;
    const targetIndex = Math.floor(Math.random() * count);
    const slotAngle = this._slotAngle || (360 / count);
    const segmentAngle = this._segmentAngle || (slotAngle - 3);

    // 扇区中心角度
    const segmentCenterAngle = targetIndex * slotAngle + segmentAngle / 2;

    // 转盘旋转：顺时针旋转使目标扇区到顶部指针位置
    // 扇区中心在 segmentCenterAngle，要转到顶部(0度)，需要旋转 360 - segmentCenterAngle
    const spins = 5 + Math.floor(Math.random() * 4);
    const totalRotation = spins * 360 + (360 - segmentCenterAngle);

    this.setData({
      wheelRotation: 0,
    });

    setTimeout(() => {
      this.setData({
        isSpinning: true,
        result: null,
        wheelRotation: totalRotation,
        spinDuration: 4,
        currentTargetIndex: targetIndex,
      });
    }, 50);

    setTimeout(() => {
      const result = candidates[targetIndex];
      if (result) {
        result.totalMinutes = (result.prepMinutes || 0) + (result.cookMinutes || 0);
        result.difficultyText = result.difficulty === 1 ? '简单' : result.difficulty === 2 ? '中等' : '较难';
      }
      this.setData({
        isSpinning: false,
        result: result || null,
      });
    }, 4500);
  },

  openPicker() {
    if (this.data.isSpinning) return;
    const selectableList = this.data.selectableList;
    if (!selectableList || selectableList.length === 0) {
      wx.showToast({ title: '暂无可选菜品', icon: 'none' });
      return;
    }
    // 弹窗打开时，餐次切换栏默认定位到当前时段（如晚餐）
    const pickerMealType = this._currentMealType || 'all';
    // 默认勾选当前转盘上的菜
    const currentCandidates = this.data.candidates || [];
    const selectedIndices = selectableList
      .map((item, i) => currentCandidates.find(c => c._id === item._id) !== undefined ? i : -1)
      .filter(i => i >= 0);
    if (selectedIndices.length === 0) {
      for (let i = 0; i < Math.min(selectableList.length, 8); i++) {
        selectedIndices.push(i);
      }
    }
    this.setData({
      showPicker: true,
      currentPickerMealType: pickerMealType,
      selectedIndices,
      selectedSet: this.toSelectedSet(selectedIndices),
    });
  },

  toSelectedSet(arr) {
    const set = {};
    arr.forEach(i => { set[i] = true; });
    return set;
  },

  closePicker() {
    this.setData({ showPicker: false });
  },

  switchPickerMealType(e) {
    const mealType = e.currentTarget.dataset.mealType;
    if (mealType === this.data.currentPickerMealType) return;
    this.setData({ currentPickerMealType: mealType, selectedIndices: [], selectedSet: {} });
    this.loadCandidates(mealType);
  },

  noop() {},

  toggleItem(e) {
    const index = e.currentTarget.dataset.index;
    const { selectedIndices } = this.data;
    if (selectedIndices.length >= 8 && !selectedIndices.includes(index)) {
      wx.showToast({ title: '最多选8道菜', icon: 'none' });
      return;
    }
    let newIndices;
    if (selectedIndices.includes(index)) {
      newIndices = selectedIndices.filter(i => i !== index);
    } else {
      newIndices = [...selectedIndices, index];
    }
    this.setData({
      selectedIndices: newIndices,
      selectedSet: this.toSelectedSet(newIndices),
    });
  },

  confirmPicker() {
    const { selectedIndices, selectableList } = this.data;
    if (selectedIndices.length === 0) {
      wx.showToast({ title: '请至少选择1道菜', icon: 'none' });
      return;
    }
    const selected = selectedIndices.map(i => selectableList[i]);
    this.setData({ showPicker: false, wheelRotation: 0 });
    this.buildWheel(selected);
    wx.showToast({ title: `已更换为${selected.length}道菜`, icon: 'none' });
  },

  goBack() {
    wx.navigateBack();
  },

  goToRecipe() {
    if (this.data.result) {
      wx.navigateTo({
        url: `/pages/recipe/index?id=${this.data.result._id}`,
      });
    }
  },
});
