'use strict';

// 测试启动器：每个 test 文件的第一行 `require('./_setup')` 自动注入 wx-server-sdk stub。
// 必须在 require 任何 cloudfunctions/* 之前执行。

const path = require('path');
const Module = require('module');

const stubPath = path.resolve(__dirname, 'fixtures', 'wx-server-sdk-stub.js');

if (!Module._safehutPatched) {
  const orig = Module._resolveFilename;
  Module._resolveFilename = function (request, ...rest) {
    if (request === 'wx-server-sdk') return stubPath;
    return orig.call(this, request, ...rest);
  };
  Module._safehutPatched = true;
}

// 抑制 wx-server-sdk 缺失警告
process.env.WX_SERVER_SDK_STUB = '1';