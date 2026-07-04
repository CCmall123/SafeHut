// miniprogram/pages/upload-images/index.js
// 一次性脚本：从 miniprogram/images/food/ 读取本地图片，批量上传到云存储

var NAME_TO_PINYIN = {
  '番茄炒蛋': 'fanqiechaodan',
  '蒜蓉西兰花': 'suanrongxilanhua',
  '番茄牛腩煲': 'fanqieniunan',
  '紫菜蛋花汤': 'zicaidanhuatang',
  '清炒时蔬': 'qingchaoshishu',
  '红烧肉': 'hongshaorou',
  '蛋炒饭': 'dachaofan',
  '宫保鸡丁': 'gongbaojiding',
  '麻婆豆腐': 'mapodoufu',
  '可乐鸡翅': 'kelejichi',
  '酸辣土豆丝': 'suanlatudousi',
  '冬瓜排骨汤': 'dongguapaigutang',
  '青椒肉丝': 'qingjiaorousi',
  '清蒸鱼': 'qingzhengyu',
  '凉拌黄瓜': 'liangbanhuanggua',
  '西红柿鸡蛋面': 'xihongshijidanmian',
  '香煎三文鱼': 'xiangjiansanwenyu',
  '玉米排骨汤': 'yumpaigutang',
  '蒜蓉蒸虾': 'suanrongzhengxia',
  '肉末豆腐': 'rouloudufu',
  '鸡蛋饼': 'jidanbing',
  '小米粥': 'xiaomizhou',
  '燕麦牛奶': 'yanmaijiuni',
  '葱油拌面': 'congyoubanmian',
  '豆浆煮蛋': 'doujiangzhudan'
};

var CLOUD_PATH_PREFIX = 'recipe-images/v2/';
var LOCAL_BASE = '/images/food/';

Page({
  data: {
    status: '待开始',
    running: false,
    done: false,
    current: 0,
    total: 0,
    uploaded: 0,
    updated: 0,
    failed: 0,
    skipped: 0
  },

  onLoad: function () {
    this.setData({ status: '准备就绪，点按钮开始' });
  },

  diagnose: function () {
    var self = this;
    self.setData({ status: '诊断中…', running: true });

    wx.cloud.callFunction({
      name: 'quickstartFunctions',
      data: { type: 'diagnoseRecipes' }
    }).then(function (res) {
      var r = res.result;

      var msg = '总数 ' + r.total + '：有效图 ' + r.ok + '，缺图 ' + r.missingCount + '，脏数据 ' + r.brokenCount;

      var lines = [msg];
      if (r.missingList && r.missingList.length > 0) {
        lines.push('【缺图】' + r.missingList.join('、'));
      }
      if (r.brokenList && r.brokenList.length > 0) {
        lines.push('【有 imageUrl 但文件不存在】' + r.brokenList.map(function (b) { return b.name; }).join('、'));
      }

      self.setData({
        running: false,
        status: lines.join('\n'),
        total: r.total,
        uploaded: r.ok,
        failed: (r.missingCount || 0) + (r.brokenCount || 0)
      });

      wx.showModal({
        title: '诊断结果',
        content: lines.join('\n'),
        showCancel: false
      });
    }).catch(function (err) {
      self.setData({ running: false, status: '诊断失败: ' + err.message });
    });
  },

  // 调试：查看数据库里实际有哪些菜谱
  debugRecipes: function () {
    var self = this;
    self.setData({ running: true, status: '查询数据库…' });

    wx.cloud.callFunction({
      name: 'quickstartFunctions',
      data: { type: 'debugRecipes' }
    }).then(function (res) {
      var r = res.result || {};
      var lines = ['DB 总数: ' + r.total, '---菜谱列表---'];
      if (r.names) {
        lines = lines.concat(r.names);
      }
      self.setData({ running: false, status: lines.join('\n') });
      wx.showModal({
        title: '数据库菜谱 (' + r.total + '道)',
        content: (r.names || []).join('、') || '无数据',
        showCancel: false
      });
    }).catch(function (err) {
      self.setData({ running: false, status: '查询失败: ' + err.message });
    });
  },

  // 去重：同名菜谱只保留 _id 最小一条
  dedupeRecipes: function () {
    var self = this;
    self.setData({ running: true, status: '去重中…' });

    wx.showModal({
      title: '确认去重？',
      content: '将删除同名菜谱中 _id 较大的重复项（只留最早一条）',
      success: function (confirm) {
        if (!confirm.confirm) {
          self.setData({ running: false, status: '已取消' });
          return;
        }
        wx.cloud.callFunction({
          name: 'quickstartFunctions',
          data: { type: 'dedupeRecipesByName' }
        }).then(function (res) {
          var r = res.result || {};
          var lines = ['删除重复: ' + (r.deletedCount || 0) + ' 条', '剩余总数: ' + (r.remainingTotal || 0)];
          if (r.deleted && r.deleted.length > 0) {
            lines.push('详情: ' + r.deleted.map(function (d) { return d.name + ' (' + d.deletedId + ')'; }).join('、'));
          }
          self.setData({ running: false, status: lines.join('\n') });
          wx.showModal({ title: '去重完成', content: lines.join('\n'), showCancel: false });
        }).catch(function (err) {
          self.setData({ running: false, status: '去重失败: ' + err.message });
        });
      }
    });
  },

  // 绑定 fileID：根据菜谱名 → 拼音，去云存储找图，写回 DB
  bindFileIds: function () {
    var self = this;
    self.setData({ running: true, status: '探测云端文件…' });

    // 步骤 1：探测云存储真实存在的 jpg 清单
    // 大小写文件名 + 大小写扩展名都试（历史批次云端可能是 DACHAOFAN.JPG）
    var seen = {};
    var candidates = [];
    function add(name) {
      var k = name;
      if (seen[k]) return;
      seen[k] = true;
      candidates.push(name);
    }
    Object.keys(NAME_TO_PINYIN).forEach(function (k) {
      var py = NAME_TO_PINYIN[k];
      add(py);
      add(py.toUpperCase());
    });

    wx.cloud.callFunction({
      name: 'listCloudRecipeImages',
      data: { candidates: candidates }
    }).then(function (listRes) {
      var cloudFiles = (listRes.result && listRes.result.data && listRes.result.data.exists) || [];
      self.setData({ status: '云端有 ' + cloudFiles.length + ' 张图，开始绑定…' });

      // 步骤 2：用真实清单绑定 DB
      return wx.cloud.callFunction({
        name: 'quickstartFunctions',
        data: { type: 'bindFileIdsByPinyin', cloudFiles: cloudFiles }
      });
    }).then(function (res) {
      var r = res.result || {};
      var lines = [
        '云端图: ' + (r.cloudTotal || 0) + ' 张',
        '绑定: ' + (r.bound || 0) + ' 条',
        '未匹配: ' + (r.unbound || 0) + ' 条'
      ];
      if (r.detail && r.detail.length > 0) {
        lines.push('---');
        r.detail.forEach(function (d) {
          if (d.fileID) {
            lines.push('✓ ' + d.name + ' ← ' + d.fileID.split('/').pop());
          } else {
            lines.push('✗ ' + d.name);
          }
        });
      }
      if (r.notInCloud && r.notInCloud.length > 0) {
        lines.push('---待补图---');
        r.notInCloud.slice(0, 30).forEach(function (d) {
          lines.push('· ' + d.name);
        });
        if (r.notInCloud.length > 30) lines.push('… 共 ' + r.notInCloud.length + ' 条');
      }
      self.setData({ running: false, status: lines.join('\n') });
      wx.showModal({ title: '绑定结果', content: lines.join('\n'), showCancel: false });
    }).catch(function (err) {
      self.setData({ running: false, status: '绑定失败: ' + err.message });
    });
  },

  startUpload: function () {
    var self = this;
    if (self.data.running) return;

    self.setData({
      running: true,
      done: false,
      status: '加载菜谱中…',
      current: 0,
      uploaded: 0,
      updated: 0,
      failed: 0,
      skipped: 0
    });

    var db = wx.cloud.database();
    db.collection('recipes').get().then(function (res) {
      var list = res.data || [];
      self.setData({ total: list.length, status: '开始处理 ' + list.length + ' 条菜谱' });

      var chain = Promise.resolve();
      for (var i = 0; i < list.length; i++) {
        (function (recipe, idx) {
          chain = chain.then(function () {
            return self.processOne(recipe, idx + 1);
          });
        })(list[i], i);
      }

      chain.then(function () {
        self.setData({
          done: true,
          running: false,
          status: '完成！上传 ' + self.data.uploaded + ' / DB ' + self.data.updated + ' / 失败 ' + self.data.failed + ' / 跳过 ' + self.data.skipped
        });
        wx.showToast({ title: '上传 ' + self.data.uploaded, icon: 'success' });
      });
    }).catch(function (err) {
      self.setData({ running: false, status: '加载菜谱失败: ' + err.message });
    });
  },

  processOne: function (recipe, index) {
    var self = this;
    var name = recipe.name;
    var pinyin = NAME_TO_PINYIN[name];

    if (!pinyin) {
      self.setData({ skipped: self.data.skipped + 1, current: index, status: '[' + index + '/' + self.data.total + '] 跳过 ' + name + '（无拼音）' });
      return Promise.resolve();
    }

    var localPath = LOCAL_BASE + name + '.jpg';
    var cloudPath = CLOUD_PATH_PREFIX + pinyin + '.jpg';

    // 仅当 imageUrl 是 cloud:// 开头的 fileID 且路径匹配才视为已有图，跳过
    var existing = recipe.imageUrl;
    if (existing && /^cloud:\/\//.test(existing)) {
      self.setData({ skipped: self.data.skipped + 1, current: index, status: '[' + index + '/' + self.data.total + '] ↷ 跳过 ' + name + '（已有 fileID）' });
      return Promise.resolve();
    }

    self.setData({ status: '[' + index + '/' + self.data.total + '] 上传 ' + name + '…', current: index });

    return wx.cloud.uploadFile({
      cloudPath: cloudPath,
      filePath: localPath
    }).then(function (res) {
      if (!res.fileID) {
        self.setData({ failed: self.data.failed + 1, status: '[' + index + '/' + self.data.total + '] ✗ ' + name + ' 无 fileID' });
        return Promise.reject(new Error('无 fileID'));
      }

      // 验证云端文件真实存在，再写 DB
      return cloud.getTempFileURL({ fileList: [res.fileID] }).then(function (check) {
        var f = check.fileList && check.fileList[0];
        if (!f || f.status !== 0 || !f.tempFileURL) {
          self.setData({ failed: self.data.failed + 1, status: '[' + index + '/' + self.data.total + '] ✗ ' + name + ' 云端不可访问 status=' + (f && f.status) });
          return Promise.reject(new Error('云端不可访问'));
        }

        self.setData({ uploaded: self.data.uploaded + 1, status: '[' + index + '/' + self.data.total + '] ✓ ' + name + ' 已上传' });

        var db2 = wx.cloud.database();
        return db2.collection('recipes').doc(recipe._id).update({
          data: { imageUrl: res.fileID }
        }).then(function () {
          self.setData({ updated: self.data.updated + 1, status: '[' + index + '/' + self.data.total + '] ✓ ' + name + ' DB 已更新' });
        }).catch(function (e) {
          self.setData({ status: '[' + index + '/' + self.data.total + '] ! ' + name + ' DB 失败: ' + e.message });
        });
      });
    }).catch(function (e) {
      var msg = (e && e.message) || String(e);
      self.setData({ failed: self.data.failed + 1, status: '[' + index + '/' + self.data.total + '] ✗ ' + name + ': ' + msg });
    });
  }
});