// 农历工具（2026 精简版）
// 数据来源：nongli.info / chajiri.com.cn 2026 农历表
// 仅支持 2026 年全年，超出范围 fallback 返回公历

// 每月农历信息：[月名, 公历月初一(YYYY-MM-DD), 月天数]
const LUNAR_MONTHS_2026 = [
  ['腊月',  '2026-01-19', 30],  // 腊月（2025年最后一个月）
  ['正月',  '2026-02-17', 29],
  ['二月',  '2026-03-19', 30],
  ['三月',  '2026-04-17', 29],
  ['四月',  '2026-05-16', 30],
  ['五月',  '2026-06-15', 29],
  ['六月',  '2026-07-14', 30],
  ['七月',  '2026-08-12', 30],
  ['八月',  '2026-09-11', 29],
  ['九月',  '2026-10-10', 30],
  ['十月',  '2026-11-09', 29],
  ['冬月',  '2026-12-08', 30],
];

// 中文日名：1~30
const DAY_NAMES = [
  '', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];

// 主要节日（公历 → 中文名）
const SOLAR_FESTIVALS = {
  '01-01': '元旦',
  '04-05': '清明节',
  '05-01': '劳动节',
  '10-01': '国庆节',
  '12-24': '平安夜',
  '12-25': '圣诞节',
};

// 主要节日（农历 → 中文名）
const LUNAR_FESTIVALS = {
  '腊月初八': '腊八节',
  '腊月三十': '除夕',
  '正月初一': '春节',
  '正月十五': '元宵节',
  '二月初二': '龙抬头',
  '五月初五': '端午节',
  '七月初七': '七夕',
  '八月十五': '中秋节',
  '九月初九': '重阳节',
};

const WEEKDAY_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

function pad2(n) { return n < 10 ? '0' + n : '' + n; }

function daysBetween(laterDate, earlierDate) {
  const a = new Date(laterDate.getFullYear(), laterDate.getMonth(), laterDate.getDate()).getTime();
  const b = new Date(earlierDate.getFullYear(), earlierDate.getMonth(), earlierDate.getDate()).getTime();
  return Math.round((a - b) / 86400000);
}

/**
 * 获取指定日期的农历信息
 * @param {Date} date
 * @returns {{ monthName: string, dayName: string, fullName: string, festival?: string }}
 */
function getLunar(date) {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();

  // 找对应月份
  let hit = null;
  for (let i = 0; i < LUNAR_MONTHS_2026.length; i++) {
    const [monthName, firstSolar, days] = LUNAR_MONTHS_2026[i];
    const [fy, fm, fd] = firstSolar.split('-').map(Number);
    const firstDate = new Date(fy, fm - 1, fd);
    const lastDate = new Date(fy, fm - 1, fd + days - 1);
    const today = new Date(y, m - 1, d);
    if (today >= firstDate && today <= lastDate) {
      const dayNum = daysBetween(today, firstDate) + 1;
      hit = { monthName, dayNum, dayName: DAY_NAMES[dayNum], monthIndex: i };
      break;
    }
  }

  if (!hit) {
    return { monthName: '', dayName: '', fullName: '', festival: '' };
  }

  const fullName = `${hit.monthName}${hit.dayName}`;
  let festival = '';
  // 农历节日
  const lunarFest = LUNAR_FESTIVALS[fullName];
  if (lunarFest) festival = lunarFest;
  // 公历节日（覆盖时取公历优先，因日期用户更直接感知）
  const solarFest = SOLAR_FESTIVALS[`${pad2(m)}-${pad2(d)}`];
  if (solarFest) festival = solarFest;

  return {
    monthName: hit.monthName,
    dayName: hit.dayName,
    fullName,
    festival,
  };
}

function getWeekday(date) {
  return WEEKDAY_NAMES[date.getDay()];
}

// 中文大写月份（壹/贰/叁/.../拾/拾壹/拾贰）
const CN_NUM = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
function cnNum(n) {
  if (n === 10) return '拾';
  if (n < 10) return CN_NUM[n];
  if (n === 11) return '拾壹';
  if (n === 12) return '拾贰';
  return CN_NUM[n];
}
// 中文大写日（初一 ~ 三十）—— 复用 DAY_NAMES
function cnDay(d) {
  return DAY_NAMES[d] || '';
}

/**
 * 农历年干支（仅 2026 = 丙午马年）
 * 入参是公历年；超出表返回空串
 */
const GANZHI_BY_YEAR = {
  2026: '丙午',
  2025: '乙巳',
  2027: '丁未',
};
const SHENGXIAO_BY_GANZHI = {
  丙午: '马',
  乙巳: '蛇',
  丁未: '羊',
};
function getGanZhi(date) {
  const y = date.getFullYear();
  const gz = GANZHI_BY_YEAR[y];
  if (!gz) return '';
  const sx = SHENGXIAO_BY_GANZHI[gz] || '';
  return sx ? `${gz}年 · ${sx}` : `${gz}年`;
}

/**
 * 生成「六月廿八」形式的中文日期
 */
function chineseDate(m, d, date) {
  return `${cnNum(m)}月${cnDay(d)}`;
}

module.exports = { getLunar, getWeekday, WEEKDAY_NAMES, getGanZhi, chineseDate };