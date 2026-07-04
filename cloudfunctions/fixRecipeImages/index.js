// cloudfunctions/fixRecipeImages/index.js
// 批量修复 recipes.imageUrl：
//   1. 构造 cloudPath（拼音文件名）
//   2. 调用 downloadFile 获取临时 URL
//   3. 将 HTTPS 永久 URL 写入 recipes.imageUrl
// 部署：「上传并部署：云端安装依赖」

const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const CLOUD_PATH_PREFIX = 'recipe-images/v2/';
const IMAGE_SUFFIX = '.jpg';

// 菜谱名称 → 拼音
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
  '豆浆煮蛋': 'doujiangzhudan',
};

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const envId = wxContext.ENV;

  try {
    const db = cloud.database();

    // 获取所有菜谱
    const { data: recipes } = await db.collection('recipes').get();
    if (!recipes || recipes.length === 0) {
      return { success: false, errMsg: 'recipes 集合为空，请先运行 seedData' };
    }

    // 批量获取：构造所有可能的 fileID（兼容旧的上传：{_id}.jpg 和新的：{拼音}.jpg）
    const fileIDList = [];
    const nameToInfo = {};

    recipes.forEach(recipe => {
      const pinyin = NAME_TO_PINYIN[recipe.name];
      if (!pinyin) return;

      const pinyinPath = `cloud://${envId}.${envId}/${CLOUD_PATH_PREFIX}${pinyin}${IMAGE_SUFFIX}`;
      const idPath = `cloud://${envId}.${envId}/${CLOUD_PATH_PREFIX}${recipe._id}${IMAGE_SUFFIX}`;

      fileIDList.push(pinyinPath);
      nameToInfo[pinyin] = { recipe, pinyinPath, idPath };
    });

    // 批量获取可用 URL（getTempFileURL 接受 fileID 列表）
    const urlMap = {};
    if (fileIDList.length > 0) {
      try {
        const tempRes = await cloud.getTempFileURL({ fileList: fileIDList });
        (tempRes.fileList || []).forEach(item => {
          if (item.status === 0 && item.tempFileURL) {
            urlMap[item.fileID] = item.tempFileURL;
          }
        });
      } catch (e) {
        // 部分文件不存在也不中断
      }
    }

    // 逐条更新
    const results = [];
    let updated = 0;
    let notFound = 0;

    for (const recipe of recipes) {
      const name = recipe.name;
      const pinyin = NAME_TO_PINYIN[name];

      if (!pinyin) {
        results.push({ name, status: '跳过：无拼音映射' });
        continue;
      }

      // 优先拼音文件名的 URL，备选旧 _id 文件名的 URL
      const pinyinUrl = urlMap[`cloud://${envId}.${envId}/${CLOUD_PATH_PREFIX}${pinyin}${IMAGE_SUFFIX}`];
      const idUrl = urlMap[`cloud://${envId}.${envId}/${CLOUD_PATH_PREFIX}${recipe._id}${IMAGE_SUFFIX}`];
      const finalUrl = pinyinUrl || idUrl;

      if (!finalUrl) {
        results.push({
          name,
          cloudPath: `${CLOUD_PATH_PREFIX}${pinyin}${IMAGE_SUFFIX}`,
          status: '云存储未找到文件',
        });
        notFound++;
        continue;
      }

      // 写入 HTTPS URL
      await db.collection('recipes').doc(recipe._id).update({
        data: { imageUrl: finalUrl },
      });

      results.push({ name, imageUrl: finalUrl, status: '已更新' });
      updated++;
    }

    return {
      success: true,
      data: { total: recipes.length, updated, notFound, results },
    };

  } catch (err) {
    return { success: false, errMsg: err.message };
  }
};
