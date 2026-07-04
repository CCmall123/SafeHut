// 本地测试 stub：模拟 wx-server-sdk 暴露的 API
// 仅用于 tests/run.js 启动时注入，生产环境不会运行此文件
'use strict';

function noopCommand() {
  return new Proxy(function () {}, {
    get: (target, prop) => {
      if (prop === 'Symbol.toPrimitive') return undefined;
      if (prop in target) return target[prop];
      return noopCommand();
    },
    apply: () => noopCommand(),
  });
}

function noopCollection() {
  return {
    where: () => noopCollection(),
    doc: () => ({ get: async () => ({ data: null }), update: async () => ({ updated: 0 }) }),
    add: async () => ({ _id: 'stub_id', _openid: 'stub_openid' }),
    count: async () => ({ total: 0 }),
    get: async () => ({ data: [] }),
    update: async () => ({ updated: 0, stats: { updated: 0 } }),
    remove: async () => ({ removed: 0, stats: { removed: 0 } }),
    field: () => noopCollection(),
    orderBy: () => noopCollection(),
    limit: () => noopCollection(),
    skip: () => noopCollection(),
  };
}

function noopDb() {
  return {
    collection: () => noopCollection(),
    command: noopCommand(),
    serverDate: () => new Date(),
    Geo: { Point: function () {} },
    RegExp: { constructor: RegExp },
  };
}

const cloud = {
  DYNAMIC_CURRENT_ENV: 'DYNAMIC_CURRENT_ENV',
  init: (cfg) => cfg,
  database: () => noopDb(),
  getWXContext: () => ({ OPENID: 'stub_openid', APPID: 'stub_appid', UNIONID: '' }),
  // openapi 暂不测试
};

module.exports = cloud;