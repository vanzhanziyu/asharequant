const assert = require('node:assert/strict');
const api = require('../utils/api');
const canvas = new Proxy({}, { get: () => () => {} });
global.wx = { createCanvasContext: () => canvas, getStorageSync: () => '', setStorageSync: () => {}, getSystemInfoSync: () => ({ windowWidth: 390 }) };
global.Page = config => { global.page = config; };

api.get = async path => {
  if (path.startsWith('/api/turnover/overview')) return { data: { trade_date: '2026-12-07', total_amount: 12000, total_diff: 200 } };
  if (path.startsWith('/api/limit_stocks')) return { date: '2026-12-07', stocks: [{ stock_code: '000001', stock_name: '示例', industry: '银行', change_pct: 10 }], industry_summary: [{ industry: '银行', count: 1 }] };
  if (path.startsWith('/api/turnover/history')) return { list: [{ trade_date: '2026-12-05', total_amount: 10000 }, { trade_date: '2026-12-07', total_amount: 12000 }] };
  if (path.startsWith('/api/margin')) return [{ trade_date: '2026-12-07', rzrqye: 100 }];
  if (path.startsWith('/api/broad-etf/flows')) return { date: '2026-12-07', summary: { net_flow: 1, flow_5: 3 }, funds: [{ name: 'ETF', ts_code: '510300.SH', group: '沪深300', net_flow: 1, flow_5: 3 }], daily: [{ trade_date: '2026-12-07', net_flow: 1 }] };
  if (path.startsWith('/api/broad-etf/secondary-live/history')) return { name: 'ETF', trade_date: '2026-12-07', points: [{ checked_at: '2026-12-07T10:00:00+08:00', main: 1 }] };
  if (path.startsWith('/api/broad-etf/secondary-live')) return { date: '2026-12-07', checked_at: '2026-12-07T10:00:00+08:00', summary: { main: 1, covered: 1, expected: 1 }, funds: [{ name: 'ETF', ts_code: '510300.SH', group: '沪深300', main: 1, change_5m: 0.1 }] };
  if (path.startsWith('/api/broad-etf/secondary-flows')) return { date: '2026-12-07', summary: { main: 2 }, daily: [{ trade_date: '2026-12-07', main: 2 }] };
  if (path.startsWith('/api/index/kline')) return { list: [{ trade_date: '2026-12-07', open: 10, high: 11, low: 9, close: 10.5, amount: 100 }] };
  if (path.startsWith('/api/factors/pool')) return { name: '大盘', date: '2026-12-07', stocks: [{ stock_name: '示例', stock_code: '000001', pct_chg: 1, factor_rank: 1 }], industry_summary: [] };
  if (path.startsWith('/api/factors/performance')) return { name: '大盘', list: [{ trade_date: '2026-12-07', open_nav: 1, high_nav: 1.1, low_nav: 0.9, nav: 1.05 }], stats: { max_drawdown_pct: -2, sharpe_ratio: 1, stddev_30d_pct: 2 } };
  if (path.startsWith('/api/macro/treasury')) return { list: [{ trade_date: '2026-12-07', y10: 4, y2: 3, spread_10_2: 1 }] };
  if (path.startsWith('/api/macro/price')) return { list: [{ trade_date: '2026-12-07', close: 7, source: 'Tushare' }] };
  if (path.startsWith('/api/vix')) return { name: '50ETF', list: [{ trade_date: '2026-12-07', standard_vix_pct: 20 }], stats: { current: 20, current_date: '2026-12-07', percentile: 50, observations: 1 } };
  throw Error(`Unexpected API: ${path}`);
};

require('../pages/dashboard/index');
page.setData = function (next, callback) { Object.assign(this.data, next); if (callback) callback(); };

(async () => {
  for (const [tab, sub, factorView] of [
    ['market', 'limit_up'], ['etf', 'primary'], ['etf', 'secondary'],
    ['price', '000001.SH'], ['factor', 'market_cap_large', 'pool'],
    ['factor', 'market_cap_large', 'performance'], ['macro', 'treasury'],
    ['macro', 'USDCNH.FXCM'], ['vix', '510050']
  ]) {
    Object.assign(page.data, { tab, sub, factorView: factorView || 'pool' });
    await page.load();
    assert.equal(page.data.error, '', `${tab}/${sub}`);
    assert.ok(page.data.cards.length, `${tab}/${sub} cards`);
  }
  Object.assign(page.data, { tab: 'etf', sub: 'secondary' });
  await page.openDetail({ currentTarget: { dataset: { code: '510300.SH' } } });
  assert.equal(page.data.detailChart.points.length, 1);
  console.log('Mini program dashboard smoke test passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
