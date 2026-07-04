const RECIPE_NAMES = [
  '番茄炒蛋', '蒜蓉西兰花', '番茄牛腩煲', '紫菜蛋花汤', '清炒时蔬',
  '红烧肉', '蛋炒饭', '宫保鸡丁', '麻婆豆腐', '可乐鸡翅',
  '酸辣土豆丝', '冬瓜排骨汤', '青椒肉丝', '清蒸鱼', '凉拌黄瓜',
  '西红柿鸡蛋面', '香煎三文鱼', '玉米排骨汤', '蒜蓉蒸虾', '肉末豆腐',
  '鸡蛋饼', '小米粥', '燕麦牛奶', '葱油拌面', '豆浆煮蛋',
];

const CLOUD_PATH_PREFIX = 'recipe-images/food/';

Page({
  data: {
    total: RECIPE_NAMES.length,
    doneCount: 0,
    failCount: 0,
    status: '加载中…',
    running: false,
    progress: 0,
    currentRecipe: '',
    currentIndex: 0,
    recipes: [],
    logs: [],
  },

  onLoad() {
    this.loadRecipes();
  },

  loadRecipes() {
    const db = wx.cloud.database();
    // 一次性拉完所有菜谱（默认 get 仅返回 20 条，必须翻页）
    const fetchAll = async () => {
      const all = [];
      let skip = 0;
      const PAGE = 20;
      while (true) {
        const res = await db.collection('recipes')
          .field({ name: true, imageUrl: true })
          .skip(skip)
          .limit(PAGE)
          .get();
        const rows = res.data || [];
        all.push(...rows);
        if (rows.length < PAGE) break;
        skip += PAGE;
        if (skip > 500) break; // 安全保险
      }
      return all;
    };

    fetchAll().then(allRecipes => {
      const recipeMap = {};
      allRecipes.forEach(r => { recipeMap[r.name] = r; });

      const list = RECIPE_NAMES.map((name, idx) => {
        const recipe = recipeMap[name];
        return {
          name,
          index: idx + 1,
          hasImage: !!(recipe && recipe.imageUrl && recipe.imageUrl.startsWith('cloud://')),
          recipeId: recipe ? recipe._id : null,
          imageUrl: recipe ? recipe.imageUrl : null,
        };
      });

      const doneCount = list.filter(r => r.hasImage).length;
      const failCount = list.filter(r => !r.recipeId).length;

      this.setData({
        recipes: list,
        doneCount,
        failCount,
        progress: Math.round((doneCount / RECIPE_NAMES.length) * 100),
        status: `就绪：${doneCount}/${RECIPE_NAMES.length} 已上传，${failCount} 菜谱不存在`,
      });
    }).catch(err => {
      this.setData({ status: '加载菜谱失败: ' + err.message });
    });
  },

  addLog(msg) {
    const ts = new Date().toLocaleTimeString();
    this.setData({ logs: [].concat(this.data.logs.slice(-49), [`[${ts}] ${msg}`]) });
  },

  showLog() {
    wx.showModal({
      title: '处理日志',
      content: this.data.logs.join('\n') || '暂无日志',
      showCancel: false,
    });
  },

  stopUpload() {
    this._stopFlag = true;
    this.setData({ running: false, status: '停止中…' });
  },

  // 选择单张图片（自动匹配菜名）
  chooseImage() {
    const self = this;
    self.setData({ running: true });

    // 使用 chooseFile 可在开发者工具模拟器中直接选本地文件
    wx.chooseFile({
      count: 1,
      type: 'image',
      success(res) {
        const file = res.tempFiles[0];
        if (!file) {
          self.setData({ running: false, status: '未选中文件' });
          return;
        }

        // 从文件名提取菜名（去掉扩展名）
        let fileName = file.name.replace(/\.[^.]+$/, '');
        self.setData({ status: `已选: ${file.name}，请确认菜名` });

        // 模糊匹配
        const exact = RECIPE_NAMES.find(n => n === fileName);
        const partial = RECIPE_NAMES.find(n => n.includes(fileName) || fileName.includes(n));

        let matched = exact || partial;

        if (matched) {
          self._confirmAndUpload(matched, file.path, fileName);
        } else {
          // 列出候选菜名供选择
          const candidates = RECIPE_NAMES.join('\n');
          wx.showModal({
            title: '未自动匹配到菜名',
            content: `文件名"${fileName}"未匹配。\n\n请从以下列表中确认菜名：\n${candidates}`,
            editable: true,
            placeholderText: '请输入正确的菜名',
            success(modalRes) {
              if (!modalRes.confirm || !modalRes.content) {
                self.setData({ running: false, status: '已取消' });
                return;
              }
              const inputName = modalRes.content.trim();
              const confirmMatch = RECIPE_NAMES.find(n => n === inputName);
              if (!confirmMatch) {
                wx.showModal({ title: '错误', content: `"${inputName}" 不在菜谱列表中`, showCancel: false });
                self.setData({ running: false, status: '菜名错误' });
                return;
              }
              self._confirmAndUpload(confirmMatch, file.path, inputName);
            },
          });
        }
      },
      fail(err) {
        // 降级为 chooseImage（选相册）
        if (err.errMsg && (err.errMsg.indexOf('not supported') !== -1 || err.errMsg.indexOf('not exist') !== -1)) {
          self._chooseFromAlbum();
        } else if (err.errMsg && err.errMsg.indexOf('cancel') !== -1) {
          self.setData({ running: false, status: '已取消' });
        } else {
          self.setData({ running: false, status: '选择失败: ' + err.errMsg });
        }
      },
    });
  },

  _chooseFromAlbum() {
    const self = this;
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album'],
      success(res) {
        const tmpPath = res.tempFilePaths[0];
        self.setData({ status: '请输入对应菜名' });
        self._promptRecipeName(tmpPath);
      },
      fail(err) {
        self.setData({ running: false, status: err.errMsg && err.errMsg.indexOf('cancel') !== -1 ? '已取消' : '选择失败: ' + err.errMsg });
      },
    });
  },

  _promptRecipeName(tmpPath) {
    const self = this;
    const options = RECIPE_NAMES.map((n, i) => `${i + 1}. ${n}`).join('\n');
    wx.showModal({
      title: '选择菜名',
      content: `请输入图片对应的菜名：\n${options}`,
      editable: true,
      placeholderText: '输入菜名',
      success(modalRes) {
        if (!modalRes.confirm || !modalRes.content) {
          self.setData({ running: false, status: '已取消' });
          return;
        }
        const inputName = modalRes.content.trim();
        const matched = RECIPE_NAMES.find(n => n === inputName);
        if (!matched) {
          wx.showModal({ title: '错误', content: `"${inputName}" 不在菜谱列表中`, showCancel: false });
          self.setData({ running: false, status: '菜名错误' });
          return;
        }
        self._confirmAndUpload(matched, tmpPath, inputName);
      },
    });
  },

  _confirmAndUpload(name, tmpPath, displayName) {
    const self = this;
    wx.showModal({
      title: '确认上传',
      content: `将 "${displayName}.jpg" 上传到云存储并更新数据库`,
      success(confirm) {
        if (!confirm.confirm) {
          self.setData({ running: false, status: '已取消' });
          return;
        }
        self.uploadOne(name, tmpPath);
      },
    });
  },

  // 自动模式：一次性选多张图，按文件名匹配并依次上传
  startAutoUpload() {
    const self = this;
    const missing = this.data.recipes.filter(r => r.recipeId && !r.hasImage);
    if (missing.length === 0) {
      wx.showModal({ title: '提示', content: '所有菜谱都已上传图片，无需重复操作', showCancel: false });
      return;
    }
    wx.showModal({
      title: '确认开始批量上传？',
      content: `共 ${missing.length} 道菜缺图。点确定后请一次性选择对应数量的图片（文件名与菜名匹配，如「番茄炒蛋.jpg」），系统会按文件名自动分配。`,
      success: confirm => {
        if (!confirm.confirm) return;
        self._pickBatch(missing);
      },
    });
  },

  // 一次性选多张图，按文件名匹配
  _pickBatch(missing) {
    const self = this;
    const names = missing.map(m => m.name);
    self.setData({ running: true, status: `请选择 ${missing.length} 张图片…` });

    // files: [{ path, name?, size? }]
    const onPicked = files => {
      self._batchMap = {};
      const unmatchedFiles = [];
      files.forEach(f => {
        const rawPath = f.path || f.tempFilePath || '';
        // 优先用 f.name（PC 端有），没有则从路径末尾提取
        let fileName = (f.name || '').replace(/\.[^.]+$/, '');
        if (!fileName) {
          fileName = rawPath.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
          // 临时路径里有 wx_/tmp 这种 hash 前缀也去不掉，但只要文件被改名过会保留原名
        }
        const matched = names.find(n => n === fileName || n.includes(fileName) || fileName.includes(n));
        if (matched) {
          if (!self._batchMap[matched]) self._batchMap[matched] = rawPath;
        } else {
          unmatchedFiles.push(fileName || rawPath);
        }
      });

      const matchedCount = Object.keys(self._batchMap).length;
      if (matchedCount === 0) {
        const sample = files.slice(0, 5).map(f => {
          const n = (f.name || '').replace(/\.[^.]+$/, '') || (f.path || '').replace(/^.*[\\/]/, '');
          return n;
        }).join('、');
        wx.showModal({
          title: '没有匹配的菜名',
          content: `选了 ${files.length} 张图，但文件名都不在菜谱列表中。\n\n期望文件名示例：番茄炒蛋、蒜蓉西兰花…\n\n实际文件名：${sample || '无'}\n\n未匹配数：${unmatchedFiles.length}`,
          showCancel: false,
        });
        self.setData({ running: false, status: '没有匹配的菜名，已停止' });
        return;
      }

      const unmatchedRequired = missing.filter(m => !self._batchMap[m.name]);
      wx.showModal({
        title: '准备上传',
        content: `已匹配 ${matchedCount}/${missing.length} 道菜。\n` +
          (unmatchedRequired.length ? `未匹配：${unmatchedRequired.map(m => m.name).slice(0, 5).join('、')}\n` : '') +
          `继续上传？`,
        success: r => {
          if (!r.confirm) {
            self.setData({ running: false, status: '已取消' });
            return;
          }
          self._stopFlag = false;
          self._autoQueue = missing.map(m => m.name).filter(n => self._batchMap[n]);
          self._autoIdx = 0;
          self._processBatch();
        },
      });
    };

    if (typeof wx.chooseFile === 'function') {
      wx.chooseFile({
        count: Math.min(missing.length, 100),
        type: 'image',
        success: res => onPicked(res.tempFiles || []),
        fail: err => {
          if (err.errMsg && err.errMsg.indexOf('cancel') !== -1) {
            self.setData({ running: false, status: '已取消' });
          } else {
            self.setData({ running: false, status: '选择失败: ' + (err.errMsg || '未知') });
          }
        },
      });
    } else if (typeof wx.chooseMessageFile === 'function') {
      wx.chooseMessageFile({
        count: Math.min(missing.length, 100),
        type: 'image',
        success: res => onPicked(res.tempFiles || []),
        fail: err => {
          if (err.errMsg && err.errMsg.indexOf('cancel') !== -1) {
            self.setData({ running: false, status: '已取消' });
          } else {
            self.setData({ running: false, status: '选择失败: ' + (err.errMsg || '未知') });
          }
        },
      });
    } else {
      wx.showModal({
        title: '当前环境不支持批量选择',
        content: '请使用微信开发者工具运行此页面，或用「选择菜品图片」按钮逐张处理。',
        showCancel: false,
      });
      self.setData({ running: false, status: '当前环境不支持批量选择' });
    }
  },

  // 批量上传主循环
  _processBatch() {
    if (this._stopFlag) {
      this.setData({ running: false, status: '已停止' });
      return;
    }
    const idx = this._autoIdx;
    const queue = this._autoQueue;
    if (idx >= queue.length) {
      this.setData({ running: false, status: '全部处理完成！' });
      wx.showToast({ title: '全部完成', icon: 'success' });
      this.loadRecipes();
      return;
    }
    const name = queue[idx];
    const filePath = this._batchMap[name];
    this.setData({
      currentRecipe: name,
      currentIndex: idx + 1,
      status: `[${idx + 1}/${queue.length}] 上传 ${name}…`,
    });
    const self = this;
    this.uploadOne(name, filePath, () => {
      self._autoIdx++;
      setTimeout(() => self._processBatch(), 300);
    });
  },

  // 旧逻辑保留：单张选择模式（防止调用方引用）
  _processNext() {
    if (this._stopFlag) {
      this.setData({ running: false, status: '已停止' });
      return;
    }
    const idx = this._autoIdx;
    const queue = this._autoQueue;
    if (idx >= queue.length) {
      this.setData({ running: false, status: '全部处理完成！' });
      wx.showToast({ title: '全部完成', icon: 'success' });
      return;
    }
    const name = queue[idx];
    this.setData({
      running: true,
      currentRecipe: name,
      currentIndex: idx + 1,
      status: `[${idx + 1}/${queue.length}] 请选择 "${name}" 的图片`,
    });

    const self = this;
    if (typeof wx.chooseFile !== 'function') {
      wx.showModal({
        title: '当前环境不支持',
        content: '请使用微信开发者工具运行此页面，或用「选择菜品图片」按钮逐张处理。',
        showCancel: false,
      });
      self.setData({ running: false, status: '当前环境不支持' });
      self._stopFlag = true;
      return;
    }
    wx.chooseFile({
      count: 1,
      type: 'image',
      success(res) {
        const file = res.tempFiles[0];
        if (!file) {
          self.addLog(`[${idx + 1}] ${name} - 未选中文件`);
          self._stopFlag = true;
          self.setData({ running: false, status: '已停止' });
          return;
        }
        // 验证文件名匹配
        const fileName = file.name.replace(/\.[^.]+$/, '');
        const matched = RECIPE_NAMES.find(n => n === fileName || n.includes(fileName) || fileName.includes(n));
        if (!matched) {
          wx.showModal({
            title: '文件名不匹配',
            content: `选择的文件名"${fileName}"与当前菜名"${name}"不匹配，是否仍上传给"${name}"？`,
            success(modalRes) {
              if (modalRes.confirm) {
                self.uploadOne(name, file.path, () => {
                  self._autoIdx++;
                  setTimeout(() => self._processNext(), 300);
                });
              } else {
                self._stopFlag = true;
                self.setData({ running: false, status: '已停止' });
              }
            },
          });
          return;
        }
        self.uploadOne(name, file.path, () => {
          self._autoIdx++;
          setTimeout(() => self._processNext(), 300);
        });
      },
      fail(err) {
        if (err.errMsg && err.errMsg.indexOf('cancel') !== -1) {
          self.addLog(`[${idx + 1}] ${name} - 用户取消`);
          self.setData({ running: false, status: '用户取消，已停止' });
          self._stopFlag = true;
        } else {
          self.addLog(`[${idx + 1}] ${name} - 选择失败: ${err.errMsg}`);
          self.setData({ running: false, status: '选择失败' });
          self._stopFlag = true;
        }
      },
    });
  },

  uploadOne(name, tmpPath, callback) {
    const self = this;
    const recipe = this.data.recipes.find(r => r.name === name);
    if (!recipe || !recipe.recipeId) {
      this.addLog(`${name} - 菜谱不存在`);
      this.setData({ failCount: this.data.failCount + 1 });
      if (callback) callback();
      return;
    }

    const cloudPath = CLOUD_PATH_PREFIX + name + '.jpg';
    this.setData({ status: `上传中: ${name}…` });

    wx.cloud.uploadFile({
      cloudPath,
      filePath: tmpPath,
    }).then(uploadRes => {
      const fileID = uploadRes.fileID;
      self.addLog(`✓ ${name} → ${cloudPath}`);

      // 通过云函数写库（避开前端 write 权限限制）
      return wx.cloud.callFunction({
        name: 'uploadRecipeImages',
        data: { type: 'updateImageUrl', name, fileID },
      }).then(callRes => {
        const r = callRes.result || {};
        if (!r.success) throw new Error(r.errMsg || '云函数写库失败');
        return r;
      });
    }).then((r) => {
      const fileID = r.fileID;
      const updated = self.data.recipes.map(rr =>
        rr.name === name ? Object.assign({}, rr, { hasImage: true, imageUrl: fileID }) : rr
      );
      self.setData({
        recipes: updated,
        doneCount: self.data.doneCount + 1,
        progress: Math.round((self.data.doneCount + 1) / RECIPE_NAMES.length * 100),
        status: `✓ ${name} 已完成`,
      });
      if (callback) callback();
    }).catch(err => {
      self.addLog(`✗ ${name}: ${err.message || err.errMsg}`);
      self.setData({ failCount: self.data.failCount + 1 });
      if (callback) callback();
    });
  },
});
