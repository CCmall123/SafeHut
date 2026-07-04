// cloudfunctions/listCloudRecipeImages/index.js
// 列出云存储 recipe-images/v2/ 下真实存在的 jpg 文件
// 实现：依赖前端传入"已知候选清单"（从 NAME_TO_PINYIN 的 values + 扩展），逐个 getTempFileURL 探活
// 这样做的原因：wx-server-sdk 没有 list API，必须先有"猜测清单"再探测

const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const CLOUD_DOMAIN = 'cloud://cloud1-d5g3od9qrab84f43e.636c-cloud1-d5g3od9qrab84f43e-1445999575/';
const PREFIX = 'recipe-images/v2/';

exports.main = async (event, context) => {
  const candidates = Array.isArray(event && event.candidates) ? event.candidates : [];
  if (candidates.length === 0) {
    return { success: false, errMsg: '缺少 candidates 列表' };
  }
  // 历史批次云端可能存了 .JPG（大写扩展名），这里两种都试
  const fileIDs = [];
  const fileIDToCandidate = {};
  candidates.forEach(name => {
    fileIDs.push(CLOUD_DOMAIN + PREFIX + name + '.jpg');
    fileIDs.push(CLOUD_DOMAIN + PREFIX + name + '.JPG');
  });
  const exists = [];
  for (let i = 0; i < fileIDs.length; i += 50) {
    const batch = fileIDs.slice(i, i + 50);
    try {
      const r = await cloud.getTempFileURL({ fileList: batch });
      (r.fileList || []).forEach(f => {
        if (f.status === 0 && f.tempFileURL) {
          // 提取 cloudPath，去掉域名前缀
          const cloudPath = f.fileID.replace(CLOUD_DOMAIN, '');
          exists.push(cloudPath);
        }
      });
    } catch (e) {
      // 单批失败不阻断
    }
  }
  return { success: true, data: { exists, total: candidates.length } };
};
