/**
 * 天气查询封装：基于大模型（OpenAI 兼容协议）返回结构化天气 + 饮食建议。
 *
 * 设计目标：
 *  - 一次问出"当前天气 + 3 日预报 + 饮食建议"，避免拼接多个第三方源
 *  - 强制 JSON 输出，schema 校验
 *  - 失败/超时/未配 Key 时返回 null，调用方降级到 wttr.in
 *
 * 环境变量（云函数控制台配置）：
 *  - LLM_API_KEY  必填
 *  - LLM_BASE_URL 默认 https://api.deepseek.com/v1
 *  - LLM_MODEL    默认 deepseek-chat
 */

const https = require('https');
const { URL } = require('url');

const TIMEOUT_MS = 12000;

/**
 * 调大模型获取天气。返回 null 表示失败，调用方需走兜底。
 *
 * @param {Object} args
 * @param {number} [args.lat]
 * @param {number} [args.lon]
 * @param {string} [args.city]     中文城市名（如「武威」）
 * @param {string} [args.province] 中文省份（如「甘肃」）
 * @returns {Promise<null | Object>}
 */
async function fetchWeatherByLLM({ lat, lon, city, province } = {}) {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return null;

  const baseUrl = process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
  const model = process.env.LLM_MODEL || 'deepseek-chat';

  // 用户当前位置的简要描述，作为 prompt 上下文
  const locationDesc = (typeof lat === 'number' && typeof lon === 'number')
    ? `用户当前 GPS 坐标：纬度 ${lat.toFixed(4)}, 经度 ${lon.toFixed(4)}（请据此推断最近/所在城市）`
    : `用户选择的城市：${city || '未知'}${province ? '（' + province + '）' : ''}`;

  const now = new Date();
  // ISO 形如 2026-07-04T15:21+08:00，避免大模型直接拼字面量
  const nowISO = now.toISOString();
  const nowLocal = formatLocal(now);

  const prompt = buildPrompt({ locationDesc, nowISO, nowLocal });

  try {
    const raw = await httpsPost(
      `${baseUrl}/chat/completions`,
      { Authorization: `Bearer ${apiKey}` },
      {
        model,
        messages: [
          { role: 'system', content: '你是严格遵守指令输出 JSON 的助手，不要输出任何额外文字、Markdown 或解释。' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' },
      },
      TIMEOUT_MS
    );

    const body = JSON.parse(raw);
    const content = body?.choices?.[0]?.message?.content;
    if (!content) return null;

    return parseAndValidate(content, { lat, lon, city, province });
  } catch (e) {
    console.warn('[weatherLLM] failed:', e.message);
    return null;
  }
}

function buildPrompt({ locationDesc, nowISO, nowLocal }) {
  return `请根据 ${locationDesc}，查询该地当前的实时天气与接下来 3 天的天气预报，并给出针对「今晚在家做饭」的饮食建议。

【时间】
- 当前 UTC 时间：${nowISO}
- 当前北京时间（仅供参考）：${nowLocal}

【输出要求（严格 JSON，无任何额外文字）】
{
  "city": "城市中文名（GPS 推断时给出最可能的城市；用户传城市时回填并修正）",
  "province": "省级中文名（如 '甘肃'，直辖市给 '北京'/'上海'/'天津'/'重庆'）",
  "desc": "天气中文短词（晴/多云/阴/小雨/中雨/大雨/雷阵雨/小雪/中雪/大雪/雾/霾 等）",
  "emoji": "与天气对应的单个 emoji（☀️/⛅/☁️/🌧️/⛈️/🌫️/❄️/🌤️ 任选其一）",
  "tempC": 当前温度数字（摄氏度，整数或 1 位小数）,
  "feelsLikeC": 体感温度数字（摄氏度）,
  "humidity": 相对湿度数字（0-100 整数）,
  "windDesc": "风力风向简述，如 '微风'/'北风 3 级'（中文短词）",
  "forecast": [
    { "date": "YYYY-MM-DD", "emoji": "...", "desc": "中文短词", "descKey": "clear/cloudy/overcast/rain/snow/thunder/fog 之一", "minC": 数字, "maxC": 数字 },
    { "date": "YYYY-MM-DD", "emoji": "...", "desc": "中文短词", "descKey": "...", "minC": 数字, "maxC": 数字 },
    { "date": "YYYY-MM-DD", "emoji": "...", "desc": "中文短词", "descKey": "...", "minC": 数字, "maxC": 数字 }
  ],
  "dietTips": [
    "针对当前天气的饮食建议（30 字以内，给今晚做饭做参考，如'天气闷热偏湿，建议清淡少油，来份凉拌或冬瓜汤'）",
    "可补充一条备选建议（30 字以内）"
  ],
  "trafficTip": "出行/天气提醒（25 字以内；适合时给雨雪大风预警；不必要可写'无明显异常'）"
}`;
}

function parseAndValidate(raw, ctx) {
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    console.warn('[weatherLLM] json parse fail:', e.message);
    return null;
  }
  if (!obj || typeof obj !== 'object') return null;

  const city = (typeof obj.city === 'string' && obj.city.trim()) || (ctx.city || '');
  if (!city) return null;

  const province = (typeof obj.province === 'string' && obj.province.trim()) || (ctx.province || '');

  const tempC = toNumber(obj.tempC);
  if (tempC == null) return null;
  const feelsLikeC = toNumber(obj.feelsLikeC);
  const humidity = toNumber(obj.humidity);

  const desc = (typeof obj.desc === 'string' && obj.desc.trim()) || '';
  const emoji = (typeof obj.emoji === 'string' && obj.emoji.trim()) || pickEmojiByDesc(desc);
  const windDesc = (typeof obj.windDesc === 'string' && obj.windDesc.trim()) || '';

  const forecast = Array.isArray(obj.forecast) ? obj.forecast.slice(0, 3).map((f, idx) => {
    const date = (f && typeof f.date === 'string') ? f.date : '';
    const fDesc = (f && typeof f.desc === 'string') ? f.desc : desc;
    const fEmoji = (f && typeof f.emoji === 'string' && f.emoji.trim()) || pickEmojiByDesc(fDesc);
    const minC = toNumber(f && f.minC);
    const maxC = toNumber(f && f.maxC);
    // 让规则评分仍能识别雨/雪/晴：用 descKey 作为 descEn 的轻量替代
    const descKey = (f && typeof f.descKey === 'string' && f.descKey.trim())
      ? f.descKey.trim().toLowerCase()
      : descToKey(fDesc);
    return {
      date,
      minC: minC != null ? Math.round(minC) : '',
      maxC: maxC != null ? Math.round(maxC) : '',
      emoji: fEmoji,
      descZh: fDesc,
      descEn: descKey,
    };
  }).filter(f => f.date) : [];

  const dietTips = Array.isArray(obj.dietTips)
    ? obj.dietTips.filter(t => typeof t === 'string' && t.trim()).slice(0, 2).map(t => t.trim())
    : [];
  const trafficTip = (typeof obj.trafficTip === 'string' && obj.trafficTip.trim()) || '';

  return {
    city,
    province,
    desc,
    emoji,
    tempC: Math.round(tempC),
    feelsLikeC: feelsLikeC != null ? Math.round(feelsLikeC) : null,
    humidity: humidity != null ? Math.round(humidity) : null,
    windDesc,
    forecast,
    dietTips,
    trafficTip,
    source: 'llm',
  };
}

function toNumber(v) {
  if (typeof v === 'number' && !Number.isNaN(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

function pickEmojiByDesc(desc) {
  const d = (desc || '').toLowerCase();
  if (d.includes('雷')) return '⛈️';
  if (d.includes('雪')) return '❄️';
  if (d.includes('雨')) return '🌧️';
  if (d.includes('雾') || d.includes('霾')) return '🌫️';
  if (d.includes('阴')) return '☁️';
  if (d.includes('多云')) return '⛅';
  if (d.includes('晴')) return '☀️';
  return '🌤️';
}

// 中文天气 → wttr.in 风格的英文 key，供规则评分使用（rain/snow/clear/cloudy/fog）
function descToKey(desc) {
  const d = desc || '';
  if (d.includes('雷')) return 'thunder';
  if (d.includes('雪')) return 'snow';
  if (d.includes('雨')) return 'rain';
  if (d.includes('雾') || d.includes('霾')) return 'fog';
  if (d.includes('阴')) return 'overcast';
  if (d.includes('多云')) return 'cloudy';
  if (d.includes('晴')) return 'clear';
  return 'cloudy';
}

function formatLocal(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function httpsPost(urlString, headers, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const payload = JSON.stringify(body);

    const req = https.request(
      {
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...headers,
        },
        timeout: timeoutMs,
      },
      (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(data);
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${data.slice(0, 200)}`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Request timeout'));
    });
    req.on('error', reject);
  });
}

module.exports = { fetchWeatherByLLM };