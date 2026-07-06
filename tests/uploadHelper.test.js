'use strict';

require('./_setup');
// 必须在被测模块 require 之前注入 wx 全局对象
require('./fixtures/wx-stub');

const { describe, it, expect } = require('./run');
const path = require('path');

const helper = require(path.resolve(__dirname, '..', 'miniprogram', 'utils', 'uploadHelper.js'));

describe('uploadHelper.uploadFile (微信临时文件上传到云存储)', () => {
  it('将 cloud:// 协议 URL 作为已是安全的值，原样返回', async () => {
    const cloudUrl = 'cloud://cloud1-xxx/avatars/abc.jpg';
    const out = await helper.uploadFile({ url: cloudUrl });
    expect(out).toBe(cloudUrl);
  });

  it('微信官方头像域 https://thirdwx.qlogo.cn 必须上传，不能直接保留', async () => {
    const wxUrl = 'https://thirdwx.qlogo.cn/mmopen/vi_32/abc/132';
    // uploadHelper 应该不会跳过 thirdwx 头像，要上传
    const out = await helper.uploadFile({ url: wxUrl, userId: 'u123' });
    expect(out.startsWith('cloud://')).toBe(true);
  });

  it('空字符串返回空', async () => {
    expect(await helper.uploadFile({ url: '' })).toBe('');
    expect(await helper.uploadFile({ url: '  ' })).toBe('');
  });

  it('非字符串返回空', async () => {
    expect(await helper.uploadFile({ url: null })).toBe('');
    expect(await helper.uploadFile({ url: undefined })).toBe('');
    expect(await helper.uploadFile({})).toBe('');
  });

  it('http://tmp/ 路径能上传到云存储', async () => {
    const tmpUrl = 'http://tmp/wxfile/abc.jpg';
    const out = await helper.uploadFile({ url: tmpUrl, userId: 'u999' });
    expect(out.startsWith('cloud://')).toBe(true);
  });

  it('不支持的协议返回空，避免污染数据库', async () => {
    expect(await helper.uploadFile({ url: 'ftp://example.com/a.jpg' })).toBe('');
    expect(await helper.uploadFile({ url: 'http://attacker.com/a.jpg' })).toBe('');
    expect(await helper.uploadFile({ url: 'javascript:alert(1)' })).toBe('');
  });
});

describe('uploadHelper.uploadAvatarOrThrow (强制抛错版)', () => {
  it('cloud:// 直接返回', async () => {
    const url = 'cloud://x/avatar.jpg';
    expect(await helper.uploadAvatarOrThrow({ url })).toBe(url);
  });

  it('微信头像域上传后返回 cloud://', async () => {
    const url = 'https://thirdwx.qlogo.cn/mmopen/abc/132';
    const out = await helper.uploadAvatarOrThrow({ url, userId: 'u1' });
    expect(out.startsWith('cloud://')).toBe(true);
  });

  it('空字符串抛错', async () => {
    let thrown = false;
    try { await helper.uploadAvatarOrThrow({ url: '' }); } catch (e) { thrown = true; }
    expect(thrown).toBe(true);
  });

  it('非字符串抛错', async () => {
    let thrown = false;
    try { await helper.uploadAvatarOrThrow({ url: null }); } catch (e) { thrown = true; }
    expect(thrown).toBe(true);
  });

  it('未支持的协议抛错（保护：绝不入脏数据）', async () => {
    let thrown = false;
    try { await helper.uploadAvatarOrThrow({ url: 'ftp://a.com/b' }); } catch (e) { thrown = true; }
    expect(thrown).toBe(true);
  });
});