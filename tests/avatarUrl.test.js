'use strict';

require('./_setup');

const { describe, it, expect } = require('./run');
const path = require('path');

const indexPath = path.resolve(__dirname, '..', 'cloudfunctions', 'userFunctions', 'index.js');
const { __test__: T } = require(indexPath);

describe('sanitizeAvatarUrl (拒绝临时 URL)', () => {
  it('空字符串 → 空', () => {
    expect(T.sanitizeAvatarUrl('')).toBe('');
    expect(T.sanitizeAvatarUrl('   ')).toBe('');
  });

  it('非字符串 → 空', () => {
    expect(T.sanitizeAvatarUrl(null)).toBe('');
    expect(T.sanitizeAvatarUrl(undefined)).toBe('');
    expect(T.sanitizeAvatarUrl(123)).toBe('');
  });

  it('cloud:// 协议 → 原样保留（永久 URL）', () => {
    expect(T.sanitizeAvatarUrl('cloud://cloud1-xxx/avatars/abc.jpg'))
      .toBe('cloud://cloud1-xxx/avatars/abc.jpg');
  });

  it('微信官方域名 thirdwx.qlogo.cn → 保留', () => {
    expect(T.sanitizeAvatarUrl('https://thirdwx.qlogo.cn/mmopen/abc/132'))
      .toBe('https://thirdwx.qlogo.cn/mmopen/abc/132');
  });

  it('微信官方域名 mmbiz.qpic.cn → 保留', () => {
    expect(T.sanitizeAvatarUrl('https://mmbiz.qpic.cn/some/path'))
      .toBe('https://mmbiz.qpic.cn/some/path');
  });

  it('微信官方域名 wx.qlogo.cn → 保留', () => {
    expect(T.sanitizeAvatarUrl('https://wx.qlogo.cn/some/path'))
      .toBe('https://wx.qlogo.cn/some/path');
  });

  // === 关键场景：临时 URL 应被拒绝 ===
  it('临时 tcb.qcloud.la URL（带 sign） → 空（过期风险）', () => {
    const expiredUrl = 'https://636c-cloud1-xxx-1445999575.tcb.qcloud.la/avatars/abc.jpg?sign=3b5b18655285f5fe67de8317a1991ee9&t=1783155443';
    expect(T.sanitizeAvatarUrl(expiredUrl)).toBe('');
  });

  it('临时 tcb.qcloud.la URL（无 sign，纯 URL） → 空', () => {
    expect(T.sanitizeAvatarUrl('https://636c-cloud1-xxx-1445999575.tcb.qcloud.la/avatars/abc.jpg'))
      .toBe('');
  });

  it('本地临时路径 http://tmp/ → 空', () => {
    expect(T.sanitizeAvatarUrl('http://tmp/wxfile/abc.jpg')).toBe('');
  });

  it('本地临时路径 wxfile:// → 空', () => {
    expect(T.sanitizeAvatarUrl('wxfile://tmp_abc.jpg')).toBe('');
  });

  it('非白名单 HTTPS → 空', () => {
    expect(T.sanitizeAvatarUrl('https://example.com/avatar.jpg')).toBe('');
    expect(T.sanitizeAvatarUrl('https://attacker.com/avatar.jpg')).toBe('');
  });

  it('http://（非 HTTPS） → 空', () => {
    expect(T.sanitizeAvatarUrl('http://thirdwx.qlogo.cn/abc')).toBe('');
  });

  it('非法 URL 字符串 → 空', () => {
    expect(T.sanitizeAvatarUrl('not-a-url')).toBe('');
    expect(T.sanitizeAvatarUrl('://broken')).toBe('');
  });
});

describe('normalizeAvatarForStore (写入库前规范化)', () => {
  it('cloud:// → 原样', async () => {
    expect(await T.normalizeAvatarForStore('cloud://cloud1-xxx/avatars/abc.jpg'))
      .toBe('cloud://cloud1-xxx/avatars/abc.jpg');
  });

  it('微信官方域名 → 保留', async () => {
    expect(await T.normalizeAvatarForStore('https://thirdwx.qlogo.cn/mmopen/abc'))
      .toBe('https://thirdwx.qlogo.cn/mmopen/abc');
  });

  it('临时 tcb.qcloud.la URL → 空（拒绝写入库）', async () => {
    const expiredUrl = 'https://636c-cloud1-xxx-1445999575.tcb.qcloud.la/avatars/abc.jpg?sign=xxx&t=xxx';
    expect(await T.normalizeAvatarForStore(expiredUrl)).toBe('');
  });

  it('空 → 空', async () => {
    expect(await T.normalizeAvatarForStore('')).toBe('');
    expect(await T.normalizeAvatarForStore('  ')).toBe('');
  });

  it('非字符串 → 空', async () => {
    expect(await T.normalizeAvatarForStore(null)).toBe('');
    expect(await T.normalizeAvatarForStore(undefined)).toBe('');
  });

  it('本地临时路径 → 空', async () => {
    expect(await T.normalizeAvatarForStore('http://tmp/wxfile/abc.jpg')).toBe('');
    expect(await T.normalizeAvatarForStore('wxfile://tmp_abc.jpg')).toBe('');
  });

  it('非白名单 HTTPS → 空', async () => {
    expect(await T.normalizeAvatarForStore('https://example.com/avatar.jpg')).toBe('');
  });
});

describe('关键场景：老用户脏数据兜底', () => {
  it('sanitize 拒绝过期临时 URL → getOrCreateUser 会清库', () => {
    // 模拟数据库里存的脏数据
    const dirtyUrl = 'https://636c-cloud1-xxx-1445999575.tcb.qcloud.la/avatars/abc.jpg?sign=xxx&t=xxx';
    // sanitize 返回空 → 触发清理路径
    expect(T.sanitizeAvatarUrl(dirtyUrl)).toBe('');
  });

  it('normalization 不再写临时 URL → 新脏数据被阻止', async () => {
    const expiredUrl = 'https://636c-cloud1-xxx-1445999575.tcb.qcloud.la/avatars/abc.jpg?sign=xxx';
    const result = await T.normalizeAvatarForStore(expiredUrl);
    expect(result).toBe('');
    // 调用方看到 result 为空 → 跳过 update（或保留原值）
    // 数据库不会再被这种 URL 污染
  });
});