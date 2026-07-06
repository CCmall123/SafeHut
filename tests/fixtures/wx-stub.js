'use strict';

// 测试专用：模拟 wx 全局对象（仅上传头像工具使用）
// 注入到 globalThis，uploadHelper.js 直接判断 typeof wx !== 'undefined'

globalThis.wx = {
  cloud: {
    uploadFile: async ({ cloudPath, filePath }) => {
      // 模拟成功：返回稳定的 fileID
      // 用 cloudPath 作为标识保证不同 path 不会混淆
      return {
        fileID: `cloud://stub-env/${cloudPath}`,
        statusCode: 200,
      };
    },
  },
  env: {
    USER_DATA_PATH: '/tmp/safehut-test',
  },
  getFileSystemManager: () => ({
    readFileSync: () => 'c3R1Yg==', // 'stub' base64
    writeFileSync: () => undefined,
  }),
};