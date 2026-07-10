const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const { recommendWithAI } = require('./aiRecommender');
const { fetchWeatherByLLM } = require('./weatherLLM');
const { generateRecipeDraft } = require('./recipeGenerator');
const { getStaples, isPantryStaple, clearCache } = require('./pantry');
const { classifyIngredient } = require('./ingredientClassifier');
const { CATEGORIES, FROZEN_OVERRIDE } = require('./ingredientKnowledge');

const DAY_MS = 86400000;

/**
 * 获取天气（wttr.in 代理）
 * 入参：{ type: 'getWeather' }
 * 返回：{ success, data: { tempC, desc, emoji, city, updatedAt } }
 *
 * 用 wttr.in / {city}?format=j1，无 API Key，但定位精度取决于用户 IP。
 * wttr.in 拉取失败时返回 success:false，让前端走兜底显示。
 */

// 中国大陆地级及以上行政区 + 港澳台 + 海外常用城市
// 注：wttr.in 通过城市英文名查询天气；少数小地名可能识别不到，会返回最近大城市
// 结构：{ 省份中文名: [地级市中文名, ...] }
const WEATHER_CITY_TREE = {
  '华北': {
    '北京': ['Beijing'],
    '天津': ['Tianjin'],
    '河北': ['Shijiazhuang', 'Tangshan', 'Qinhuangdao', 'Handan', 'Xingtai', 'Baoding', 'Zhangjiakou', 'Chengde', 'Cangzhou', 'Langfang', 'Hengshui'],
    '山西': ['Taiyuan', 'Datong', 'Yangquan', 'Changzhi', 'Jincheng', 'Shuozhou', 'Xinzhou', 'Linfen', 'Yuncheng', 'Jinzhong', 'Lüliang'],
    '内蒙古': ['Hohhot', 'Baotou', 'Wuhai', 'Chifeng', 'Tongliao', 'Ordos', 'Hulunbuir', 'Bayannur', 'Ulanqab', 'Xilin Gol'],
  },
  '东北': {
    '辽宁': ['Shenyang', 'Dalian', 'Anshan', 'Fushun', 'Benxi', 'Dandong', 'Jinzhou', 'Yingkou', 'Fuxin', 'Liaoyang', 'Panjin', 'Tieling', 'Chaoyang', 'Huludao'],
    '吉林': ['Changchun', 'Jilin', 'Siping', 'Liaoyuan', 'Tonghua', 'Baishan', 'Songyuan', 'Baicheng', 'Yanbian'],
    '黑龙江': ['Harbin', 'Daqing', 'Qiqihar', 'Mudanjiang', 'Jiamusi', 'Jixi', 'Hegang', 'Shuangyashan', 'Da Hinggan Ling', 'Yichun', 'Heihe', 'Suihua'],
  },
  '华东': {
    '上海': ['Shanghai'],
    '江苏': ['Nanjing', 'Suzhou', 'Wuxi', 'Changzhou', 'Zhenjiang', 'Nantong', 'Yangzhou', 'Yancheng', 'Huai', 'Xuzhou', 'Lianyungang', 'Suqian', 'Taizhou', 'Lishui'],
    '浙江': ['Hangzhou', 'Ningbo', 'Wenzhou', 'Jiaxing', 'Huzhou', 'Shaoxing', 'Jinhua', 'Quzhou', 'Zhoushan', 'Taizhou', 'Lishui'],
    '安徽': ['Hefei', 'Wuhu', 'Bengbu', 'Huainan', 'Maanshan', 'Huaibei', 'Tongling', 'Anqing', 'Fuyang', 'Suzhou', 'Chuzhou', 'Bozhou', 'Chizhou', 'Xuancheng'],
    '福建': ['Fuzhou', 'Xiamen', 'Quanzhou', 'Zhangzhou', 'Putian', 'Sanming', 'Nanping', 'Longyan', 'Ningde'],
    '江西': ['Nanchang', 'Jingdezhen', 'Pingxiang', 'Jiujiang', 'Xinyu', 'Yingtan', 'Ganzhou', 'Ji\'an', 'Yichun', 'Fuzhou', 'Shangrao'],
    '山东': ['Jinan', 'Qingdao', 'Yantai', 'Weifang', 'Zibo', 'Jining', 'Tai\'an', 'Weihai', 'Linyi', 'Dezhou', 'Liaocheng', 'Binzhou', 'Heze', 'Rizhao', 'Dongying'],
  },
  '华中': {
    '河南': ['Zhengzhou', 'Luoyang', 'Kaifeng', 'Anyang', 'Hebi', 'Xinxiang', 'Jiaozuo', 'Puyang', 'Xuchang', 'Luohe', 'Sanmenxia', 'Nanyang', 'Shangqiu', 'Xinyang', 'Zhoukou', 'Zhumadian', 'Pingdingshan'],
    '湖北': ['Wuhan', 'Yichang', 'Xiangyang', 'Jingzhou', 'Shiyan', 'Huangshi', 'Xiaogan', 'Jingmen', 'Ezhou', 'Huanggang', 'Xianning', 'Suizhou', 'Enshi', 'Xiantao', 'Qianjiang', 'Tianmen'],
    '湖南': ['Changsha', 'Hengyang', 'Zhuzhou', 'Xiangtan', 'Yueyang', 'Changde', 'Yiyang', 'Yongzhou', 'Shaoyang', 'Huaihua', 'Loudi', 'Xiangxi'],
  },
  '华南': {
    '广东': ['Guangzhou', 'Shenzhen', 'Dongguan', 'Foshan', 'Zhuhai', 'Zhongshan', 'Huizhou', 'Jiangmen', 'Zhanjiang', 'Maoming', 'Zhaoqing', 'Meizhou', 'Shantou', 'Chaozhou', 'Jieyang', 'Yunfu', 'Yangjiang', 'Qingyuan', 'Shaoguan', 'Heyuan', 'Shanwei'],
    '广西': ['Nanning', 'Guilin', 'Liuzhou', 'Wuzhou', 'Beihai', 'Fangchenggang', 'Guigang', 'Yulin', 'Baise', 'Hezhou', 'Hechi', 'Laibin', 'Chongzuo'],
    '海南': ['Haikou', 'Sanya', 'Wuzhishan', 'Qionghai', 'Wenchang', 'Danzhou'],
  },
  '西南': {
    '重庆': ['Chongqing'],
    '四川': ['Chengdu', 'Mianyang', 'Deyang', 'Zigong', 'Panzhihua', 'Luzhou', 'Dazhou', 'Yibin', 'Nanchong', 'Guang\'an', 'Suining', 'Neijiang', 'Leshan', 'Ziyang', 'Meishan', 'Ya\'an', 'Ab', 'Ganzi', 'Liangshan'],
    '贵州': ['Guiyang', 'Liupanshui', 'Zunyi', 'Anshun', 'Tongren', 'Bijie', 'Qiandongnan', 'Qiannan', 'Qianxinan'],
    '云南': ['Kunming', 'Dali', 'Qujing', 'Yuxi', 'Zhaotong', 'Lijiang', 'Pu\'er', 'Lincang', 'Chuxiong', 'Honghe', 'Wenshan', 'Xishuangbanna', 'Baoshan', 'Dehong', 'Nujiang', 'Diqing'],
    '西藏': ['Lhasa', 'Shigatse', 'Qamdo', 'Nyingchi', 'Shannan', 'Nagqu', 'Ngari'],
  },
  '西北': {
    '陕西': ["Xi'an", 'Xianyang', 'Baoji', 'Tongchuan', 'Weinan', 'Yan\'an', 'Hanzhong', 'Yulin', 'Ankang', 'Shangluo'],
    '甘肃': ['Lanzhou', 'Jiayuguan', 'Jinchang', 'Baiyin', 'Tianshui', 'Pingliang', 'Dunhuang', 'Jiuquan', 'Zhangye', 'Wuwei', 'Qingyang', 'Longnan', 'Linxia', 'Gannan'],
    '青海': ['Xining', 'Haidong', 'Haibei', 'Huangnan', 'Hainan', 'Guoluo', 'Yushu', 'Haixi'],
    '宁夏': ['Yinchuan', 'Shizuishan', 'Wuzhong', 'Guyuan', 'Zhongwei'],
    '新疆': ['Urumqi', 'Kashgar', 'Karamay', 'Hami', 'Changji', 'Ili', 'Bortala', 'Turpan', 'Aksu', 'Hotan', 'Kizilsu', 'Tacheng', 'Altay', 'Shihezi'],
  },
  '港澳台': {
    '香港': ['Hong Kong'],
    '澳门': ['Macau'],
    '台湾': ['Taipei', 'Kaohsiung', 'Taichung', 'Tainan', 'Keelung', 'Hsinchu', 'Chiayi', 'Yilan', 'Hualien', 'Taitung', 'Penghu', 'Kinmen', 'Matsu'],
  },
  '海外': {
    '东南亚': ['Singapore', 'Kuala Lumpur', 'Bangkok', 'Jakarta', 'Manila', 'Ho Chi Minh City', 'Hanoi', 'Yangon', 'Phnom Penh', 'Vientiane', 'Bandar Seri Begawan'],
    '东亚': ['Tokyo', 'Osaka', 'Seoul', 'Busan', 'Ulaanbaatar'],
    '北美': ['New York', 'San Francisco', 'Los Angeles', 'Toronto', 'Vancouver', 'Chicago', 'Washington', 'Boston', 'Seattle', 'Montreal', 'Mexico City'],
    '欧洲': ['London', 'Paris', 'Berlin', 'Madrid', 'Rome', 'Amsterdam', 'Brussels', 'Vienna', 'Prague', 'Warsaw', 'Stockholm', 'Oslo', 'Copenhagen', 'Helsinki', 'Athens', 'Lisbon', 'Dublin', 'Zurich', 'Geneva'],
    '大洋洲': ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Auckland', 'Wellington'],
  },
};

// 拍平为一维数组（向后兼容 + 方便去重）
const WEATHER_CITIES = (() => {
  const seen = new Set();
  const out = [];
  const walk = (tree) => {
    Object.values(tree).forEach(v => {
      if (Array.isArray(v)) {
        v.forEach(name => { if (!seen.has(name)) { seen.add(name); out.push(name); } });
      } else {
        walk(v);
      }
    });
  };
  walk(WEATHER_CITY_TREE);
  return out;
})();

// 省份/区域/海外分组 → 城市中文名（两级）：用于前端 picker 与大模型查询
// 顺序与 WEATHER_CITY_TREE 对齐；city 为中文（去掉「市」字尾让 UI 更紧凑）
const PROVINCE_CITY_CN = {
  '北京': ['北京'],
  '天津': ['天津'],
  '上海': ['上海'],
  '重庆': ['重庆'],
  '河北': ['石家庄', '唐山', '秦皇岛', '邯郸', '邢台', '保定', '张家口', '承德', '沧州', '廊坊', '衡水'],
  '山西': ['太原', '大同', '阳泉', '长治', '晋城', '朔州', '忻州', '临汾', '运城', '晋中', '吕梁'],
  '内蒙古': ['呼和浩特', '包头', '乌海', '赤峰', '通辽', '鄂尔多斯', '呼伦贝尔', '巴彦淖尔', '乌兰察布', '锡林郭勒'],
  '辽宁': ['沈阳', '大连', '鞍山', '抚顺', '本溪', '丹东', '锦州', '营口', '阜新', '辽阳', '盘锦', '铁岭', '朝阳', '葫芦岛'],
  '吉林': ['长春', '吉林', '四平', '辽源', '通化', '白山', '松原', '白城', '延边'],
  '黑龙江': ['哈尔滨', '大庆', '齐齐哈尔', '牡丹江', '佳木斯', '鸡西', '鹤岗', '双鸭山', '大兴安岭', '伊春', '黑河', '绥化'],
  '江苏': ['南京', '苏州', '无锡', '常州', '镇江', '南通', '扬州', '盐城', '淮安', '徐州', '连云港', '宿迁', '泰州'],
  '浙江': ['杭州', '宁波', '温州', '嘉兴', '湖州', '绍兴', '金华', '衢州', '舟山', '台州', '丽水'],
  '安徽': ['合肥', '芜湖', '蚌埠', '淮南', '马鞍山', '淮北', '铜陵', '安庆', '阜阳', '宿州', '滁州', '亳州', '池州', '宣城'],
  '福建': ['福州', '厦门', '泉州', '漳州', '莆田', '三明', '南平', '龙岩', '宁德'],
  '江西': ['南昌', '景德镇', '萍乡', '九江', '新余', '鹰潭', '赣州', '吉安', '宜春', '抚州', '上饶'],
  '山东': ['济南', '青岛', '烟台', '潍坊', '淄博', '济宁', '泰安', '威海', '临沂', '德州', '聊城', '滨州', '菏泽', '日照', '东营'],
  '河南': ['郑州', '洛阳', '开封', '安阳', '鹤壁', '新乡', '焦作', '濮阳', '许昌', '漯河', '三门峡', '南阳', '商丘', '信阳', '周口', '驻马店', '平顶山'],
  '湖北': ['武汉', '宜昌', '襄阳', '荆州', '十堰', '黄石', '孝感', '荆门', '鄂州', '黄冈', '咸宁', '随州', '恩施', '仙桃', '潜江', '天门'],
  '湖南': ['长沙', '衡阳', '株洲', '湘潭', '岳阳', '常德', '益阳', '永州', '邵阳', '怀化', '娄底', '湘西'],
  '广东': ['广州', '深圳', '东莞', '佛山', '珠海', '中山', '惠州', '江门', '湛江', '茂名', '肇庆', '梅州', '汕头', '潮州', '揭阳', '云浮', '阳江', '清远', '韶关', '河源', '汕尾'],
  '广西': ['南宁', '桂林', '柳州', '梧州', '北海', '防城港', '贵港', '玉林', '百色', '贺州', '河池', '来宾', '崇左'],
  '海南': ['海口', '三亚', '五指山', '琼海', '文昌', '儋州'],
  '四川': ['成都', '绵阳', '德阳', '自贡', '攀枝花', '泸州', '达州', '宜宾', '南充', '广安', '遂宁', '内江', '乐山', '资阳', '眉山', '雅安', '阿坝', '甘孜', '凉山'],
  '贵州': ['贵阳', '六盘水', '遵义', '安顺', '铜仁', '毕节', '黔东南', '黔南', '黔西南'],
  '云南': ['昆明', '大理', '曲靖', '玉溪', '昭通', '丽江', '普洱', '临沧', '楚雄', '红河', '文山', '西双版纳', '保山', '德宏', '怒江', '迪庆'],
  '西藏': ['拉萨', '日喀则', '昌都', '林芝', '山南', '那曲', '阿里'],
  '陕西': ['西安', '咸阳', '宝鸡', '铜川', '渭南', '延安', '汉中', '榆林', '安康', '商洛'],
  '甘肃': ['兰州', '嘉峪关', '金昌', '白银', '天水', '平凉', '敦煌', '酒泉', '张掖', '武威', '庆阳', '陇南', '临夏', '甘南'],
  '青海': ['西宁', '海东', '海北', '黄南', '海南州', '果洛', '玉树', '海西'],
  '宁夏': ['银川', '石嘴山', '吴忠', '固原', '中卫'],
  '新疆': ['乌鲁木齐', '喀什', '克拉玛依', '哈密', '昌吉', '伊犁', '博尔塔拉', '吐鲁番', '阿克苏', '和田', '克孜勒苏', '塔城', '阿勒泰', '石河子'],
  '香港': ['香港'],
  '澳门': ['澳门'],
  '台湾': ['台北', '高雄', '台中', '台南', '基隆', '新竹', '嘉义', '宜兰', '花莲', '台东', '澎湖', '金门', '马祖'],
  '海外': ['新加坡', '吉隆坡', '曼谷', '雅加达', '马尼拉', '胡志明市', '河内', '仰光', '金边', '万象', '斯里巴加湾', '东京', '大阪', '首尔', '釜山', '乌兰巴托', '纽约', '旧金山', '洛杉矶', '多伦多', '温哥华', '芝加哥', '华盛顿', '波士顿', '西雅图', '蒙特利尔', '墨西哥城', '伦敦', '巴黎', '柏林', '马德里', '罗马', '阿姆斯特丹', '布鲁塞尔', '维也纳', '布拉格', '华沙', '斯德哥尔摩', '奥斯陆', '哥本哈根', '赫尔辛基', '雅典', '里斯本', '都柏林', '苏黎世', '日内瓦', '悉尼', '墨尔本', '布里斯班', '珀斯', '奥克兰', '惠灵顿'],
};

// 中文城市 → wttr.in 英文 key 的查询映射（含消歧）；用于 wttr.in 兜底
// 仅列存在歧义或需要特殊处理的；多数情况下与 PROVINCE_CITY_CN 一一对应
const CN_TO_EN = {
  '宜春': 'Yichun,Jiangxi',         // 默认 Yichun 为黑龙江伊春
  '抚州': 'Fuzhou,Jiangxi',          // 江西抚州
  '宿州': 'Suzhou,Anhui',            // 安徽宿州
  '玉林': 'Yulin,Guangxi',           // 广西玉林
  '榆林': 'Yulin,Shaanxi',           // 陕西榆林
  '海南州': 'Hainan,Qinghai',
  '阿坝': 'Ab',
  '甘孜': 'Ganzi',
  '凉山': 'Liangshan',
  '黔东南': 'Qiandongnan',
  '黔南': 'Qiannan',
  '黔西南': 'Qianxinan',
  '西双版纳': 'Xishuangbanna',
  '普洱': "Pu'er",
  '红河': 'Honghe',
  '文山': 'Wenshan',
  '德宏': 'Dehong',
  '怒江': 'Nujiang',
  '迪庆': 'Diqing',
  '西安': "Xi'an",
  '延安': "Yan'an",
  '广安': "Guang'an",
  '雅安': "Ya'an",
  '吉安': "Ji'an",
  '泰安': "Tai'an",
  '延边': 'Yanbian',
};

function listWeatherCities() {
  // 两级：省份（中文）→ 城市（中文），给前端 picker 用
  const tree = PROVINCE_CITY_CN;
  const flat = [];
  Object.values(tree).forEach(arr => arr.forEach(c => { if (!flat.includes(c)) flat.push(c); }));
  return {
    success: true,
    data: {
      tree,
      flat,
    },
  };
}

// 城市消歧：wttr.in 英文重名时，附加省份后缀确保查对地方
// key 是中文城市名，value 是用于 wttr.in 查询的更精确表达
const CITY_DISAMBIG = {
  '宜春': 'Yichun,Jiangxi',
  '抚州': 'Fuzhou,Jiangxi',
  '宿州': 'Suzhou,Anhui',
  '玉林': 'Yulin,Guangxi',
  '榆林': 'Yulin,Shaanxi',
  '海南州': 'Hainan,Qinghai',
};

function resolveWttrTarget(cityCn, provinceCn) {
  if (!cityCn) return 'Beijing';
  if (CITY_DISAMBIG[cityCn]) return CITY_DISAMBIG[cityCn];
  return cityCn;
}

async function getWeather(event) {
  const { lat, lon, city, province } = event || {};

  // 1. 优先大模型：定位 / 城市都能直接问
  try {
    const llmData = await fetchWeatherByLLM({ lat, lon, city, province });
    if (llmData) {
      return {
        success: true,
        data: llmData,
      };
    }
  } catch (e) {
    console.warn('[getWeather] LLM fallback triggered:', e.message);
  }

  // 2. 兜底：wttr.in（仅按城市/坐标，不做饮食建议；尽量保证卡片不空白）
  return await getWeatherByWttr({ lat, lon, city, province });
}

async function getWeatherByWttr({ lat, lon, city, province }) {
  let target;
  if (typeof lat === 'number' && typeof lon === 'number') {
    target = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  } else if (city) {
    target = resolveWttrTarget(String(city), province);
  } else {
    target = 'Beijing';
  }
  try {
    const url = `https://wttr.in/${encodeURIComponent(target)}?format=j1`;
    const raw = await fetchText(url, 5000);
    if (!raw) {
      return { success: false, errMsg: '天气服务无响应' };
    }
    const data = JSON.parse(raw);
    const cur = data.current_condition && data.current_condition[0];
    const area = data.nearest_area && data.nearest_area[0];
    if (!cur) {
      return { success: false, errMsg: '天气数据缺失' };
    }
    const descEn = (cur.weatherDesc && cur.weatherDesc[0] && cur.weatherDesc[0].value) || '';
    const descZh = mapWeatherDesc(descEn);
    const cityName = (area && area.areaName && area.areaName[0] && area.areaName[0].value) || target;
    const emoji = pickWeatherEmoji(descEn);
    const tip = pickWeatherTip({ descEn, tempC: Number(cur.temp_C), feelsLikeC: Number(cur.FeelsLikeC), humidity: Number(cur.humidity) });
    const forecast = parseForecast(data);
    return {
      success: true,
      data: {
        tempC: cur.temp_C,
        feelsLikeC: cur.FeelsLikeC,
        humidity: cur.humidity,
        desc: descZh,
        descEn,
        emoji,
        city: cityName,
        tip,
        dietTips: tip ? [tip] : [],
        trafficTip: '',
        forecast,
        source: 'wttr',
        updatedAt: new Date().toISOString(),
      },
    };
  } catch (e) {
    return { success: false, errMsg: '天气获取失败：' + (e.message || '网络异常') };
  }
}

// Node 原生 https GET（云函数无外网 fetch）
function fetchText(urlStr, timeoutMs) {
  return new Promise((resolve) => {
    const lib = urlStr.startsWith('https') ? require('https') : require('http');
    const req = lib.get(urlStr, { timeout: timeoutMs || 5000 }, (res) => {
      let buf = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { buf += chunk; });
      res.on('end', () => resolve(buf));
    });
    req.on('timeout', () => { req.destroy(); resolve(''); });
    req.on('error', () => resolve(''));
  });
}

// wttr.in 英文描述 → 中文短词
function mapWeatherDesc(descEn) {
  const map = {
    'Clear': '晴',
    'Sunny': '晴',
    'Partly cloudy': '多云',
    'Cloudy': '阴',
    'Overcast': '阴',
    'Mist': '雾',
    'Fog': '雾',
    'Light rain': '小雨',
    'Patchy light rain': '小雨',
    'Moderate rain': '中雨',
    'Heavy rain': '大雨',
    'Light snow': '小雪',
    'Patchy light snow': '小雪',
    'Moderate snow': '中雪',
    'Heavy snow': '大雪',
    'Thundery outbreaks possible': '雷雨',
    'Thunderstorm': '雷雨',
  };
  return map[descEn] || descEn;
}

function pickWeatherEmoji(descEn) {
  const d = descEn.toLowerCase();
  if (d.includes('thunder')) return '⛈️';
  if (d.includes('snow')) return '❄️';
  if (d.includes('rain')) return '🌧️';
  if (d.includes('fog') || d.includes('mist')) return '🌫️';
  if (d.includes('overcast')) return '☁️';
  if (d.includes('cloudy')) return '⛅';
  if (d.includes('clear') || d.includes('sunny')) return '☀️';
  return '🌤️';
}

// 出行 + 吃饭建议（按规则顺序匹配）
function pickWeatherTip({ descEn, tempC, feelsLikeC, humidity }) {
  const d = (descEn || '').toLowerCase();
  if (d.includes('thunder')) return '有雷雨，尽量不外出，今晚在家做点热乎的吧';
  if (d.includes('heavy rain') || d.includes('torrential')) return '暴雨，避免外出，适合做顿暖胃的汤面';
  if (d.includes('rain')) return '有雨，回家路上注意；晚上做点热汤暖暖身';
  if (d.includes('snow')) return '下雪啦！适合做锅子、炖菜这种热气腾腾的';
  if (d.includes('fog') || d.includes('mist')) return '有雾，开车慢行；今晚做点清淡的不错';
  if (feelsLikeC >= 33) return '体感闷热，建议清淡少油，多做凉拌、绿豆汤';
  if (feelsLikeC >= 28 && humidity >= 70) return '闷热潮湿，避免大荤厚油，吃点清爽的吧';
  if (feelsLikeC <= 0) return '寒潮级别！适合炖、煮、热汤，记得加辣';
  if (feelsLikeC <= 8) return '天气偏凉，今晚适合做锅子、砂锅、热汤';
  if (tempC >= 28 && d.includes('clear')) return '热晴天，少煎炸、多果蔬，配杯凉茶更舒服';
  if (tempC <= 15 && d.includes('clear')) return '秋凉感十足，做点暖和的饭菜正合适';
  if (d.includes('clear') || d.includes('sunny')) return '天气不错，做啥都顺手';
  return '';
}

// 取 3 日预报（含今天），每条 { date, minC, maxC, descEn, emoji, descZh }
function parseForecast(data) {
  const days = (data && data.weather) || [];
  if (!Array.isArray(days) || days.length === 0) return [];
  return days.slice(0, 3).map((d) => {
    const descEn = (d.hourly && d.hourly[4] && d.hourly[4].weatherDesc && d.hourly[4].weatherDesc[0] && d.hourly[4].weatherDesc[0].value) || '';
    return {
      date: d.date || '',
      minC: d.mintempC || '',
      maxC: d.maxtempC || '',
      descEn,
      descZh: mapWeatherDesc(descEn),
      emoji: pickWeatherEmoji(descEn),
    };
  });
}

// ===== 天气自适应评分 =====
// 输入：weatherForecast = [{ date, minC, maxC, descEn, descZh, emoji }, ...]（最多 3 天）
// 输出：{ score, reason, trend } —— score 加到推荐 score；reason 用于前端展示；trend 给前端一句话
function buildWeatherContext(weatherForecast) {
  if (!Array.isArray(weatherForecast) || weatherForecast.length === 0) return null;
  // 归一化成 [{ day: 0/1/2, temp: maxC, descEn, descZh }]
  const days = weatherForecast.slice(0, 3).map((d, idx) => ({
    day: idx,
    temp: Number(d.maxC),
    minC: Number(d.minC),
    descEn: (d.descEn || '').toLowerCase(),
    descZh: d.descZh || '',
  }));
  if (!days.some(d => Number.isFinite(d.temp))) return null;
  return { days };
}

// 给单道菜算天气分（0 ~ 30 分），按 day 权重 day0 > day1 > day2
function weatherScoreFor(recipe, wxCtx) {
  if (!wxCtx) return { score: 0, reason: null };
  let total = 0;
  let dominantReason = null;
  let maxDayContribution = 0;
  const weights = [1.0, 0.55, 0.3]; // 今天 > 明天 > 后天

  const style = recipe.style || '';
  const health = recipe.healthTags || [];

  wxCtx.days.forEach((d, i) => {
    const w = weights[i] || 0.2;
    const isCold = (Number.isFinite(d.temp) && d.temp <= 10) || d.descEn.includes('snow') || d.descEn.includes('rain');
    const isHot = (Number.isFinite(d.temp) && d.temp >= 28) || (Number.isFinite(d.temp) && d.temp >= 26 && d.descEn.includes('clear'));
    const isHumidHot = isHot; // 简化处理：热天一并当湿热看

    let bonus = 0;
    let reason = null;

    if (isCold) {
      if (style === 'spicy') { bonus = 12; reason = '冷天适合来点辣的'; }
      else if (style === 'rich') { bonus = 8; reason = '冷天来点浓郁的更暖和'; }
      else if (health.includes('light') && style === 'light') { bonus = -4; }
    } else if (isHot) {
      if (style === 'light') { bonus = 10; reason = '热天适合清淡的'; }
      else if (health.includes('lowOil')) { bonus = 6; }
      else if (style === 'spicy' || style === 'rich') { bonus = -3; }
    } else if (isHumidHot) {
      if (style === 'light') { bonus = 4; }
    }

    const contribution = bonus * w;
    total += contribution;
    if (contribution > maxDayContribution) {
      maxDayContribution = contribution;
      if (reason) dominantReason = reason;
    }
  });

  return {
    score: Math.round(total),
    reason: dominantReason,
  };
}

// 一句话总结 3 天天气趋势（供推荐页头部展示）
function summarizeWeatherTrend(wxCtx) {
  if (!wxCtx) return null;
  const rains = wxCtx.days.filter(d => d.descEn.includes('rain')).length;
  const snows = wxCtx.days.filter(d => d.descEn.includes('snow')).length;
  const colds = wxCtx.days.filter(d => Number.isFinite(d.temp) && d.temp <= 10).length;
  const hots = wxCtx.days.filter(d => Number.isFinite(d.temp) && d.temp >= 28).length;
  if (snows > 0) return '未来几天有雪，建议多做热汤、炖菜';
  if (rains >= 2) return '未来几天阴雨，多备热菜暖身';
  if (rains === 1) return '近日有雨，晚上安排暖和的菜';
  if (colds >= 2) return '未来几天偏凉，适合炖煮、辣味';
  if (hots >= 2) return '未来几天偏热，建议清淡少油';
  return null;
}
/**
 * 返回结构增强：
 * - items 每条带 isExpired / isExpiring（基于 bestBeforeAt、expiresAt 实时计算）
 * - summary：{ totalCount, expiringCount, expiredCount, freshCount }
 * - expiredItems / expiringItems：仅含 name + ingredientId，供前端提醒使用
 *
 * 老数据兼容：
 * - 如果某条 item 缺少 bestBeforeAt / expiresAt（即在分类与保质期功能上线前入库的数据），
 *   自动根据 name + storage 推断 bestDays / shelfDays 并写回数据库，再走装饰。
 */
async function getFridge(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  try {
    const { data } = await db.collection('user_fridge').where({ _openid: openid }).get();
    if (data.length === 0) {
      await db.collection('user_fridge').add({
        data: { _openid: openid, items: [], updatedAt: new Date() },
      });
      return { success: true, data: { items: [], summary: emptySummary(), expiredItems: [], expiringItems: [] } };
    }

    const fridgeDoc = data[0];
    const rawItems = fridgeDoc.items || [];

    // 老数据回填：缺最佳食用期字段的项，按名称 + storage 推断并写回
    const filledItems = await backfillMissingFreshness(rawItems, openid);

    const now = Date.now();
    const items = filledItems.map(item => decorateFreshness(item, now));

    // 若本轮发生了回填，主动把填充结果写回数据库，避免下次再算
    if (filledItems !== rawItems) {
      try {
        await db.collection('user_fridge').where({ _openid: openid }).update({
          data: { items: filledItems, updatedAt: new Date() },
        });
      } catch (e) {
        // 写回失败不影响本次返回
        console.warn('[getFridge] backfill writeback failed:', e.message);
      }
    }

    const summary = items.reduce(
      (acc, item) => {
        acc.totalCount++;
        if (item.isExpired) acc.expiredCount++;
        else if (item.isExpiring) acc.expiringCount++;
        else acc.freshCount++;
        return acc;
      },
      { totalCount: 0, freshCount: 0, expiringCount: 0, expiredCount: 0 }
    );

    const expiredItems = items.filter(i => i.isExpired).map(pickForReminder);
    const expiringItems = items.filter(i => i.isExpiring).map(pickForReminder);

    return {
      success: true,
      data: { ...fridgeDoc, items, summary, expiredItems, expiringItems },
    };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 为缺 bestBeforeAt / expiresAt 的老数据补齐保质期字段
 * - 返回原数组（未修改时）或新数组（发生过补全）
 */
async function backfillMissingFreshness(items, openid) {
  let changed = false;
  const result = [];
  for (const item of items) {
    if (item.bestBeforeAt && item.expiresAt) {
      result.push(item);
      continue;
    }
    // 缺保质期字段，按名 + storage 推断
    let bestDays = 7;
    let shelfDays = 14;
    let category = item.category;
    try {
      const cls = await classifyIngredient(item.name);
      category = cls.category;
      bestDays = cls.bestDays;
      shelfDays = cls.shelfDays;
      if (item.storage === 'frozen' && FROZEN_OVERRIDE[cls.category]) {
        bestDays = FROZEN_OVERRIDE[cls.category].bestDays;
        shelfDays = FROZEN_OVERRIDE[cls.category].shelfDays;
      }
    } catch (e) {
      // 兜底：保持 bestDays/shelfDays 默认值（7 / 14）
    }
    const addedAt = item.addedAt ? new Date(item.addedAt) : new Date();
    result.push({
      ...item,
      category,
      bestDays,
      shelfDays,
      bestBeforeAt: new Date(addedAt.getTime() + bestDays * DAY_MS),
      expiresAt: new Date(addedAt.getTime() + shelfDays * DAY_MS),
    });
    changed = true;
  }
  return changed ? result : items;
}

/**
 * 计算单条食材的新鲜度状态
 * - isExpired: 已过期（today > expiresAt）
 * - isExpiring: 临期（bestBeforeAt < today ≤ expiresAt）
 * - 同时返回 bestDaysLeft / shelfDaysLeft 便于前端显示
 * - storageDisplay: 展示用的存储方式，兼容老数据
 *   - 已有 storage 字段 → 原样
 *   - 无字段 + 类别属于肉/禽/海 → 'frozen'
 *   - 其它 → 'fresh'
 */
function decorateFreshness(item, nowMs) {
  const bestBeforeMs = item.bestBeforeAt ? new Date(item.bestBeforeAt).getTime() : null;
  const expiresMs = item.expiresAt ? new Date(item.expiresAt).getTime() : null;

  const bestDaysLeft = bestBeforeMs != null ? Math.ceil((bestBeforeMs - nowMs) / DAY_MS) : null;
  const shelfDaysLeft = expiresMs != null ? Math.ceil((expiresMs - nowMs) / DAY_MS) : null;

  const isExpired = expiresMs != null && nowMs > expiresMs;
  const isExpiring = !isExpired && bestBeforeMs != null && nowMs > bestBeforeMs;

  // 推断展示用 storage：已有尊重用户选择，老数据按类别兜底
  const storageDisplay = item.storage === 'frozen' || item.storage === 'fresh'
    ? item.storage
    : (item.category === 'meat' || item.category === 'poultry' || item.category === 'seafood')
      ? 'frozen'
      : 'fresh';

  return {
    ...item,
    isExpired,
    isExpiring,
    bestDaysLeft,
    shelfDaysLeft,
    storageDisplay,
  };
}

function pickForReminder(item) {
  return {
    ingredientId: item.ingredientId,
    name: item.name,
    category: item.category,
    bestDaysLeft: item.bestDaysLeft,
    shelfDaysLeft: item.shelfDaysLeft,
  };
}

function emptySummary() {
  return { totalCount: 0, freshCount: 0, expiringCount: 0, expiredCount: 0 };
}

/**
 * 添加食材
 *
 * 流程：
 * 1. 调 classifyIngredient 获取 category/bestDays/shelfDays（词典/AI/兜底）
 * 2. 计算 bestBeforeAt / expiresAt
 * 3. 写入 user_fridge.items
 */
async function addIngredient(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { ingredient } = event;
  if (!ingredient || !ingredient.name) {
    return { success: false, errMsg: '缺少食材信息' };
  }

  try {
    const classification = await classifyIngredient(ingredient.name);

    // 尊重用户选择的添加时间；非法值兜底为 now
    let addedAt;
    if (ingredient.addedAt) {
      const parsed = ingredient.addedAt instanceof Date
        ? ingredient.addedAt
        : new Date(ingredient.addedAt);
      addedAt = isNaN(parsed.getTime()) ? new Date() : parsed;
    } else {
      addedAt = new Date();
    }
    const now = addedAt;
    const ingredientId = 'ing_' + Date.now();

    // 存储方式：fresh 冷藏（默认）/ frozen 冷冻
    // 冷冻时套用 FROZEN_OVERRIDE 表（仅肉/禽/海有意义）
    const storage = ingredient.storage === 'frozen' ? 'frozen' : 'fresh';
    let { bestDays, shelfDays } = classification;
    if (storage === 'frozen' && FROZEN_OVERRIDE[classification.category]) {
      bestDays = FROZEN_OVERRIDE[classification.category].bestDays;
      shelfDays = FROZEN_OVERRIDE[classification.category].shelfDays;
    }

    const newItem = {
      ingredientId,
      name: ingredient.name,
      category: classification.category,
      categoryName: CATEGORIES[classification.category]?.name || '其他',
      amount: ingredient.amount || 1,
      unit: ingredient.unit || '个',
      storage,
      bestDays,
      shelfDays,
      // 保质期基于「用户设定的添加时间」而非云端 now
      bestBeforeAt: new Date(addedAt.getTime() + bestDays * DAY_MS),
      expiresAt: new Date(addedAt.getTime() + shelfDays * DAY_MS),
      isExpiring: false,
      isExpired: false,
      addedAt: addedAt,
    };

    const { data } = await db.collection('user_fridge').where({ _openid: openid }).get();
    if (data.length === 0) {
      await db.collection('user_fridge').add({
        data: { _openid: openid, items: [newItem], updatedAt: now },
      });
    } else {
      await db.collection('user_fridge').where({ _openid: openid }).update({
        data: {
          items: db.command.push(newItem),
          updatedAt: now,
        },
      });
    }
    return { success: true, data: { item: newItem, source: classification.source } };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 更新食材
 */
async function updateIngredient(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { ingredientId, isExpiring } = event;
  try {
    const { data } = await db.collection('user_fridge').where({ _openid: openid }).get();
    if (data.length === 0) return { success: false, errMsg: '冰箱不存在' };

    const items = data[0].items.map(item => {
      if (item.ingredientId === ingredientId) {
        return { ...item, isExpiring: isExpiring !== undefined ? isExpiring : !item.isExpiring };
      }
      return item;
    });

    await db.collection('user_fridge').where({ _openid: openid }).update({
      data: { items, updatedAt: new Date() },
    });
    return { success: true };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 删除食材
 */
async function deleteIngredient(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { ingredientId } = event;
  if (!ingredientId) return { success: false, errMsg: '缺少食材ID' };

  try {
    const { data } = await db.collection('user_fridge').where({ _openid: openid }).get();
    if (data.length === 0) return { success: false, errMsg: '冰箱不存在' };

    const items = data[0].items.filter(item => item.ingredientId !== ingredientId);
    await db.collection('user_fridge').where({ _openid: openid }).update({
      data: { items, updatedAt: new Date() },
    });
    return { success: true };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 推荐菜谱
 *
 * 优先级：
 * 1. 冰箱为空 / 食材不足 → 提醒买菜，返回空
 * 2. 冰箱有过期食材 → 顶部强提示「建议先处理」
 * 3. 冰箱有临期食材 → 临期食材优先用掉（score +25）
 * 4. 无临期 → 按「最佳食用期剩余天数」升序，剩余越少越优先
 * 5. 再按口味、人数、健康目标、忌口、近 3 天降权调整
 * 6. 过期食材不参与匹配（视为不存在）
 */
async function recommendMeal(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { mealType = 'dinner', servings = 1, healthGoal = 'balance', tastes = null, weatherForecast = null } = event;

  try {
    const [fridgeRes, profileRes, logsRes, visibleRecipes, pantryStaples] = await Promise.all([
      db.collection('user_fridge').where({ _openid: openid }).get(),
      db.collection('user_profiles').where({ _openid: openid }).get(),
      db.collection('meal_logs').where({ _openid: openid }).orderBy('cookedAt', 'desc').limit(10).get(),
      loadVisibleRecipes(openid),
      getStaples(db),
    ]);

    const now = Date.now();
    const allItems = (fridgeRes.data[0]?.items || []).map(i => decorateFreshness(i, now));

    // 过期食材：从可用食材池中剔除
    const usableItems = allItems.filter(i => !i.isExpired);
    const expiredItems = allItems.filter(i => i.isExpired);
    const expiringItems = allItems.filter(i => i.isExpiring);

    const usableNames = usableItems.map(i => i.name);
    const expiringNames = expiringItems.map(i => i.name);
    const fridgeCount = usableNames.length;
    const fridgeTotalCount = allItems.length;

    const profile = profileRes.data[0] || {};
    const allergies = profile.allergies || [];
    const recentRecipeIds = logsRes.data.slice(0, 3).map(l => l.recipeId);
    const maxMinutes = profile.maxCookMinutes || 60;
    const userTastes = (tastes && tastes.length > 0) ? tastes : (profile.taste || []);

    // 优先匹配指定餐次 or 'all' 的菜谱；同时也要算上没有任何 mealType 字段的菜
    const recipesRes = { data: visibleRecipes.filter(r => {
      const mt = r.mealType;
      return !mt || mt === 'all' || mt === mealType;
    }) };

    // ===== 冰箱状态检查 =====
    if (fridgeTotalCount === 0) {
      return {
        success: true,
        data: null,
        fridgeWarning: 'fridgeEmpty',
        tip: '冰箱空空如也，快去添加食材吧！',
        suggestion: '建议去「我的冰箱」添加现有食材，或直接买菜回来再推荐',
      };
    }
    if (fridgeCount === 0) {
      // 总食材 > 0 但全部过期
      return {
        success: true,
        data: null,
        fridgeWarning: 'allExpired',
        tip: `冰箱里 ${expiredItems.length} 种食材已过期`,
        suggestion: '建议先清理过期食材，再去买菜回来重新推荐',
        expiredIngredients: expiredItems.map(i => i.name),
      };
    }
    if (fridgeCount < 3) {
      return {
        success: true,
        data: null,
        fridgeWarning: 'fridgeLow',
        tip: `冰箱只有 ${fridgeCount} 种可用食材，食材偏少`,
        suggestion: '建议再添几种食材，或者直接去买菜后再来推荐',
      };
    }

    // ===== 第一步：基础过滤 =====
    // 耗时、忌口通过；有至少一种「非过期」冰箱食材匹配
    let candidates = recipesRes.data.filter(recipe => {
      if ((recipe.prepMinutes || 0) + (recipe.cookMinutes || 0) > maxMinutes) return false;
      const recipeIngredients = recipe.ingredients.map(i => i.name);
      if (allergies.some(a => recipeIngredients.some(n => n.includes(a)))) return false;
      const hasMatch = recipeIngredients.some(name =>
        usableNames.some(usableName =>
          name.includes(usableName) || usableName.includes(name)
        )
      );
      return hasMatch;
    });

    // 无任何候选
    if (candidates.length === 0) {
      return {
        success: true,
        data: null,
        fridgeWarning: 'noMatch',
        tip: '冰箱食材与现有菜谱匹配度较低',
        suggestion: '可以尝试添加更多常见食材，或买菜后重新推荐',
      };
    }

    // ===== 第二步：计算每个菜的覆盖率与缺料（仅算可用食材） =====
    candidates = candidates.map(recipe => {
      const recipeIngredients = recipe.ingredients.map(i => i.name);
      const matched = recipeIngredients.filter(name =>
        isPantryStaple(name, pantryStaples) ||
        usableNames.some(usableName =>
          name.includes(usableName) || usableName.includes(name)
        )
      );
      const missing = recipeIngredients.filter(name =>
        !isPantryStaple(name, pantryStaples) &&
        !usableNames.some(usableName =>
          name.includes(usableName) || usableName.includes(name)
        )
      );
      return {
        ...recipe,
        matchedIngredients: matched,
        missingIngredients: missing,
        coverage: matched.length / recipeIngredients.length,
        matchedCount: matched.length,
        totalCount: recipeIngredients.length,
      };
    });

    // ===== 第三步：构建最佳食用期查表（用于无临期食材时的二级排序） =====
    // bestDaysLeft 越小越该优先用掉
    const bestDaysLeftByName = new Map();
    usableItems.forEach(item => {
      const days = item.bestDaysLeft;
      if (days == null) return;
      const prev = bestDaysLeftByName.get(item.name);
      if (prev == null || days < prev) bestDaysLeftByName.set(item.name, days);
    });

    const bestDaysLeftForMatch = (matchedNames) => {
      let min = Infinity;
      matchedNames.forEach(name => {
        // 用最长匹配键（与前面的 substring 匹配语义一致）
        let found = null;
        for (const [key, days] of bestDaysLeftByName.entries()) {
          if (name.includes(key) || key.includes(name)) {
            if (found == null || days < found) found = days;
          }
        }
        if (found != null && found < min) min = found;
      });
      return min === Infinity ? null : min;
    };

    // ===== 第四步：对候选菜进行评分 =====
    const weatherCtx = buildWeatherContext(weatherForecast);
    candidates = candidates.map(recipe => {
      let score = 0;

      // 4.1 临期食材优先（最高权重）
      const hasExpiring = recipe.matchedIngredients.some(name =>
        expiringNames.some(e => name.includes(e) || e.includes(name))
      );
      if (hasExpiring) score += 25;

      // 4.2 最佳食用期剩余天数排序（无临期时的主力排序）
      if (!hasExpiring) {
        const days = bestDaysLeftForMatch(recipe.matchedIngredients);
        if (days != null) {
          // 剩余 0 天 +20，1 天 +15，2 天 +10，3 天 +5，更久不加分
          if (days <= 0) score += 20;
          else if (days === 1) score += 15;
          else if (days === 2) score += 10;
          else if (days === 3) score += 5;
        }
      }

      // 4.3 近 3 天做过的菜降权
      if (recentRecipeIds.includes(recipe._id)) score -= 50;

      // 4.4 健康目标匹配
      if (recipe.healthTags) {
        if (healthGoal === 'light' && (recipe.healthTags.includes('lowOil') || recipe.healthTags.includes('highFiber'))) score += 10;
        if (healthGoal === 'filling' && (recipe.healthTags.includes('highProtein') || recipe.healthTags.includes('mediumCalorie'))) score += 10;
        if (healthGoal === 'muscle' && recipe.healthTags.includes('highProtein')) score += 15;
      }

      // 4.5 口味匹配加分
      if (userTastes.length > 0 && recipe.tasteTags && Array.isArray(recipe.tasteTags)) {
        const matched = recipe.tasteTags.filter(t => userTastes.includes(t)).length;
        score += matched * 12;
      }

      // 4.6 份量匹配（人数接近的加分）
      const recipeServings = recipe.servings || 2;
      const diff = Math.abs(recipeServings - servings);
      if (diff === 0) score += 5;
      else if (diff === 1) score += 2;

      // 4.7 天气自适应（3 日加权，最高 ~18 分；与原有体系叠加不冲突）
      const wxEval = weatherScoreFor(recipe, weatherCtx);
      score += wxEval.score;
      recipe.weatherReason = wxEval.reason;

      return { ...recipe, score };
    });

    // 相同覆盖率下按评分排序
    candidates.sort((a, b) => {
      if (Math.abs(b.coverage - a.coverage) > 0.05) return b.coverage - a.coverage;
      return b.score - a.score;
    });

    // 覆盖率 ≥ 50% 的菜优先展示，不够则放宽到 30%+
    const goodCandidates = candidates.filter(r => r.coverage >= 0.5);
    const displayCandidates = goodCandidates.length >= 3 ? goodCandidates : candidates.filter(r => r.coverage >= 0.3);

    if (displayCandidates.length === 0 && candidates.length > 0) {
      displayCandidates.push(...candidates.slice(0, 3));
    }

    const primary = displayCandidates[0];
    const alternatives = displayCandidates.slice(1, 4);

    const formatReason = (recipe) => {
      const missingNames = recipe.missingIngredients.slice(0, 3).join('、');
      if (recipe.coverage >= 0.9) {
        return '食材几乎齐全，可以直接做';
      }
      if (recipe.missingIngredients.length > 0) {
        return `缺「${missingNames}」等${recipe.missingIngredients.length}种`;
      }
      return `有 ${recipe.matchedCount}/${recipe.totalCount} 种食材`;
    };

    // ===== 第五步：尝试 AI 增强（超时/失败则降级到规则） =====
    const recipeById = new Map(displayCandidates.map(r => [r._id, r]));
    const aiContext = {
      servings,
      mealType,
      healthGoal,
      tastes: userTastes,
      allergies,
      fridgeNames: usableNames,
      expiringNames,
      recentNames: logsRes.data.slice(0, 3).map(l => l.recipeName).filter(Boolean),
    };

    const aiResult = await recommendWithAI(aiContext, displayCandidates);

    let pickedPrimary = primary;
    let pickedAlternatives = alternatives;
    let aiPowered = false;

    if (aiResult && aiResult.primary && recipeById.has(aiResult.primary.recipeId)) {
      const aiPrimary = recipeById.get(aiResult.primary.recipeId);
      const aiAlts = aiResult.alternatives
        .map(a => recipeById.get(a.recipeId))
        .filter(Boolean);

      // AI 主推必须是当前 primary 或 alternatives 中已筛选出的（保证其他字段齐全）
      pickedPrimary = aiPrimary;
      pickedAlternatives = aiAlts.length > 0
        ? aiAlts.slice(0, 2)
        : alternatives.slice(0, 2);

      // AI 备选不足 2 个时，用规则备选补齐
      if (pickedAlternatives.length < 2) {
        const filled = new Set([pickedPrimary._id, ...pickedAlternatives.map(r => r._id)]);
        for (const r of alternatives) {
          if (pickedAlternatives.length >= 2) break;
          if (!filled.has(r._id)) {
            pickedAlternatives.push(r);
            filled.add(r._id);
          }
        }
      }

      aiPowered = true;
    }

    const buildRecipeCard = (recipe, aiReason, aiHighlights) => {
      const parts = [];
      if (aiReason) parts.push(aiReason);
      else if (recipe.weatherReason) parts.push(recipe.weatherReason);
      const baseReason = aiReason || recipe.weatherReason || formatReason(recipe);
      return {
        recipeId: recipe._id,
        name: recipe.name,
        reason: baseReason,
        weatherReason: recipe.weatherReason || null,
        ...(aiHighlights && aiHighlights.length > 0 ? { highlights: aiHighlights } : {}),
        coverage: recipe.coverage,
        matchedCount: recipe.matchedCount,
        totalCount: recipe.totalCount,
        missingIngredients: recipe.missingIngredients,
        totalMinutes: (recipe.prepMinutes || 0) + (recipe.cookMinutes || 0),
        difficultyText: recipe.difficulty === 1 ? '简单' : recipe.difficulty === 2 ? '中等' : '较难',
        mainTool: recipe.tools?.[0] || '炒锅',
      };
    };

    return {
      success: true,
      data: {
        fridgeCount,
        matchedCount: displayCandidates.length,
        aiPowered,
        primary: buildRecipeCard(
          pickedPrimary,
          aiPowered ? aiResult.primary.reason : null,
          aiPowered ? aiResult.primary.highlights : null
        ),
        alternatives: pickedAlternatives.map((r, idx) => {
          const altInfo = aiPowered ? aiResult.alternatives.find(a => a.recipeId === r._id) : null;
          return buildRecipeCard(r, altInfo?.reason || null, null);
        }),
        weatherTrend: summarizeWeatherTrend(weatherCtx),
      },
      // ===== 过期食材提醒（推荐结果顶层） =====
      ...(expiredItems.length > 0 ? {
        fridgeWarning: 'hasExpired',
        expiredIngredients: expiredItems.map(i => ({
          ingredientId: i.ingredientId,
          name: i.name,
          shelfDaysLeft: i.shelfDaysLeft,
        })),
        warningTip: '冰箱里有食材已过期，建议尽快处理，不要再加工食用',
      } : {}),
    };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 获取菜谱详情
 */
async function getRecipe(event, wxContext) {
  const { recipeId } = event;
  if (!recipeId) return { success: false, errMsg: '缺少菜谱ID' };

  try {
    const { data } = await db.collection('recipes').doc(recipeId).get();
    if (!data) return { success: false, errMsg: '菜谱不存在' };

    // 权限校验：系统共享菜所有人都能看；用户自建菜仅 _openid 匹配者可看
    const openid = wxContext.OPENID;
    if (!isRecipeVisibleTo(data, openid)) {
      return { success: false, errMsg: '无权查看此菜谱' };
    }

    const { data: fridgeData } = await db.collection('user_fridge').where({ _openid: openid }).get();
    const fridgeIngredients = fridgeData[0]?.items?.map(i => i.name) || [];

    data.ingredients = data.ingredients.map(ing => ({
      ...ing,
      missing: !fridgeIngredients.some(name => name.includes(ing.name) || ing.name.includes(name)),
    }));

    return { success: true, data };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 获取转盘候选
 *
 * 与菜谱页 (getRecipes) 共用同一套筛选语义：
 * - 默认 mealType='all'（菜谱页默认全部）
 * - 支持 style 多选
 * - 不限制条数，与菜谱页"全部"页签保持完全一致
 */
async function getWheelPool(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { mealType = 'all', style = null } = event;

  try {
    // 只加载对当前用户可见的菜谱（系统共享 + 当前用户自建）
    const visible = await loadVisibleRecipes(openid);

    // 客户端筛选：mealType / style 无法直接走 db query（要分别构造两条）
    const filtered = visible.filter(r => {
      const mt = r.mealType;
      if (mealType === 'breakfast') {
        if (mt !== 'breakfast') return false;
      } else if (mealType === 'lunch') {
        if (mt !== 'lunch' && mt !== 'all') return false;
      } else if (mealType === 'dinner') {
        if (mt !== 'dinner' && mt !== 'all') return false;
      }
      if (style && Array.isArray(style) && style.length > 0) {
        if (!style.includes(r.style)) return false;
      }
      return true;
    });

    return { success: true, data: filtered };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 记录做饭
 */
async function logMeal(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { recipeId, recipeName, mealType, servings } = event;
  try {
    await db.collection('meal_logs').add({
      data: {
        _openid: openid,
        recipeId,
        recipeName,
        mealType: mealType || 'dinner',
        servings: servings || 1,
        rating: 0,
        cookedAt: new Date(),
      },
    });
    return { success: true };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 切换收藏
 */
async function toggleFavorite(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { recipeId } = event;
  try {
    const { data } = await db.collection('favorites').where({ _openid: openid, recipeId }).get();
    if (data.length > 0) {
      await db.collection('favorites').doc(data[0]._id).remove();
      return { success: true, favorited: false };
    } else {
      await db.collection('favorites').add({
        data: { _openid: openid, recipeId, addedAt: new Date() },
      });
      return { success: true, favorited: true };
    }
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 检查是否收藏
 */
async function checkFavorite(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { recipeId } = event;
  try {
    const { data } = await db.collection('favorites').where({ _openid: openid, recipeId }).get();
    return { success: true, isFavorited: data.length > 0 };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 获取收藏列表
 */
async function getFavorites(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  try {
    const { data } = await db.collection('favorites')
      .where({ _openid: openid })
      .orderBy('addedAt', 'desc')
      .get();
    return { success: true, data };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 获取当前生效的常备粮清单
 *
 * 直接读数据库获取权威值，绕过缓存；
 * 文档不存在时回退到内存默认值。
 */
async function getPantryStaples(event, wxContext) {
  try {
    const res = await db.collection('pantry_staples').doc('default').get();
    const items = res.data && Array.isArray(res.data.items) ? res.data.items : [];
    return {
      success: true,
      data: {
        items,
        updatedAt: res.data ? res.data.updatedAt : null,
        fromDb: true,
      },
    };
  } catch (e) {
    const staples = await getStaples(db);
    return {
      success: true,
      data: { items: staples, updatedAt: null, fromDb: false },
    };
  }
}

/**
 * 清除常备粮缓存（运营在控制台改完后调用）
 *
 * 下次 getStaples() 会重新从数据库加载。
 */
function clearPantryCache(event, wxContext) {
  clearCache();
  return { success: true, data: { cleared: true, at: new Date() } };
}

/**
 * 加载对当前用户可见的所有菜谱（系统共享菜 + 当前用户自建菜）。
 *
 * 设计要点：
 * - 系统共享菜：seedData 写入，携带 source='system'，所有账号可看
 * - 用户自建菜：handleCommitRecipeDraft 写入，携带 _openid=用户 + source='user_created'
 * - 不能用单条 db.query（云数据库 OR 嵌套 _openid 复杂），拆为两次查询后合并
 *
 * @param {string} openid
 * @param {Object} [moreConditions] 可选，附加到用户自建菜查询上
 * @returns {Promise<Array>}
 */
async function loadVisibleRecipes(openid, moreConditions = {}, injectedDb) {
  const _db = injectedDb || db;
  const systemRes = await _db.collection('recipes').where({ source: 'system' }).limit(200).get();
  const systemData = systemRes.data || systemRes.docs || [];

  const userWhere = Object.assign({ _openid: openid, source: 'user_created' }, moreConditions);
  const userRes = await _db.collection('recipes').where(userWhere).limit(200).get();
  const userData = userRes.data || userRes.docs || [];

  return [...systemData, ...userData];
}

/**
 * 检查单条菜谱对当前用户是否可见。
 * 系统菜所有人都可见；用户自建菜仅 _openid 匹配者可见。
 */
function isRecipeVisibleTo(recipe, openid) {
  if (!recipe) return false;
  if (recipe.source === 'system') return true;
  if (recipe.source === 'user_created' && recipe._openid === openid) return true;
  return false;
}

/**
 * 获取做饭记录
 */
async function getMealLogs(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  try {
    const { data } = await db.collection('meal_logs')
      .where({ _openid: openid })
      .orderBy('cookedAt', 'desc')
      .limit(50)
      .get();
    return { success: true, data };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

exports.main = async (event, context) => {
  switch (event.type) {
    case 'getFridge':
      return await getFridge(event, cloud.getWXContext());
    case 'addIngredient':
      return await addIngredient(event, cloud.getWXContext());
    case 'updateIngredient':
      return await updateIngredient(event, cloud.getWXContext());
    case 'deleteIngredient':
      return await deleteIngredient(event, cloud.getWXContext());
    case 'recommendMeal':
      return await recommendMeal(event, cloud.getWXContext());
    case 'getRecipe':
      return await getRecipe(event, cloud.getWXContext());
    case 'getWheelPool':
      return await getWheelPool(event, cloud.getWXContext());
    case 'logMeal':
      return await logMeal(event, cloud.getWXContext());
    case 'toggleFavorite':
      return await toggleFavorite(event, cloud.getWXContext());
    case 'checkFavorite':
      return await checkFavorite(event, cloud.getWXContext());
    case 'getFavorites':
      return await getFavorites(event, cloud.getWXContext());
    case 'getMealLogs':
      return await getMealLogs(event, cloud.getWXContext());
    case 'getPantryStaples':
      return await getPantryStaples(event, cloud.getWXContext());
    case 'getWeather':
      return await getWeather(event);
    case 'listWeatherCities':
      return listWeatherCities();
    case 'clearPantryCache':
      return await clearPantryCache(event, cloud.getWXContext());
    case 'generateRecipeDraft':
      return await handleGenerateRecipeDraft(event, cloud.getWXContext());
    case 'commitRecipeDraft':
      return await handleCommitRecipeDraft(event, cloud.getWXContext());
    default:
      return { success: false, errMsg: '未知操作' };
  }
};

// ============ 用户自建菜谱 ============
// 设计目标：用户输入食材 + 偏好 → LLM 生成草稿 → 预览 → 入库（带 _openid + source=user_created）
// 推荐池不收录自建菜（避免污染）。每用户每日限 30 条。

// 用户自建菜谱：每用户每日上限
const USER_RECIPE_DAILY_LIMIT = 30;

async function handleGenerateRecipeDraft(event, wxContext) {
  if (!wxContext.OPENID) {
    return { success: false, errMsg: '未登录' };
  }
  const {
    ingredients,
    servings,
    mealType,
    tastes,
    healthGoal,
    allergies,
    excludeNames = [],
    candidateCount = 3,
    regenerateIndex = null,
    existingCandidates = [],
  } = event || {};
  if (!Array.isArray(ingredients) || ingredients.length === 0) {
    return { success: false, errMsg: '请至少输入一种食材' };
  }
  // 单张再生场景：仅补足那一道，其余维持原候选；同时把要换的那道名字加入排除列表
  let poolExclude = Array.isArray(excludeNames) ? excludeNames.slice() : [];
  if (typeof regenerateIndex === 'number' && Array.isArray(existingCandidates)
      && regenerateIndex >= 0 && regenerateIndex < existingCandidates.length) {
    poolExclude.push(existingCandidates[regenerateIndex].name);
  }

  const draft = await generateRecipeDraft({
    ingredients,
    servings,
    mealType,
    tastes,
    healthGoal,
    allergies,
    excludeNames: poolExclude,
    candidateCount: typeof regenerateIndex === 'number' ? 1 : candidateCount,
  });
  if (!draft || !Array.isArray(draft.candidates) || draft.candidates.length === 0) {
    return { success: false, errMsg: '菜谱生成失败，请稍后再试' };
  }
  return { success: true, data: draft };
}

async function handleCommitRecipeDraft(event, wxContext, injectedDb) {
  const _db = injectedDb || db;
  if (!wxContext.OPENID) {
    return { success: false, errMsg: '未登录' };
  }
  const openid = wxContext.OPENID;
  const { recipe } = event || {};
  if (!recipe || typeof recipe !== 'object') {
    return { success: false, errMsg: '菜谱数据缺失' };
  }

  // 校验 + 补 ingredientId：把 name 直接拼成 ing_<name>，emoji 表命中即用，否则用自定义 ID
  const ingredients = (recipe.ingredients || []).map((it) => {
    const name = (it && typeof it.name === 'string') ? it.name.trim() : '';
    if (!name) return null;
    return {
      ingredientId: 'ing_' + name,
      name,
      amount: toNum(it.amount, 0),
      unit: typeof it.unit === 'string' ? it.unit.trim() : '',
      isCondiment: it.isCondiment === true,
    };
  }).filter(Boolean);

  const steps = (recipe.steps || []).map((s, i) => ({
    order: i + 1,
    text: typeof s?.text === 'string' ? s.text.trim().slice(0, 200) : '',
  })).filter(s => s.text);

  if (ingredients.length === 0) return { success: false, errMsg: '至少需要一种食材' };
  if (steps.length === 0) return { success: false, errMsg: '至少需要一个步骤' };

  // 限速：每用户每日 USER_RECIPE_DAILY_LIMIT 条
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  try {
    const countRes = await _db.collection('recipes').where({
      _openid: openid,
      source: 'user_created',
      createdAt: _db.command.gte(todayStart),
    }).count();
    if (countRes && typeof countRes.total === 'number' && countRes.total >= USER_RECIPE_DAILY_LIMIT) {
      return { success: false, errMsg: '今日自建菜谱已达上限（' + USER_RECIPE_DAILY_LIMIT + ' 道），明天再来' };
    }
  } catch (e) {
    console.warn('[commitRecipeDraft] rate-limit check failed:', e.message);
    // 限速检查失败不阻塞主流程（数据库索引可能未建）
  }

  const doc = {
    _openid: openid,
    name: (recipe.name || '我的新菜').toString().slice(0, 14),
    servings: clampNum(recipe.servings, 1, 1, 8),
    mealType: ['breakfast', 'lunch', 'dinner', 'all'].includes(recipe.mealType) ? recipe.mealType : 'dinner',
    style: ['homeStyle', 'light', 'rich', 'spicy', 'sweet', 'fresh'].includes(recipe.style) ? recipe.style : 'homeStyle',
    ingredients,
    steps,
    prepMinutes: clampNum(recipe.prepMinutes, 5, 1, 60),
    cookMinutes: clampNum(recipe.cookMinutes, 10, 1, 180),
    tools: Array.isArray(recipe.tools) ? recipe.tools.filter(t => typeof t === 'string') : [],
    washCost: ['low', 'medium', 'high'].includes(recipe.washCost) ? recipe.washCost : 'low',
    healthTags: Array.isArray(recipe.healthTags) ? recipe.healthTags.filter(t => typeof t === 'string') : [],
    calorieLevel: ['light', 'medium', 'high'].includes(recipe.calorieLevel) ? recipe.calorieLevel : 'medium',
    difficulty: clampNum(recipe.difficulty, 1, 1, 3),
    tip: typeof recipe.tip === 'string' ? recipe.tip.slice(0, 120) : '',
    source: 'user_created',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  try {
    const addRes = await _db.collection('recipes').add({ data: doc });
    return { success: true, data: { recipeId: addRes._id } };
  } catch (e) {
    console.warn('[commitRecipeDraft] add failed:', e.message);
    return { success: false, errMsg: '保存失败：' + (e.message || '数据库异常') };
  }
}

function toNum(v, fallback) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

function clampNum(v, fallback, min, max) {
  const n = toNum(v, fallback);
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function hashName(name) {
  // 简单稳定 hash（FNV-1a 32-bit），转 36 进制大写
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h.toString(36).toUpperCase().slice(0, 8);
}

// ============ 测试导出 ============
// 必须放在所有 const / function 定义之后（避免 TDZ）
// 仅供 tests/ 下的单测使用；部署到云端时这些字段会被忽略（云函数只看 exports.main）
Object.defineProperty(exports, '__test__', {
  value: {
    handleGenerateRecipeDraft,
    handleCommitRecipeDraft,
    toNum,
    clampNum,
    hashName,
    USER_RECIPE_DAILY_LIMIT,
    loadVisibleRecipes,
    isRecipeVisibleTo,
  },
  enumerable: false,
  writable: false,
  configurable: false,
});
