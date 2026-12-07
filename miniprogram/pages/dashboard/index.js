const api = require('../../utils/api');
const fmt = require('../../utils/format');

const NAV = [
  { key: 'market', label: '市场' }, { key: 'etf', label: '宽基 ETF' },
  { key: 'price', label: '价格' }, { key: 'factor', label: '因子' },
  { key: 'macro', label: '宏观' }, { key: 'vix', label: '波动率' }
];
const OPTIONS = {
  market: [{ key: 'limit_up', label: '涨停' }, { key: 'limit_down', label: '跌停' }],
  etf: [{ key: 'primary', label: '净申购' }, { key: 'secondary', label: '二级资金' }],
  price: [{ key: '000001.SH', label: '上证' }, { key: '000688.SH', label: '科创50' }, { key: '399102.SZ', label: '创业板综' }, { key: '000015.SH', label: '红利' }, { key: '8841423.WI', label: 'Wind微盘' }],
  factor: [{ key: 'market_cap_large', label: '大盘' }, { key: 'market_cap_micro', label: '微盘' }, { key: 'dividend_yield', label: '纯红利' }, { key: 'ebitda_cagr', label: 'EBITDA' }],
  macro: [{ key: 'treasury', label: '美债10Y' }, { key: 'spread', label: '10Y−2Y' }, { key: 'USDCNH.FXCM', label: '离岸人民币' }, { key: 'USDOLLAR.FXCM', label: '美元指数' }, { key: 'XAUUSD.FXCM', label: '黄金' }],
  vix: [{ key: '510050', label: '50ETF' }, { key: '510300', label: '沪深300' }, { key: '588080', label: '科创50' }, { key: '159915', label: '创业板' }]
};

function last(rows) { return rows && rows.length ? rows[rows.length - 1] : null; }
function card(label, value, unit, detail) {
  return { label, value: fmt.num(value), unit: unit || '', detail: detail || '', tone: fmt.tone(value) };
}
function stockRow(s) { return { title: s.stock_name || s.stock_code, sub: `${s.stock_code} · ${s.industry || '其他'} · ${s.limit_num || 1}连板`, value: `${fmt.signed(s.change_pct)}%`, extra: `收盘 ${fmt.num(s.last_price)} · 首封 ${s.first_limit_time || '—'}`, tone: fmt.tone(s.change_pct) }; }
function flowRow(f, field) { return { title: f.name, sub: `${f.ts_code} · ${f.group}`, value: `${fmt.signed(f[field])} 亿`, extra: field === 'main' ? `5分钟变化 ${fmt.signed(f.change_5m)} 亿` : `近5日 ${fmt.signed(f.flow_5)} 亿`, tone: fmt.tone(f[field]), code: f.ts_code }; }

Page({
  data: {
    nav: NAV, tab: 'market', sub: 'limit_up', options: OPTIONS.market,
    cards: [], rows: [], industries: [], selectedIndustry: '', chart: null, chartWidth: 340, date: '',
    title: '市场情绪', caption: '', loading: false, error: '',
    factorView: 'pool', detailOpen: false, detailTitle: '', detailChart: null
  },
  onLoad() {
    const tab = wx.getStorageSync('ashare-mini-tab') || 'market';
    const safeTab = OPTIONS[tab] ? tab : 'market';
    const savedSub = wx.getStorageSync(`ashare-mini-${safeTab}`);
    const sub = OPTIONS[safeTab].some(o => o.key === savedSub) ? savedSub : OPTIONS[safeTab][0].key;
    this.setData({ tab: safeTab, sub, options: OPTIONS[safeTab], chartWidth: Math.max(250, wx.getSystemInfoSync().windowWidth - 50) });
    this.load();
  },
  onShow() { this.timer = setInterval(() => this.load(true), 60000); },
  onHide() { clearInterval(this.timer); },
  onUnload() { clearInterval(this.timer); },
  onPullDownRefresh() { this.load().finally(() => wx.stopPullDownRefresh()); },
  selectTab(event) {
    const tab = event.currentTarget.dataset.key;
    if (!OPTIONS[tab] || tab === this.data.tab) return;
    const saved = wx.getStorageSync(`ashare-mini-${tab}`);
    const sub = OPTIONS[tab].some(o => o.key === saved) ? saved : OPTIONS[tab][0].key;
    wx.setStorageSync('ashare-mini-tab', tab);
    this.setData({ tab, sub, options: OPTIONS[tab], cards: [], rows: [], industries: [], selectedIndustry: '', chart: null, error: '', detailOpen: false });
    this.load();
  },
  selectSub(event) {
    const sub = event.currentTarget.dataset.key;
    if (sub === this.data.sub) return;
    wx.setStorageSync(`ashare-mini-${this.data.tab}`, sub);
    this.setData({ sub, cards: [], rows: [], industries: [], selectedIndustry: '', chart: null, error: '' });
    this.load();
  },
  switchFactorView(event) {
    this.setData({ factorView: event.currentTarget.dataset.view, cards: [], rows: [], chart: null });
    this.load();
  },
  refresh() { this.load(); },
  selectIndustry(event) {
    const name = event.currentTarget.dataset.name;
    const selectedIndustry = this.data.selectedIndustry === name ? '' : name;
    this.setData({ selectedIndustry, rows: (this._poolStocks || []).filter(s => !selectedIndustry || s.industry === selectedIndustry).map(stockRow) });
  },
  async load(silent) {
    const seq = this._seq = (this._seq || 0) + 1;
    const { tab, sub, factorView } = this.data;
    if (!silent) this.setData({ loading: true, error: '' });
    try {
      let result;
      if (tab === 'market') {
        const [overview, pool, history, margin] = await Promise.all([
          api.get('/api/turnover/overview'), api.get(`/api/limit_stocks?limit_type=${sub}`),
          api.get('/api/turnover/history?start_date=2024-09-23'), api.get('/api/margin')
        ]);
        const d = overview.data || {};
        this._poolStocks = pool.stocks || [];
        const latestMargin = last(margin || []);
        result = {
          title: '市场情绪', date: pool.date || d.trade_date || '', caption: '交易日数据 · 下拉刷新',
          cards: [card('两市成交额', d.total_amount, '亿', `较上日 ${fmt.signed(d.total_diff)} 亿`), card('两融余额', latestMargin && latestMargin.rzrqye, '亿', latestMargin && latestMargin.trade_date), card('创业板综', d.cyb_amount, '亿', ''), card('科创50', d.kc50_amount, '亿', ''), card('红利指数', d.hl_amount, '亿', ''), card('Wind 微盘', d.wind_micro_amount, '亿', d.wind_micro_date || '')],
          rows: this._poolStocks.map(stockRow), industries: pool.industry_summary || [], selectedIndustry: '',
          chart: { title: '两市成交额走势', kind: 'line', points: (history.list || []).map(r => ({ date: r.trade_date, value: r.total_amount })) }
        };
      } else if (tab === 'etf' && sub === 'primary') {
        const d = await api.get('/api/broad-etf/flows');
        result = { title: '宽基净申购', date: d.date || '', caption: '份额变化 × 单位净值估算 · 不是二级市场主动买卖',
          cards: [card('单日净申购', d.summary && d.summary.net_flow, '亿', ''), card('近5日', d.summary && d.summary.flow_5, '亿', '')],
          rows: (d.funds || []).map(f => flowRow(f, 'net_flow')),
          chart: { title: '宽基净申购历史', kind: 'line', points: (d.daily || []).map(r => ({ date: r.trade_date, value: r.net_flow })) } };
      } else if (tab === 'etf') {
        const [live, history] = await Promise.all([api.get('/api/broad-etf/secondary-live'), api.get('/api/broad-etf/secondary-flows')]);
        result = { title: '二级市场资金流', date: live.date || '', caption: `快照：东方财富 ${live.checked_at || '暂无'} · 历史：新浪（口径不同，不可直接拼接）`,
          cards: [card('今日主力净额', live.summary && (live.summary.main == null ? live.summary.available_main : live.summary.main), '亿', `${live.summary ? live.summary.covered : 0}/${live.summary ? live.summary.expected : 0} 只`), card('新浪历史最新', history.summary && history.summary.main, '亿', history.date || '')],
          rows: (live.funds || []).map(f => flowRow(f, 'main')),
          chart: { title: '新浪主力净额历史（另一口径）', kind: 'line', points: (history.daily || []).map(r => ({ date: r.trade_date, value: r.main })) } };
      } else if (tab === 'price') {
        const d = await api.get(`/api/index/kline?code=${encodeURIComponent(sub)}&days=240`);
        const rows = d.list || [], current = last(rows);
        result = { title: OPTIONS.price.find(o => o.key === sub).label + ' K 线', date: current ? current.trade_date : '', caption: '近 240 交易日 · 红涨绿跌',
          cards: [card('收盘', current && current.close, '', ''), card('成交额', current && current.amount, '', '')], rows: [],
          chart: { title: '价格走势', kind: 'candle', points: rows } };
      } else if (tab === 'factor' && factorView === 'pool') {
        const d = await api.get(`/api/factors/pool?factor=${sub}&rank=${sub === 'market_cap_micro' ? -100 : 100}`);
        result = { title: d.name || '因子股票池', date: d.date || '', caption: '沪深非 ST · 市值因子选取排名前/后 100',
          cards: [card('入池股票', (d.stocks || []).length, '只', ''), card('行业数', (d.industry_summary || []).length, '个', '')],
          rows: (d.stocks || []).map(s => ({ title: s.stock_name, sub: `${s.stock_code} · ${s.industry || '其他'} · 排名 ${s.factor_rank}`, value: `${fmt.signed(s.pct_chg)}%`, extra: `收盘 ${fmt.num(s.close)} · 市值排名 ${s.market_cap_rank}`, tone: fmt.tone(s.pct_chg) })), chart: null };
      } else if (tab === 'factor') {
        const d = await api.get(`/api/factors/performance?factor=${sub}&days=1095`);
        const rows = d.list || [], current = last(rows), stats = d.stats || {};
        result = { title: (d.name || '因子') + '收益率', date: current ? current.trade_date : '', caption: '等权组合净值 · 历史回测不代表未来收益',
          cards: [card('当前净值', current && current.nav, '', ''), card('最大回撤', stats.max_drawdown_pct, '%', ''), card('夏普', stats.sharpe_ratio, '', '无风险利率 1.5%'), card('近30日波动', stats.stddev_30d_pct, '%', '')],
          rows: [], chart: { title: '组合净值 K 线', kind: 'candle', points: rows.map(r => ({ date: r.trade_date, open: r.open_nav, close: r.nav, high: r.high_nav, low: r.low_nav })) } };
      } else if (tab === 'macro') {
        const isTreasury = sub === 'treasury' || sub === 'spread';
        const d = await api.get(isTreasury ? '/api/macro/treasury?days=1095' : `/api/macro/price?symbol=${encodeURIComponent(sub)}&days=1095`);
        const rows = d.list || [], current = last(rows), field = sub === 'treasury' ? 'y10' : sub === 'spread' ? 'spread_10_2' : 'close';
        result = { title: OPTIONS.macro.find(o => o.key === sub).label, date: current ? current.trade_date : '', caption: `最近三年 · ${current && current.source ? current.source : '宏观行情'}`,
          cards: [card('最新值', current && current[field], isTreasury ? '%' : '', ''), ...(isTreasury ? [card('2 年期', current && current.y2, '%', '')] : [])], rows: [],
          chart: { title: '历史走势', kind: 'line', points: rows.map(r => ({ date: r.trade_date, value: r[field] })) } };
      } else {
        const d = await api.get(`/api/vix?symbol=${sub}&days=1095`), rows = d.list || [];
        result = { title: (d.name || 'ETF') + ' 标准 VIX', date: d.stats && d.stats.current_date || '', caption: '波动率指数 · 不代表价格涨跌方向',
          cards: [card('当前 VIX', d.stats && d.stats.current, '%', ''), card('历史分位', d.stats && d.stats.percentile, '%', ''), card('观察数', d.stats && d.stats.observations, '日', '')], rows: [],
          chart: { title: 'VIX 历史走势', kind: 'line', points: rows.map(r => ({ date: r.trade_date, value: r.standard_vix_pct })) } };
      }
      if (seq !== this._seq) return;
      this.setData({ industries: [], ...result, loading: false, error: '' }, () => this.drawChart('trend', result.chart));
    } catch (error) {
      if (seq === this._seq) this.setData({ loading: false, error: error.message || '数据读取失败' });
    }
  },
  async openDetail(event) {
    if (this.data.tab !== 'etf' || this.data.sub !== 'secondary') return;
    const code = event.currentTarget.dataset.code;
    if (!code) return;
    this.setData({ detailOpen: true, detailTitle: '日内主力净额', detailChart: null });
    try {
      const d = await api.get(`/api/broad-etf/secondary-live/history?ts_code=${encodeURIComponent(code)}`);
      if (!this.data.detailOpen) return;
      const chart = { title: `${d.name} · ${d.trade_date}`, kind: 'line', points: (d.points || []).map(p => ({ date: p.checked_at.slice(11, 16), value: p.main })) };
      this.setData({ detailTitle: d.name, detailChart: chart }, () => this.drawChart('detailTrend', chart));
    } catch (error) { this.setData({ detailTitle: error.message || '曲线读取失败' }); }
  },
  closeDetail() { this.setData({ detailOpen: false, detailChart: null }); },
  stopTap() {},
  drawChart(id, chart) {
    if (!chart || !chart.points || !chart.points.length) return;
    const points = chart.points.slice(-80), width = this.data.chartWidth, height = 220;
    const values = chart.kind === 'candle' ? points.reduce((all, p) => all.concat([p.low == null ? NaN : Number(p.low), p.high == null ? NaN : Number(p.high)]), []) : points.map(p => p.value == null ? NaN : Number(p.value));
    const finite = values.filter(Number.isFinite);
    if (!finite.length) return;
    let min = Math.min(...finite), max = Math.max(...finite);
    if (max === min) { min -= 1; max += 1; }
    const ctx = wx.createCanvasContext(id, this), left = 46, right = width - 12, top = 16, bottom = height - 30;
    const y = value => bottom - (Number(value) - min) / (max - min) * (bottom - top);
    ctx.setStrokeStyle('#24364c'); ctx.setLineWidth(1);
    for (let i = 0; i < 4; i++) { const yy = top + i * (bottom - top) / 3; ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(right, yy); ctx.stroke(); }
    ctx.setFillStyle('#91a2bc'); ctx.setFontSize(10); ctx.fillText(fmt.num(max), 3, top + 4); ctx.fillText(fmt.num(min), 3, bottom);
    const step = (right - left) / Math.max(1, points.length - 1);
    if (chart.kind === 'candle') {
      points.forEach((p, i) => {
        if ([p.open, p.close, p.high, p.low].some(v => v == null || !Number.isFinite(Number(v)))) return;
        const x = left + i * step, color = Number(p.close) >= Number(p.open) ? '#fb7185' : '#34d399';
        ctx.setStrokeStyle(color); ctx.setFillStyle(color); ctx.beginPath(); ctx.moveTo(x, y(p.low)); ctx.lineTo(x, y(p.high)); ctx.stroke();
        const bodyTop = Math.min(y(p.open), y(p.close)), bodyHeight = Math.max(2, Math.abs(y(p.open) - y(p.close)));
        ctx.fillRect(x - Math.max(1, Math.min(4, step * 0.32)), bodyTop, Math.max(2, Math.min(8, step * 0.64)), bodyHeight);
      });
    } else {
      ctx.setStrokeStyle('#60a5fa'); ctx.setLineWidth(2); ctx.beginPath();
      let started = false;
      points.forEach((p, i) => { const v = p.value == null ? NaN : Number(p.value); if (!Number.isFinite(v)) { started = false; return; } const x = left + i * step; if (!started) ctx.moveTo(x, y(v)); else ctx.lineTo(x, y(v)); started = true; }); ctx.stroke();
    }
    ctx.setFillStyle('#91a2bc'); ctx.setFontSize(10);
    const first = points[0].date || points[0].trade_date || '', end = last(points).date || last(points).trade_date || '';
    ctx.fillText(String(first).slice(5), left, height - 8); ctx.fillText(String(end).slice(5), Math.max(left, right - 52), height - 8);
    ctx.draw();
  }
});
