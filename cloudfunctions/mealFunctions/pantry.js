/**
 * 常备粮白名单（数据库驱动）
 *
 * 数据来源：云数据库集合 `pantry_staples`（单条文档 _id="default"）
 * 内存缓存：5 分钟内复用，避免每次推荐都查库
 *
 * 首次调用会从数据库拉取；记录不存在时用内置默认值兜底，
 * 同时自动写入数据库，方便运营后续只需在控制台加减。
 */

const DEFAULT_STAPLES = [
  '米', '米饭', '大米', '糯米',
  '面', '面条', '面粉', '馒头', '面包', '饺子皮', '馄饨皮',
  '油', '食用油', '植物油', '花生油', '芝麻油', '香油',
  '盐', '糖', '酱油', '醋', '生抽', '老抽', '蚝油',
  '料酒', '胡椒粉', '鸡精', '味精', '淀粉', '玉米淀粉', '土豆淀粉',
  '水', '热水', '温水', '冷水', '清水',
];

const COLLECTION = 'pantry_staples';
const DOC_ID = 'default';
const CACHE_TTL_MS = 5 * 60 * 1000;

let cache = {
  staples: null,
  loadedAt: 0,
  loading: null,
};

function isExpired() {
  return !cache.staples || (Date.now() - cache.loadedAt > CACHE_TTL_MS);
}

/**
 * 从云数据库加载常备粮清单（带并发去重）
 */
function loadFromDb(db) {
  if (cache.loading) return cache.loading;

  cache.loading = (async () => {
    try {
      const res = await db.collection(COLLECTION).doc(DOC_ID).get();
      const items = res.data && Array.isArray(res.data.items) ? res.data.items : null;

      if (items && items.length > 0) {
        cache.staples = items;
      } else {
        // 数据库为空，写入默认值兜底
        try {
          await db.collection(COLLECTION).doc(DOC_ID).set({
            data: { items: DEFAULT_STAPLES, updatedAt: new Date() },
          });
        } catch (e) {
          // set 失败（可能记录已存在）→ 静默回退到默认
          console.warn('[pantry] failed to seed default:', e.message);
        }
        cache.staples = DEFAULT_STAPLES;
      }
    } catch (e) {
      // 文档不存在或其他错误 → 用默认并尝试写入
      console.warn('[pantry] load failed, use default:', e.message);
      try {
        await db.collection(COLLECTION).doc(DOC_ID).set({
          data: { items: DEFAULT_STAPLES, updatedAt: new Date() },
        });
      } catch (e2) {
        console.warn('[pantry] seed failed:', e2.message);
      }
      cache.staples = DEFAULT_STAPLES;
    } finally {
      cache.loadedAt = Date.now();
      cache.loading = null;
    }
    return cache.staples;
  })();

  return cache.loading;
}

/**
 * 获取常备粮清单（异步）
 *
 * @param {Object} db wx-server-sdk 的 db 实例
 * @returns {Promise<string[]>}
 */
async function getStaples(db) {
  if (!isExpired()) return cache.staples;
  return loadFromDb(db);
}

/**
 * 判断某个食材名称是否属于常备粮
 *
 * 双向包含匹配：菜谱里的「花生油」与白名单里的「油」能互相命中
 */
function isPantryStaple(ingredientName, staples) {
  if (!ingredientName || !staples) return false;
  return staples.some(staple =>
    ingredientName.includes(staple) || staple.includes(ingredientName)
  );
}

/**
 * 把常备粮从 missing 列表里过滤掉
 */
function filterPantryFromMissing(missing, staples) {
  return (missing || []).filter(name => !isPantryStaple(name, staples));
}

/**
 * 测试/管理用：清除缓存（下次 getStaples 重新拉库）
 */
function clearCache() {
  cache = { staples: null, loadedAt: 0, loading: null };
}

module.exports = {
  getStaples,
  isPantryStaple,
  filterPantryFromMissing,
  clearCache,
};