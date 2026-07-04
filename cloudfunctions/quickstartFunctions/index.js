const cloud = require("wx-server-sdk");
cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

// 云存储相关常量（与 miniprogram/pages/upload-images/index.js 保持一致）
const CLOUD_DOMAIN = 'cloud://cloud1-d5g3od9qrab84f43e.636c-cloud1-d5g3od9qrab84f43e-1445999575/';
const CLOUD_PATH_PREFIX = 'recipe-images/v2/';
// 获取openid
const getOpenId = async () => {
  // 获取基础信息
  const wxContext = cloud.getWXContext();
  return {
    openid: wxContext.OPENID,
    appid: wxContext.APPID,
    unionid: wxContext.UNIONID,
  };
};

// 获取小程序二维码
const getMiniProgramCode = async () => {
  // 获取小程序二维码的buffer
  const resp = await cloud.openapi.wxacode.get({
    path: "pages/index/index",
  });
  const { buffer } = resp;
  // 将图片上传云存储空间
  const upload = await cloud.uploadFile({
    cloudPath: "code.png",
    fileContent: buffer,
  });
  return upload.fileID;
};

// 创建集合
const createCollection = async () => {
  try {
    // 创建集合
    await db.createCollection("sales");
    await db.collection("sales").add({
      // data 字段表示需新增的 JSON 数据
      data: {
        region: "华东",
        city: "上海",
        sales: 11,
      },
    });
    await db.collection("sales").add({
      // data 字段表示需新增的 JSON 数据
      data: {
        region: "华东",
        city: "南京",
        sales: 11,
      },
    });
    await db.collection("sales").add({
      // data 字段表示需新增的 JSON 数据
      data: {
        region: "华南",
        city: "广州",
        sales: 22,
      },
    });
    await db.collection("sales").add({
      // data 字段表示需新增的 JSON 数据
      data: {
        region: "华南",
        city: "深圳",
        sales: 22,
      },
    });
    return {
      success: true,
    };
  } catch (e) {
    // 这里catch到的是该collection已经存在，从业务逻辑上来说是运行成功的，所以catch返回success给前端，避免工具在前端抛出异常
    return {
      success: true,
      data: "create collection success",
    };
  }
};

// 查询数据
const selectRecord = async () => {
  // 返回数据库查询结果
  return await db.collection("sales").get();
};

// 更新数据
const updateRecord = async (event) => {
  try {
    // 遍历修改数据库信息
    for (let i = 0; i < event.data.length; i++) {
      await db
        .collection("sales")
        .where({
          _id: event.data[i]._id,
        })
        .update({
          data: {
            sales: event.data[i].sales,
          },
        });
    }
    return {
      success: true,
      data: event.data,
    };
  } catch (e) {
    return {
      success: false,
      errMsg: e,
    };
  }
};

// 新增数据
const insertRecord = async (event) => {
  try {
    const insertRecord = event.data;
    // 插入数据
    await db.collection("sales").add({
      data: {
        region: insertRecord.region,
        city: insertRecord.city,
        sales: Number(insertRecord.sales),
      },
    });
    return {
      success: true,
      data: event.data,
    };
  } catch (e) {
    return {
      success: false,
      errMsg: e,
    };
  }
};

// 删除数据
const deleteRecord = async (event) => {
  try {
    await db
      .collection("sales")
      .where({
        _id: event.data._id,
      })
      .remove();
    return {
      success: true,
    };
  } catch (e) {
    return {
      success: false,
      errMsg: e,
    };
  }
};

// const getOpenId = require('./getOpenId/index');
// const getMiniProgramCode = require('./getMiniProgramCode/index');
// const createCollection = require('./createCollection/index');
// const selectRecord = require('./selectRecord/index');
// const updateRecord = require('./updateRecord/index');
// const fetchGoodsList = require('./fetchGoodsList/index');
// const genMpQrcode = require('./genMpQrcode/index');
// 反向绑定：扫所有菜谱，按拼音构造 cloudPath，调 getTempFileURL 探测是否在云端，
// 若 status===0 则把 fileID 写回 DB 的 imageUrl
const NAME_TO_PINYIN = {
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

const bindFileIdsByPinyin = async (event) => {
  // 前端传入云端真实文件清单（来自云存储 listFiles）
  // 形如: ["recipe-images/v2/dachaofan.jpg", "recipe-images/v2/roulouduofu.jpg", ...]
  const cloudFiles = Array.isArray(event && event.cloudFiles) ? event.cloudFiles : [];
  // 用真实文件清单构造 fileID 探测池（每个菜名子串模糊匹配）
  const cloudFileIDs = cloudFiles.map(p => CLOUD_DOMAIN + p);
  let exists = new Set();
  if (cloudFileIDs.length > 0) {
    const chunks = [];
    for (let i = 0; i < cloudFileIDs.length; i += 50) chunks.push(cloudFileIDs.slice(i, i + 50));
    for (const chunk of chunks) {
      const r = await cloud.getTempFileURL({ fileList: chunk });
      r.fileList.forEach(f => {
        if (f.status === 0 && f.tempFileURL) exists.add(f.fileID);
      });
    }
  }
  // 构造"菜名 → 候选 fileID 列表"的映射
  // 匹配策略：
  //   A. 字典里的精确拼音（尝试原大小写 + 全大写两种，因为历史文件可能两种都有）→ 直接命中
  //   B. 字典没有的菜名 → 去掉空格后作为拼音再试（万一云端就用菜名拼音）
  //   C. 兜底：_id
  const PinyinTrans = (s) => {
    // 简化版：去掉空格与中文标点，直接当成拼音去探测
    return s.replace(/[\s\u3000\.,，。、:：]/g, '').toLowerCase();
  };
  const candidateFor = (recipe) => {
    const list = [];
    const name = (recipe.name || '').trim();
    // 优先：food/{菜名}.jpg（新上传的高质量图，菜名原文）
    list.push(CLOUD_DOMAIN + 'recipe-images/food/' + name + '.jpg');
    list.push(CLOUD_DOMAIN + 'recipe-images/food/' + name + '.JPG');
    const py = NAME_TO_PINYIN[name];
    if (py) {
      // 大小写文件名 + 大小写扩展名都试（历史批次云端可能是 DACHAOFAN.JPG）
      list.push(CLOUD_DOMAIN + CLOUD_PATH_PREFIX + py + '.jpg');
      list.push(CLOUD_DOMAIN + CLOUD_PATH_PREFIX + py + '.JPG');
      list.push(CLOUD_DOMAIN + CLOUD_PATH_PREFIX + py.toUpperCase() + '.jpg');
      list.push(CLOUD_DOMAIN + CLOUD_PATH_PREFIX + py.toUpperCase() + '.JPG');
    }
    // 兜底候选：菜名拼音（不依赖字典）
    const namePy = PinyinTrans(name);
    if (namePy && namePy !== py) {
      list.push(CLOUD_DOMAIN + CLOUD_PATH_PREFIX + namePy + '.jpg');
      list.push(CLOUD_DOMAIN + CLOUD_PATH_PREFIX + namePy + '.JPG');
    }
    // 兜底候选：_id
    list.push(CLOUD_DOMAIN + CLOUD_PATH_PREFIX + recipe._id + '.jpg');
    list.push(CLOUD_DOMAIN + CLOUD_PATH_PREFIX + recipe._id + '.JPG');
    // 兜底候选：旧 imageUrl（脏数据）
    if (recipe.imageUrl && /^cloud:\/\//.test(recipe.imageUrl)) list.push(recipe.imageUrl);
    return list;
  };

  const { data: recipes } = await db.collection("recipes").get();
  // 探活：先把所有旧 imageUrl 试一遍，分出"活图/死图/无图"
  const oldFileIDs = recipes.map(r => r.imageUrl).filter(u => u && /^cloud:\/\//.test(u));
  const aliveOld = new Set();
  if (oldFileIDs.length > 0) {
    const chunks = [];
    for (let i = 0; i < oldFileIDs.length; i += 50) chunks.push(oldFileIDs.slice(i, i + 50));
    for (const chunk of chunks) {
      const r = await cloud.getTempFileURL({ fileList: chunk });
      r.fileList.forEach(f => { if (f.status === 0 && f.tempFileURL) aliveOld.add(f.fileID); });
    }
  }
  const probe = [];
  for (const r of recipes) {
    const isCloud = r.imageUrl && /^cloud:\/\//.test(r.imageUrl);
    const isAlive = isCloud && aliveOld.has(r.imageUrl);
    if (isAlive) continue; // 旧图真实有效，跳过
    const candidates = candidateFor(r);
    // 去重
    const uniq = [];
    const seen = new Set();
    candidates.forEach(c => { if (!seen.has(c)) { seen.add(c); uniq.push(c); } });
    probe.push({
      recipe: r,
      candidates: uniq,
      pinyin: NAME_TO_PINYIN[(r.name || '').trim()] || null,
      oldImageUrl: r.imageUrl || null,
      wasBroken: isCloud && !isAlive
    });
  }
  // 第三步：每个菜从 candidates 里挑一个存在的 fileID，绑回 DB
  let bound = 0;
  const boundList = [];
  const noPinyin = [];
  const notInCloud = [];
  const detail = []; // 调试用：每道菜的探测细节
  for (const p of probe) {
    const name = p.recipe.name;
    const hit = p.candidates.find(id => exists.has(id));
    const probeInfo = {
      name: name,
      candidates: p.candidates,
      hit: hit || null
    };
    if (!p.pinyin) noPinyin.push(name);
    if (!hit) {
      notInCloud.push({ name: name, expectedFileID: p.candidates[0] });
      detail.push(probeInfo);
      continue;
    }
    await db.collection("recipes").doc(p.recipe._id).update({
      data: { imageUrl: hit }
    });
    bound++;
    boundList.push({ name: name, fileID: hit, usedPath: p.pinyin ? 'pinyin' : 'namepy' });
    detail.push(probeInfo);
  }
  return {
    success: true,
    cloudTotal: exists.size,
    scanned: probe.length,
    bound: bound,
    unbound: notInCloud.length,
    noPinyin: noPinyin,
    notInCloud: notInCloud,
    boundList: boundList,
    detail: detail
  };
};
// 列出所有菜谱的 imageUrl 实际值（仅看字段，不验证云端）
const listImageUrls = async () => {
  const { data } = await db.collection("recipes").get();
  const list = data.map(r => ({
    name: r.name,
    imageUrl: r.imageUrl || null,
    isCloudFile: !!(r.imageUrl && /^cloud:\/\//.test(r.imageUrl))
  }));
  const cloudCount = list.filter(x => x.isCloudFile).length;
  const localCount = list.filter(x => !x.isCloudFile && x.imageUrl).length;
  const emptyCount = list.filter(x => !x.imageUrl).length;
  return {
    success: true,
    total: list.length,
    cloudCount: cloudCount,
    localCount: localCount,
    emptyCount: emptyCount,
    list: list
  };
};

// 诊断所有菜谱的图片状态：不仅看 imageUrl 字段，还要真正验证云存储文件是否存在
const diagnoseRecipes = async () => {
  const { data } = await db.collection("recipes").get();

  // 收集所有 imageUrl，一次性验证
  const urlMap = {}; // fileID -> [recipe names]
  data.forEach(r => {
    if (r.imageUrl) {
      if (!urlMap[r.imageUrl]) urlMap[r.imageUrl] = [];
      urlMap[r.imageUrl].push(r.name);
    }
  });

  const fileIDs = Object.keys(urlMap);
  let validSet = new Set();
  if (fileIDs.length > 0) {
    try {
      const res = await cloud.getTempFileURL({ fileList: fileIDs });
      res.fileList.forEach(f => {
        if (f.status === 0 && f.tempFileURL) validSet.add(f.fileID);
      });
    } catch (e) {
      // getTempFileURL 整体失败时退化为只看字段
    }
  }

  const results = data.map(r => ({
    name: r.name,
    hasImageUrl: !!r.imageUrl,
    imageUrl: r.imageUrl || null,
    fileExists: r.imageUrl ? validSet.has(r.imageUrl) : false
  }));

  const broken = results.filter(r => r.hasImageUrl && !r.fileExists);
  const missing = results.filter(r => !r.hasImageUrl);
  const ok = results.filter(r => r.hasImageUrl && r.fileExists);

  return {
    success: true,
    total: results.length,
    ok: ok.length,
    missingCount: missing.length,
    missingList: missing.map(r => r.name),
    brokenCount: broken.length,
    brokenList: broken.map(r => ({ name: r.name, imageUrl: r.imageUrl }))
  };
};

// 清空所有菜谱的 imageUrl（用于脏数据重置）
const clearAllImageUrls = async () => {
  const { data } = await db.collection("recipes").get();
  let updated = 0;
  for (const r of data) {
    if (r.imageUrl) {
      await db.collection("recipes").doc(r._id).update({
        data: { imageUrl: null }
      });
      updated++;
    }
  }
  return { success: true, cleared: updated, total: data.length };
};

// 按 name 去重：同名只保留 _id 最小的一条，其余删除
const dedupeRecipesByName = async () => {
  const { data } = await db.collection("recipes").get();
  const groups = {}; // name -> [records]
  for (const r of data) {
    const name = (r.name || '').trim();
    if (!name) continue;
    if (!groups[name]) groups[name] = [];
    groups[name].push(r);
  }
  const deleted = [];
  for (const name of Object.keys(groups)) {
    const arr = groups[name];
    if (arr.length <= 1) continue;
    arr.sort((a, b) => String(a._id).localeCompare(String(b._id)));
    const keep = arr[0];
    const toDel = arr.slice(1);
    for (const d of toDel) {
      await db.collection("recipes").doc(d._id).remove();
      deleted.push({ name: name, deletedId: d._id, keptId: keep._id });
    }
  }
  const { data: after } = await db.collection("recipes").get();
  return {
    success: true,
    deletedCount: deleted.length,
    deleted: deleted,
    remainingTotal: after.length
  };
};

// 调试用：查看数据库里所有菜谱名称、数量
const debugRecipes = async () => {
  const { data } = await db.collection("recipes").get();
  return {
    success: true,
    total: data.length,
    names: data.map(r => r.name).sort(),
    details: data.map(r => ({ name: r.name, _id: r._id, imageUrl: r.imageUrl || null }))
  };
};

const listFoodFiles = async () => {
  // 列出 recipe-images/food/ 下所有文件（递归），用于调试路径 / 命名问题
  const all = [];
  let marker = undefined;
  // getTempFileURL 不需要真实存在，但 cloud.downloadFile 会校验。改用更稳的方式：
  // 1) 先用 API 列文件清单（注意：云开发 cloud API 没有 listFiles —— 只有前端 wx.cloud.listFiles）
  //    云函数侧没有 listFiles，因此我们需要构造一组"猜"的路径然后逐个 getTempFileURL。
  //    但 getTempFileURL 对不存在的文件会返回 status !== 0，所以不能用它"探测"存不存在。
  //    真正靠谱的办法是让前端传入 cloudFiles（来自 wx.cloud.listFiles）。
  return { success: true, note: '请改调 listFoodProbe，前端传入 cloudFiles', cloudTotal: 0 };
};

// 仅探测，不写库：返回每个候选 fileID 的 status / 实际 fileID
const probeFoodFiles = async (event) => {
  const { data: recipes } = await db.collection("recipes").get();
  const FOOD_PREFIX = 'recipe-images/food/';
  const candidates = [];
  for (const r of recipes) {
    const name = (r.name || '').trim();
    if (!name) continue;
    candidates.push({ name, fileID: CLOUD_DOMAIN + FOOD_PREFIX + name + '.jpg' });
    candidates.push({ name, fileID: CLOUD_DOMAIN + FOOD_PREFIX + name + '.JPG' });
  }
  const chunks = [];
  for (let i = 0; i < candidates.length; i += 50) chunks.push(candidates.slice(i, i + 50));
  const results = [];
  for (const chunk of chunks) {
    const fileListOnly = chunk.map(c => c.fileID);
    let resp;
    try {
      resp = await cloud.getTempFileURL({ fileList: fileListOnly });
    } catch (e) {
      results.push({ error: e.message || String(e), chunk: fileListOnly.slice(0, 3) });
      continue;
    }
    resp.fileList.forEach(f => {
      const original = chunk.find(c => c.fileID === f.fileID);
      results.push({
        name: original ? original.name : null,
        requestedFileID: f.fileID,
        status: f.status,
        errMsg: f.errMsg || null,
        tempFileURLPrefix: f.tempFileURL ? f.tempFileURL.slice(0, 80) : null
      });
    });
  }
  return {
    success: true,
    CLOUD_DOMAIN,
    FOOD_PREFIX,
    candidateCount: candidates.length,
    aliveCount: results.filter(r => r.status === 0).length,
    results
  };
};

const rebindToFood = async (event) => {
  // 把所有 recipes 的 imageUrl 优先指向 recipe-images/food/{菜名}.jpg
  // 如果 food/ 路径不存在，则保持原 imageUrl 不变
  const { data: recipes } = await db.collection("recipes").get();
  if (recipes.length === 0) return { success: true, scanned: 0, rebound: 0, skipped: 0, missing: [] };

  // 1) 先列云存储，找到 food/ 下所有真实存在的文件
  // 2) 构造候选 fileID：food/{菜名}.jpg（两种扩展名）
  // 3) 探活：getTempFileURL 验存在性
  // 4) 优先绑 food；若 food 不存在，保持原 imageUrl

  // 探活所有候选 fileID（菜名列表）
  const FOOD_PREFIX = 'recipe-images/food/';
  const candidates = [];
  for (const r of recipes) {
    const name = (r.name || '').trim();
    if (!name) continue;
    candidates.push(CLOUD_DOMAIN + FOOD_PREFIX + name + '.jpg');
    candidates.push(CLOUD_DOMAIN + FOOD_PREFIX + name + '.JPG');
  }
  const exists = new Set();
  if (candidates.length > 0) {
    const chunks = [];
    for (let i = 0; i < candidates.length; i += 50) chunks.push(candidates.slice(i, i + 50));
    for (const chunk of chunks) {
      const r = await cloud.getTempFileURL({ fileList: chunk });
      r.fileList.forEach(f => {
        if (f.status === 0 && f.tempFileURL) exists.add(f.fileID);
      });
    }
  }

  let rebound = 0;
  let skipped = 0;
  const missing = [];
  const reboundList = [];
  const detail = [];
  for (const r of recipes) {
    const name = (r.name || '').trim();
    const id = r._id;
    const oldImageUrl = r.imageUrl || null;
    const foodJpg = CLOUD_DOMAIN + FOOD_PREFIX + name + '.jpg';
    const foodJpgUpper = CLOUD_DOMAIN + FOOD_PREFIX + name + '.JPG';
    const hit = exists.has(foodJpg) ? foodJpg : (exists.has(foodJpgUpper) ? foodJpgUpper : null);
    if (!hit) {
      skipped++;
      missing.push({ name, oldImageUrl });
      detail.push({ name, hit: null, oldImageUrl });
      continue;
    }
    if (oldImageUrl === hit) {
      skipped++;
      detail.push({ name, hit, oldImageUrl, note: '已是目标' });
      continue;
    }
    await db.collection("recipes").doc(id).update({
      data: { imageUrl: hit }
    });
    rebound++;
    reboundList.push({ name, fileID: hit, oldImageUrl });
    detail.push({ name, hit, oldImageUrl });
  }

  return {
    success: true,
    scanned: recipes.length,
    rebound,
    skipped,
    missing,
    reboundList,
    foodCloudCount: exists.size,
    detail
  };
};

// 云函数入口函数
exports.main = async (event, context) => {
  switch (event.type) {
    case "getOpenId":
      return await getOpenId();
    case "getMiniProgramCode":
      return await getMiniProgramCode();
    case "createCollection":
      return await createCollection();
    case "selectRecord":
      return await selectRecord();
    case "updateRecord":
      return await updateRecord(event);
    case "insertRecord":
      return await insertRecord(event);
    case "deleteRecord":
      return await deleteRecord(event);
    case "diagnoseRecipes":
      return await diagnoseRecipes();
    case "listImageUrls":
      return await listImageUrls();
    case "clearAllImageUrls":
      return await clearAllImageUrls();
    case "bindFileIdsByPinyin":
      return await bindFileIdsByPinyin();
    case "probeFoodFiles":
      return await probeFoodFiles(event);
    case "rebindToFood":
      return await rebindToFood(event);
    case "dedupeRecipesByName":
      return await dedupeRecipesByName();
    case "debugRecipes":
      return await debugRecipes();
  }
};
