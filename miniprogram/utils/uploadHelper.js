'use strict';

/**
 * 头像上传工具
 *
 * 这是头像上传的唯一入口。所有页面上传头像都必须走这里，保证入库的永远是
 * 云存储的永久 cloud:// URL，避免历史 bug（保存过期临时 URL 入库）。
 *
 * 用法：
 *   const { uploadFile, uploadAvatarOrThrow } = require('./uploadHelper');
 *   const url = await uploadFile({ url: tempPath, userId: openid });
 *   // 或强制版（任何不支持的输入都抛错，绝不入库脏数据）
 *   const url = await uploadAvatarOrThrow({ url: wxChooseAvatarUrl, userId: openid });
 *
 * 返回值约定：
 *   - 已上传的 cloud:// URL（永久）
 *   - 空字符串 ''（仅 uploadFile；表示输入无效或失败，调用方可降级处理）
 *   - 抛错（uploadAvatarOrThrow；调用方必须处理）
 *
 * 设计要点：
 *   - 只接受 cloud:// / 本地临时路径 / 微信官方域头像
 *   - 拒绝 http://tmp/ 走一遍 fs 转写（兼容 wxfile://）
 *   - cloudPath 用 userId 保证同一账号稳定路径（多次选头像覆盖同一文件，避免孤儿）
 *   - 所有失败在 uploadFile 返回 ''（不抛错，让上层统一容错）
 *   - 明确不支持的输入（非字符串、未支持的协议）也返回 ''
 */

const WX_AVATAR_HOSTS = ['thirdwx.qlogo.cn', 'mmbiz.qpic.cn', 'wx.qlogo.cn'];

/**
 * 上传头像，返回永久 cloud:// URL。失败/无效输入返回空字符串。
 * @param {{url: string, userId?: string}} opts
 * @returns {Promise<string>}
 */
async function uploadFile(opts) {
  if (!opts || typeof opts.url !== 'string') return '';
  const raw = opts.url.trim();
  if (!raw) return '';

  // 已经是 cloud://，无需再传
  if (raw.startsWith('cloud://')) return raw;

  // 微信官方头像域、其他合法域 → 上传到云存储
  if (!canBeUploaded(raw)) return '';

  return await doUpload(raw, opts.userId);
}

/**
 * 强制版：头像入库前必须拿到永久 URL。任何失败/无效输入都抛错，调用方必须处理。
 * 适用场景：编辑头像的「保存」按钮，在入库前保证 URL 是 cloud://。
 */
async function uploadAvatarOrThrow(opts) {
  if (!opts || typeof opts.url !== 'string') {
    throw new Error('avatar url 必须是字符串');
  }
  const raw = opts.url.trim();
  if (!raw) throw new Error('avatar url 不能为空');
  if (raw.startsWith('cloud://')) return raw;
  if (!canBeUploaded(raw)) throw new Error(`avatar url 不支持: ${raw.slice(0, 60)}`);
  const out = await doUpload(raw, opts.userId);
  if (!out) throw new Error('avatar 上传失败');
  return out;
}

function canBeUploaded(raw) {
  // 本地微信临时文件
  if (raw.startsWith('http://tmp/')) return true;
  if (raw.startsWith('wxfile://')) return true;
  // 本地路径（开发者工具兼容）
  if (raw.startsWith('/') && !raw.startsWith('//')) return true;
  // 仅接受 HTTPS 协议的微信官方域头像
  if (!/^https:\/\//.test(raw)) return false;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' && WX_AVATAR_HOSTS.includes(u.host)) return true;
  } catch (_) { /* ignore */ }
  return false;
}

async function doUpload(raw, userId) {
  try {
    const path = await resolveUploadPath(raw);
    const cloudPath = `avatars/${userId || 'anon'}.jpg`;
    // 调试钩子：测试代码通过 globalThis.__safeUploadSpy 注入；默认走真实 API
    if (typeof globalThis !== 'undefined' && typeof globalThis.__safeUploadSpy === 'function') {
      return await globalThis.__safeUploadSpy({ cloudPath, filePath: path });
    }
    const res = await wx.cloud.uploadFile({ cloudPath, filePath: path });
    if (res && res.fileID && res.fileID.startsWith('cloud://')) {
      return res.fileID;
    }
    return '';
  } catch (e) {
    console.error('[uploadHelper] 上传失败:', e);
    return '';
  }
}

async function resolveUploadPath(raw) {
  if (typeof wx === 'undefined') return raw;

  if (raw.startsWith('http://tmp/')) {
    try {
      const fs = wx.getFileSystemManager();
      const tmpPath = `${wx.env.USER_DATA_PATH}/avatar_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const content = fs.readFileSync(raw, 'base64');
      fs.writeFileSync(tmpPath, content, 'base64');
      return tmpPath;
    } catch (e) {
      console.warn('[uploadHelper] http://tmp/ 转写失败，尝试原路径上传:', e);
      return raw;
    }
  }
  return raw;
}

module.exports = {
  uploadFile,
  uploadAvatarOrThrow,
  WX_AVATAR_HOSTS,
  // 暴露给测试用
  _test: { canBeUploaded },
};