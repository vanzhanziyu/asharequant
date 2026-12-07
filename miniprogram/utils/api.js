// Only used for local developer preview. Replace with an approved HTTPS domain before release.
const BASE_URL = 'http://47.82.116.16';

function get(path) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${BASE_URL}${path}`,
      method: 'GET',
      timeout: 15000,
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) resolve(response.data);
        else reject(new Error(`接口返回 ${response.statusCode}`));
      },
      fail(error) { reject(new Error(error.errMsg || '网络连接失败')); }
    });
  });
}

module.exports = { get, BASE_URL };
