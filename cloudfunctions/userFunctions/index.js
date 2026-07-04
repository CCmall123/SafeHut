const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 校验头像 URL 是否可信：只接受微信 HTTPS 头像链接和 cloud:// 协议
 * 拒绝：本地临时路径、wxfile://、tcb.qcloud.la 临时 URL（会过期）
 *
 * 历史背景：早期版本错误地把 getTempFileURL() 的临时 HTTPS 结果存进了数据库，
 * 这种 URL 带 ?sign=...&t=... 签名，5~30 天后过期导致前端 403。
 * 现在统一拒绝临时 URL 形式，触发清理逻辑让用户重选。
 */
function sanitizeAvatarUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('cloud://')) return trimmed; // 永久协议 URL，最佳
  const validWxHosts = ['thirdwx.qlogo.cn', 'mmbiz.qpic.cn', 'wx.qlogo.cn'];
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return '';
    if (validWxHosts.includes(u.host)) return trimmed;
    // 临时 tcb.qcloud.la URL 一律视为不可信（会过期）
    return '';
  } catch {
    return '';
  }
}

/**
 * 云存储 cloud:// URL 转 HTTPS 临时链接
 */
async function resolveCloudUrl(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('cloud://')) return null;
  try {
    console.log('[resolveCloudUrl] 正在解析:', url);
    const res = await cloud.getTempFileURL({ fileList: [url] });
    console.log('[resolveCloudUrl] getTempFileURL 原始返回:', JSON.stringify(res));
    const file = res.fileList && res.fileList[0];
    if (file && file.tempFileURL && file.tempFileURL.startsWith('https://')) {
      console.log('[resolveCloudUrl] 成功:', file.tempFileURL);
      return file.tempFileURL;
    }
    console.log('[resolveCloudUrl] 失败，tempFileURL:', file && file.tempFileURL);
    return null;
  } catch (e) {
    console.error('[resolveCloudUrl] 异常:', e.message || e);
    return null;
  }
}

/**
 * 把任何「可渲染的头像 URL」规范化为「永久 cloud://」格式入库。
 * 输入可能是：
 *   - cloud://xxxx（直接返回）
 *   - https://...tcb.qcloud.la/...（临时 URL，反查 fileID）
 *   - https://thirdwx.qlogo.cn/... 或 https://mmbiz.qpic.cn/...（微信官方头像，原样保留）
 *   - 其他无效值 → ''
 * 数据库必须存 cloud:// 或微信官方域，临时 HTTPS 链接会过期失效。
 */
/**
 * 规范化头像 URL 用于存储到数据库。
 *
 * 接受的格式（按优先级）：
 * 1. cloud:// 协议 URL（最理想，永久）— 直接保留
 * 2. 微信官方域名的 HTTPS URL（thirdwx.qlogo.cn / mmbiz.qpic.cn / wx.qlogo.cn）— 保留
 *
 * 拒绝写入：
 * - 本地临时路径（http://tmp/、wxfile://）
 * - 临时 tcb.qcloud.la URL（会过期，必须反查为 cloud://，但 SDK 不支持此反查）
 * - 其他非白名单
 *
 * 返回 '' 表示「不入库」，调用方应保留原值或抛错。
 */
async function normalizeAvatarForStore(url) {
  if (typeof url !== 'string' || !url.trim()) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('cloud://')) return trimmed;
  const validWxHosts = ['thirdwx.qlogo.cn', 'mmbiz.qpic.cn', 'wx.qlogo.cn'];
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return '';
    if (validWxHosts.includes(u.host)) return trimmed;
    return '';
  } catch {
    return '';
  }
}

/**
 * 获取或创建用户
 */
async function getOrCreateUser(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) {
    return { success: false, errMsg: '无法获取用户身份' };
  }

  try {
    const { data } = await db.collection('user_profiles').where({ _openid: openid }).get();
    if (data && data.length > 0) {
      const user = data[0];
      // 清理数据库中已污染的头像 URL
      if (user.avatarUrl && !sanitizeAvatarUrl(user.avatarUrl)) {
        let resolvedUrl = null;
        if (user.avatarUrl.startsWith('cloud://')) {
          resolvedUrl = await resolveCloudUrl(user.avatarUrl);
        }
        const finalUrl = resolvedUrl || '';
        if (finalUrl !== user.avatarUrl) {
          await db.collection('user_profiles').where({ _openid: openid }).update({
            data: { avatarUrl: finalUrl },
          });
          user.avatarUrl = finalUrl;
        }
      }
      return { success: true, data: user };
    }

    await db.collection('user_profiles').add({
      data: {
        _openid: openid,
        isActivated: false,
        healthGoal: 'balance',
        allergies: [],
        dislikes: [],
        taste: { spicy: 2 },
        tools: ['wok'],
        maxCookMinutes: 30,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    const { data: newUser } = await db.collection('user_profiles').where({ _openid: openid }).get();
    return { success: true, data: newUser[0] };
  } catch (e) {
    return { success: false, errMsg: e.message || '获取用户失败' };
  }
}

/**
 * 更新用户档案
 */
async function updateProfile(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) {
    return { success: false, errMsg: '无法获取用户身份' };
  }

  const { profile } = event;
  if (!profile) {
    return { success: false, errMsg: '缺少档案数据' };
  }

  try {
    await db.collection('user_profiles').where({ _openid: openid }).update({
      data: {
        healthGoal: profile.healthGoal || 'balance',
        allergies: profile.allergies || [],
        dislikes: profile.dislikes || [],
        taste: profile.taste || { spicy: 2 },
        tools: profile.tools || ['wok'],
        maxCookMinutes: profile.maxCookMinutes || 30,
        isActivated: true,
        updatedAt: new Date(),
      },
    });

    // 如果有传入头像/昵称，一并更新
    if (profile.nickname || profile.avatarUrl) {
      const userUpdate = { updatedAt: new Date() };
      if (profile.nickname) userUpdate.nickname = profile.nickname;
      if (profile.avatarUrl) {
        const finalUrl = await normalizeAvatarForStore(profile.avatarUrl);
        if (finalUrl) userUpdate.avatarUrl = finalUrl;
      }
      await db.collection('user_profiles').where({ _openid: openid }).update({
        data: userUpdate,
      });
    }

    const { data } = await db.collection('user_profiles').where({ _openid: openid }).get();
    return { success: true, data: data[0] };
  } catch (e) {
    return { success: false, errMsg: e.message || '更新失败' };
  }
}

/**
 * 获取用户统计
 */
async function getStats(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) {
    return { success: false, errMsg: '无法获取用户身份' };
  }

  try {
    const [favoritesRes, logsRes] = await Promise.all([
      db.collection('favorites').where({ _openid: openid }).count(),
      db.collection('meal_logs').where({ _openid: openid }).count(),
    ]);

    let streak = 0;
    const { data: logs } = await db.collection('meal_logs')
      .where({ _openid: openid })
      .orderBy('cookedAt', 'desc')
      .limit(30)
      .get();

    if (logs.length > 0) {
      const today = new Date().toDateString();
      let lastDate = null;
      for (const log of logs) {
        const logDate = new Date(log.cookedAt).toDateString();
        if (!lastDate) {
          if (logDate === today) streak = 1;
          else {
            const yesterday = new Date(Date.now() - 86400000).toDateString();
            if (logDate === yesterday) streak = 1;
          }
          lastDate = logDate;
        } else {
          const diff = (new Date(lastDate) - new Date(logDate)) / 86400000;
          if (diff === 1) {
            streak++;
            lastDate = logDate;
          } else break;
        }
      }
    }

    return {
      success: true,
      data: {
        favorites: favoritesRes.total,
        cooked: logsRes.total,
        streak,
      },
    };
  } catch (e) {
    return { success: false, errMsg: e.message || '获取统计失败' };
  }
}

/**
 * 获取忌口列表
 */
async function getAllergies(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  try {
    const { data } = await db.collection('user_profiles').where({ _openid: openid }).get();
    if (data.length === 0) return { success: true, data: [] };
    return { success: true, data: data[0].allergies || [] };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 添加/移除单个忌口
 */
async function setAllergy(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { action, value } = event;
  if (!value) return { success: false, errMsg: '缺少忌口值' };

  try {
    const { data } = await db.collection('user_profiles').where({ _openid: openid }).get();
    if (data.length === 0) return { success: false, errMsg: '用户档案不存在' };

    const allergies = data[0].allergies || [];
    let updated;
    if (action === 'add') {
      if (allergies.includes(value)) return { success: true };
      updated = [...allergies, value];
    } else if (action === 'remove') {
      updated = allergies.filter(a => a !== value);
    } else {
      return { success: false, errMsg: '无效操作' };
    }

    await db.collection('user_profiles').where({ _openid: openid }).update({
      data: { allergies: updated, updatedAt: new Date() },
    });
    return { success: true };
  } catch (e) {
    return { success: false, errMsg: e.message };
  }
}

/**
 * 一键激活账户（游客/老用户从 profile 点登录）
 * 仅标记 isActivated=true，不写昵称头像
 */
async function activateAccount(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };
  try {
    await db.collection('user_profiles').where({ _openid: openid }).update({
      data: {
        isActivated: true,
        updatedAt: new Date(),
      },
    });
    const { data } = await db.collection('user_profiles').where({ _openid: openid }).get();
    return { success: true, data: data[0] };
  } catch (e) {
    return { success: false, errMsg: e.message || '激活失败' };
  }
}

/**
 * 更新用户头像昵称
 */
async function updateUserInfo(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };

  const { nickname, avatarUrl } = event;
  console.log('[updateUserInfo] 收到 nickname:', nickname, 'avatarUrl:', avatarUrl);

  try {
    const updateData = {
      isActivated: true,
      updatedAt: new Date(),
    };
    if (typeof nickname === 'string' && nickname.trim()) {
      updateData.nickname = nickname.trim().slice(0, 20);
    }
    if (typeof avatarUrl === 'string' && avatarUrl.trim()) {
      const finalUrl = await normalizeAvatarForStore(avatarUrl.trim());
      console.log('[updateUserInfo] normalizeAvatarForStore 结果:', finalUrl, '原始:', avatarUrl.trim());
      if (finalUrl) updateData.avatarUrl = finalUrl;
    }

    await db.collection('user_profiles').where({ _openid: openid }).update({
      data: updateData,
    });

    const { data } = await db.collection('user_profiles').where({ _openid: openid }).get();
    return { success: true, data: data[0] };
  } catch (e) {
    return { success: false, errMsg: e.message || '更新失败' };
  }
}

/**
 * 切换账号（仅清除本地状态，不删除云端数据）
 * 冰箱食材、做饭记录、收藏均保留，可随时切回
 */
async function clearUserData(event, wxContext) {
  return { success: true };
}

/**
 * 清除无效头像（本地临时路径）
 */
async function clearInvalidAvatar(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };
  try {
    await db.collection('user_profiles').where({ _openid: openid }).update({
      data: { avatarUrl: '', updatedAt: new Date() },
    });
    return { success: true };
  } catch (e) {
    return { success: false, errMsg: e.message || '清除失败' };
  }
}

/**
 * 清除游客遗留数据（昵称/头像），用于「先看看再说」跳过时
 */
async function clearGuestData(event, wxContext) {
  const openid = wxContext.OPENID;
  if (!openid) return { success: false, errMsg: '无法获取用户身份' };
  try {
    await db.collection('user_profiles').where({ _openid: openid }).update({
      data: {
        nickname: '',
        avatarUrl: '',
        updatedAt: new Date(),
      },
    });
    return { success: true };
  } catch (e) {
    return { success: false, errMsg: e.message || '清除失败' };
  }
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();

  switch (event.type) {
    case 'getOrCreateUser':
      return await getOrCreateUser(event, wxContext);
    case 'updateProfile':
      return await updateProfile(event, wxContext);
    case 'getStats':
      return await getStats(event, wxContext);
    case 'clearUserData':
      return await clearUserData(event, wxContext);
    case 'getAllergies':
      return await getAllergies(event, wxContext);
    case 'setAllergy':
      return await setAllergy(event, wxContext);
    case 'updateUserInfo':
      return await updateUserInfo(event, wxContext);
    case 'activateAccount':
      return await activateAccount(event, wxContext);
    case 'clearGuestData':
      return await clearGuestData(event, wxContext);
    case 'clearInvalidAvatar':
      return await clearInvalidAvatar(event, wxContext);
    default:
      return { success: false, errMsg: '未知操作' };
  }
};

Object.defineProperty(exports, '__test__', {
  value: { sanitizeAvatarUrl, normalizeAvatarForStore },
  enumerable: false,
  writable: false,
  configurable: false,
});
