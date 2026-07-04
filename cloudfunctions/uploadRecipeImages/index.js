const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

// 每道菜的图片 URL（来自 Unsplash/Pexels 等免费图片 CDN）
// 注意：使用前请确保这些 URL 符合各平台的免费商用条款
const recipeImages = [
  { name: '番茄炒蛋', url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&q=80' },
  { name: '蒜蓉西兰花', url: 'https://images.unsplash.com/photo-1459411552884-841db9b3cc2a?w=600&q=80' },
  { name: '番茄牛腩煲', url: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600&q=80' },
  { name: '紫菜蛋花汤', url: 'https://images.unsplash.com/photo-1603073163308-9654c3fb70b5?w=600&q=80' },
  { name: '清炒时蔬', url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&q=80' },
  { name: '红烧肉', url: 'https://images.unsplash.com/photo-1569050467447-ce54b3bbc37d?w=600&q=80' },
  { name: '蛋炒饭', url: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600&q=80' },
  { name: '宫保鸡丁', url: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=600&q=80' },
  { name: '麻婆豆腐', url: 'https://images.unsplash.com/photo-1582452932280-9918402eb13b?w=600&q=80' },
  { name: '可乐鸡翅', url: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=600&q=80' },
  { name: '酸辣土豆丝', url: 'https://images.unsplash.com/photo-1518977676601-b53f82be411?w=600&q=80' },
  { name: '冬瓜排骨汤', url: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?w=600&q=80' },
  { name: '青椒肉丝', url: 'https://images.unsplash.com/photo-1603360946369-dc9bb6258143?w=600&q=80' },
  { name: '清蒸鱼', url: 'https://images.unsplash.com/photo-1485921325833-c519f76c4927?w=600&q=80' },
  { name: '凉拌黄瓜', url: 'https://images.unsplash.com/photo-1449300079323-02e209d9d3a6?w=600&q=80' },
  { name: '西红柿鸡蛋面', url: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&q=80' },
  { name: '香煎三文鱼', url: 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=600&q=80' },
  { name: '玉米排骨汤', url: 'https://images.unsplash.com/photo-1476718406336-bb5a9690ee2a?w=600&q=80' },
  { name: '蒜蓉蒸虾', url: 'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?w=600&q=80' },
  { name: '肉末豆腐', url: 'https://images.unsplash.com/photo-1744612190414-f8844313befb?w=600&q=80' },
  { name: '鸡蛋饼', url: 'https://images.unsplash.com/photo-1484723091739-30a097e8f929?w=600&q=80' },
  { name: '小米粥', url: 'https://images.unsplash.com/photo-1476718406336-bb5a9690ee2a?w=600&q=80' },
  { name: '燕麦牛奶', url: 'https://images.unsplash.com/photo-1550408895-d3b3f8609e2e?w=600&q=80' },
  { name: '葱油拌面', url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=600&q=80' },
  { name: '豆浆煮蛋', url: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=600&q=80' },
];

// 通用 HTTP 下载
function downloadImage(url) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const req = protocol.get(url, { timeout: 15000 }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        downloadImage(res.headers.location).then(resolve).catch(reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
  });
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const APPID = wxContext.APPID;

  // 仅管理员可调用（可改为检查 openid 白名单）
  const adminOpenid = ''; // TODO: 填入管理员 openid
  if (adminOpenid && wxContext.OPENID !== adminOpenid) {
    return { success: false, errMsg: '无权限' };
  }

  try {
    // 模式 A：前端已经 wx.cloud.uploadFile 上传好了图片，传入 fileID + recipeId（或 name），由云函数写库
    if (event.type === 'updateImageUrl') {
      const { recipeId, name, fileID } = event;
      if (!fileID) return { success: false, errMsg: '缺少 fileID' };

      let idToUpdate = recipeId;
      if (!idToUpdate && name) {
        const q = await db.collection('recipes').where({ name }).limit(1).get();
        if (q.data && q.data[0]) idToUpdate = q.data[0]._id;
      }
      if (!idToUpdate) return { success: false, errMsg: '找不到对应菜谱' };

      await db.collection('recipes').doc(idToUpdate).update({
        data: { imageUrl: fileID },
      });
      return { success: true, recipeId: idToUpdate, fileID };
    }

    const batchSize = event.batchSize || 3; // 默认每批 3 道
    const offset = event.offset || 0; // 从第几条开始

    // 取全部菜谱（limit 必须够大，否则 25 道菜只拿 20 条）
    const limit = (event.limit && event.limit > 0) ? event.limit : 100;
    let existingRecipes = [];
    let cursor = null;
    do {
      const query = cursor
        ? await db.collection('recipes').where({ _id: { $gt: cursor } }).limit(limit).get()
        : await db.collection('recipes').limit(limit).get();
      existingRecipes = existingRecipes.concat(query.data);
      cursor = query.data.length === limit ? query.data[query.data.length - 1]._id : null;
    } while (cursor);

    const results = [];

    // 只处理 [offset, offset + batchSize) 范围内的
    const slice = existingRecipes.slice(offset, offset + batchSize);

    for (const recipe of slice) {
      const match = recipeImages.find(r => r.name === recipe.name);
      if (!match) continue;

      // 跳过已存在的 v2 图片（避免重复上传）
      if (recipe.imageUrl && recipe.imageUrl.includes('/v2/')) {
        results.push({ name: recipe.name, status: 'skip', reason: '已有 v2 图片' });
        continue;
      }

      console.log(`处理: ${recipe.name}`);

      let imageBuffer;
      try {
        imageBuffer = await downloadImage(match.url);
      } catch (err) {
        results.push({ name: recipe.name, status: 'fail', reason: `下载失败: ${err.message}` });
        continue;
      }

      // 保存到云存储（v2 路径，已上传的也会重新替换）
      const cloudPath = `recipe-images/v2/${recipe._id}.jpg`;
      try {
        const uploadRes = await cloud.uploadFile({
          cloudPath,
          fileContent: imageBuffer,
        });

        const fileID = uploadRes.fileID;

        // 更新数据库
        await db.collection('recipes').doc(recipe._id).update({
          data: { imageUrl: fileID },
        });

        results.push({ name: recipe.name, status: 'ok', fileID });
        console.log(`完成: ${recipe.name} → ${fileID}`);
      } catch (err) {
        results.push({ name: recipe.name, status: 'fail', reason: `上传失败: ${err.message}` });
        console.log(`失败: ${recipe.name} - ${err.message}`);
      }
    }

    const ok = results.filter(r => r.status === 'ok').length;
    const fail = results.filter(r => r.status === 'fail').length;
    const skip = results.filter(r => r.status === 'skip').length;
    const total = existingRecipes.length;
    const nextOffset = offset + batchSize;
    const hasMore = nextOffset < total;

    return {
      success: true,
      message: `完成：成功 ${ok}，失败 ${fail}，跳过 ${skip}（${offset + 1}-${Math.min(nextOffset, total)}/${total}）`,
      details: results,
      meta: { total, offset, batchSize, nextOffset, hasMore },
    };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
};
