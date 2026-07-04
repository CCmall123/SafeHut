// cloudfunctions/listRecipeImages/index.js
// 分批 getTempFileURL，探测云存储文件并获取 HTTPS URL
// 部署：「上传并部署：云端安装依赖」

const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

// 完整 cloudPath 域（硬编码，与 quickstartFunctions 一致）
const CLOUD_DOMAIN = 'cloud://cloud1-d5g3od9qrab84f43e.636c-cloud1-d5g3od9qrab84f43e-1445999575/';
const PREFIX = 'recipe-images/v2/';
const SUFFIX = '.jpg';
const BATCH_SIZE = 50;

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

// 分批调用 getTempFileURL
async function batchGetTempUrl(envId, fileIDList) {
  const urlMap = {};
  for (let i = 0; i < fileIDList.length; i += BATCH_SIZE) {
    const batch = fileIDList.slice(i, i + BATCH_SIZE);
    try {
      const res = await cloud.getTempFileURL({ fileList: batch });
      (res.fileList || []).forEach(item => {
        if (item.status === 0 && item.tempFileURL) {
          urlMap[item.fileID] = item.tempFileURL;
        }
      });
    } catch (e) {
      // 单批失败不阻断
    }
  }
  return urlMap;
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const envId = wxContext.ENV;

  try {
    const db = cloud.database();
    const { data: recipes } = await db.collection('recipes').get();
    if (!recipes || recipes.length === 0) {
      return { success: false, errMsg: 'recipes 为空' };
    }

    const fileIDList = [];
    const map = {}; // fileID -> { name, pinyin }

    recipes.forEach(recipe => {
      const pinyin = NAME_TO_PINYIN[recipe.name] || '';
      const pinyinID = `${CLOUD_DOMAIN}${PREFIX}${pinyin}${SUFFIX}`;
      const idID = `${CLOUD_DOMAIN}${PREFIX}${recipe._id}${SUFFIX}`;

      fileIDList.push(pinyinID);
      map[pinyinID] = { name: recipe.name, kind: 'pinyin' };
      fileIDList.push(idID);
      map[idID] = { name: recipe.name, kind: 'id' };
    });

    const urlMap = await batchGetTempUrl(envId, fileIDList);

    const found = [];
    const notFound = [];

    recipes.forEach(recipe => {
      const pinyin = NAME_TO_PINYIN[recipe.name] || '';
      const pinyinID = `${CLOUD_DOMAIN}${PREFIX}${pinyin}${SUFFIX}`;
      const idID = `${CLOUD_DOMAIN}${PREFIX}${recipe._id}${SUFFIX}`;

      const url = urlMap[pinyinID] || urlMap[idID];

      if (url) {
        const key = urlMap[pinyinID] ? pinyinID : idID;
        found.push({
          name: recipe.name,
          foundPath: map[key].kind === 'pinyin'
            ? `${PREFIX}${pinyin}${SUFFIX}`
            : `${PREFIX}${recipe._id}${SUFFIX}`,
          imageUrl: url,
        });
      } else {
        notFound.push({ name: recipe.name });
      }
    });

    return {
      success: true,
      data: { foundCount: found.length, notFoundCount: notFound.length, found, notFound },
    };

  } catch (err) {
    return { success: false, errMsg: err.message };
  }
};
