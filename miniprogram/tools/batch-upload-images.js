// miniprogram/tools/batch-upload-images.js
// 批量上传图片脚本 - 可在微信开发者工具调试控制台中执行
// 粘贴全部内容到 Console 并回车

const RECIPE_NAMES = [
  '番茄炒蛋', '蒜蓉西兰花', '番茄牛腩煲', '紫菜蛋花汤', '清炒时蔬',
  '红烧肉', '蛋炒饭', '宫保鸡丁', '麻婆豆腐', '可乐鸡翅',
  '酸辣土豆丝', '冬瓜排骨汤', '青椒肉丝', '清蒸鱼', '凉拌黄瓜',
  '西红柿鸡蛋面', '香煎三文鱼', '玉米排骨汤', '蒜蓉蒸虾', '肉末豆腐',
  '鸡蛋饼', '小米粥', '燕麦牛奶', '葱油拌面', '豆浆煮蛋',
];

const LOCAL_IMG_DIR = 'D:/SafeHut/food/';
const CLOUD_PATH_PREFIX = 'recipe-images/v2/';

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function batchUpload() {
  console.log('=== 批量上传开始 ===');
  console.log('图片目录:', LOCAL_IMG_DIR);
  console.log('共', RECIPE_NAMES.length, '道菜\n');

  const db = wx.cloud.database();
  const { data: recipes } = await db.collection('recipes').get();

  if (!recipes || recipes.length === 0) {
    console.error('错误: recipes 集合为空，请先运行 seedData 云函数');
    return;
  }

  const recipeMap = {};
  recipes.forEach(r => { recipeMap[r.name] = r; });

  let success = 0;
  let failed = 0;

  for (let i = 0; i < RECIPE_NAMES.length; i++) {
    const name = RECIPE_NAMES[i];
    const recipe = recipeMap[name];

    if (!recipe) {
      console.log(`[${i + 1}/${RECIPE_NAMES.length}] ❌ 未找到菜谱: ${name}`);
      failed++;
      continue;
    }

    const localPath = `${LOCAL_IMG_DIR}${name}.jpg`;
    const cloudPath = `${CLOUD_PATH_PREFIX}${recipe._id}.jpg`;

    console.log(`[${i + 1}/${RECIPE_NAMES.length}] 📤 上传中: ${name} ...`);

    try {
      // 选择图片（用文件路径直接上传）
      const uploadRes = await wx.cloud.uploadFile({
        cloudPath,
        filePath: localPath,
      });

      const fileID = uploadRes.fileID;
      console.log(`   ✅ 上传成功: ${fileID}`);

      // 更新数据库
      await db.collection('recipes').doc(recipe._id).update({
        data: { imageUrl: fileID },
      });
      console.log(`   ✅ 数据库已更新`);

      success++;
    } catch (err) {
      console.log(`   ❌ 失败: ${err.message || err.errMsg}`);
      failed++;
    }

    // 适当延迟避免限流
    if (i < RECIPE_NAMES.length - 1) {
      await sleep(300);
    }
  }

  console.log('\n=== 全部完成 ===');
  console.log(`成功: ${success} / ${RECIPE_NAMES.length}`);
  console.log(`失败: ${failed}`);
}

batchUpload().catch(err => {
  console.error('脚本执行出错:', err);
});
