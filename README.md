# A 股行情监控面板

本项目由 Python 数据服务和 Next.js 前端组成，提供两市成交额、两融余额、涨跌停股池、行业热力图、指数 K 线、全球宏观、ETF 标准 VIX 与因子选股看板。

## 微信小程序（移动端）

`miniprogram/` 是独立的微信原生小程序客户端，复用现有云端 FastAPI 和 SQLite 数据，不在手机上运行采集器。包含市场情绪与涨跌停行业筛选、宽基 ETF 净申购与二级市场资金流、指数 K 线、因子股票池与收益走势、全球宏观、ETF 标准 VIX。手机端图表按屏幕宽度绘制，页面显示数据日期、源口径和加载错误；打开页面时加载当前栏目，停留期间每分钟重新读取，支持下拉刷新。ETF 二级资金可点开单只基金的当日采集曲线。

在微信开发者工具中以 `miniprogram/` 为项目目录导入。仓库内 `project.config.json` 使用体验用 `touristappid`，正式小程序需要填写自己账号的 AppID。`miniprogram/utils/api.js` 当前指向 `http://47.82.116.16`，仅供开发者工具里开启“不校验合法域名、TLS 版本及 HTTPS 证书”后本地调试；**不能用于正式版**。上线前需准备自己可管理的 HTTPS 域名，将域名配置为微信后台的 `request` 合法域名，并把 `BASE_URL` 改为该 HTTPS 地址；云端可基于 `deploy/Caddyfile.domain.template` 提供 HTTPS 反向代理。不要在小程序包里放 Tushare token、`.env` 或数据库。

正式发布还需用小程序管理员账号完成备案、上传代码、审核和发布；这些账号操作及生产域名配置不包含在本仓库的默认开发配置中。现有 Web 面板不受影响。

## 配置与数据边界

将 Tushare Token 保存在 `backend/.env`，内容为 `TUSHARE_TOKEN=...`。该文件、SQLite 数据库、缓存和运行日志均已排除在 Git 之外；云端服务器维护独立的 `.env` 和市场数据，不应被代码部署覆盖。

## 快速运行

在 PyCharm Terminal 或 macOS Terminal 中，进入项目目录后执行一条命令：

```bash
bash start_dashboard.sh
```

该命令会同时启动 API、市场数据采集器、Wind 微盘指数采集器和前端，并转入后台运行；关闭 Terminal 后服务仍会继续。浏览器打开 http://localhost:3000 。日志位于 `.runtime-logs/`。

停止全部服务：

```bash
bash stop_dashboard.sh
```

重启全部服务：

```bash
bash restart_dashboard.sh
```

## 手动运行

如需分别启动服务，可按以下方式运行：

```bash
cd backend
pip install -r requirements.txt
python collector.py --once
python wind_collector.py --once
python vix_collector.py --history  # 首次回补近三年 VIX，可中断后续跑
python main.py
```

3. 新开一个终端：

```bash
cd frontend
npm install
npm run dev
```

4. 浏览器打开 http://localhost:3000 。API 文档在 http://127.0.0.1:8000/docs 。

## 常驻采集

### 宽基净流入统计

新增“宽基净流入”一级面板，跟踪界面列出的 12 只宽基 ETF（不是全市场 ETF 总量）。
使用当前账户已有的 Tushare `fund_share`、`fund_nav`、`fund_daily`，无需 `etf_share_size` 权限。
估算净申购（亿元）= 相邻交易日份额差（万份）× 当日单位净值 / 10000。
它表示一级市场净申赎价值估算，不代表二级市场主动买卖，也不能识别国家队身份。

本地在 backend 目录执行 `python etf_flow.py` 进行同步，首次从 2024-09-01 取数、图表自 2024-09-23 展示；之后回刷近 35 天。
新增 SQLite 表独立保存份额、净值、成交额、交易日历和同步状态。
缺少相邻交易日份额或当日净值时不填零；全样本未齐时不展示完整总额。
疑似份额折算会暂时排除，需要核实后回补。
累计曲线从首个完整样本日计算，中途缺失会暂停累计直至回补。

云端安装 `deploy/systemd/ashare-etf-flow.service` 与 `.timer` 到 `/etc/systemd/system/`，
执行 `systemctl daemon-reload`、`systemctl enable --now ashare-etf-flow.timer`，
首次执行 `systemctl start ashare-etf-flow.service`。
每日北京时间 09:10、10:10、13:40、20:40、22:40 同步，周末也运行以接收上一交易日补发数据。
接口：`/api/broad-etf/flows`，可用 `group` 筛选跟踪指数。
验证：在 backend 目录执行 `python -m unittest test_etf_flow -v`。

### 原有采集任务

首次归档完成后，分别执行 `python collector.py`、`python wind_collector.py`、`python vix_collector.py` 与 `python factor_collector.py`，即可按交易时间自动更新。因子采集器会分批回补近三年行情、分红和 EBITDA 数据，完成后自动生成选股快照与收益率序列。VIX 采集器会在交易日 15:30 后每半小时尝试刷新最新交易日；首次运行时会用 Tushare 回补近三年数据。
# 宽基二级市场资金流向

“市场总览”内可切换“市场情绪 / 宽基净申购 / 二级市场资金流向”，子页面和指数筛选会保存在浏览器。
二级市场数据来自新浪财经资金流向接口，独立存入 `broad_etf_secondary_daily`，不替换 Tushare 份额数据。
当日快照单独从东方财富批量实时接口获取，最新值存入 `broad_etf_secondary_live`，每次成功采集的值写入 `broad_etf_secondary_live_history`。`/api/broad-etf/secondary-live` 返回最新值及相对上次成功采集的主力净额变化；`/api/broad-etf/secondary-live/history?ts_code=510300.SH` 返回该 ETF 当天的逐次采集记录，点击前端 ETF 名称可查看日内曲线。升级时会将现存最新值作为首个历史点，无法补回此前被覆盖的轮次。直连被限流时，仅将公开的东方财富查询 URL 交给免费的 Jina Reader 转发；不向其发送 token 或数据库内容。沪深 12 只 ETF 分别校验代码、市场、交易日期、盘中报价时效和金额分项；缺失样本只显示已获小计，不作为完整合计。今日快照不拼入新浪历史曲线，两家数据商的订单分类口径不混算。
“主动买卖净额”使用 `netamount`；“主力净额”使用 `r0_net`（新浪单笔百万元以上口径）。二者不可相加；订单分类不能识别国家队，也不可与净申购相加。
金额由元换算为亿元；缺失值不填零、不跨缺失交易日计算 5 / 20 日合计。历史回溯受数据源限制，新增数据持续保存。

采集入口：`backend/etf_secondary.py`；只读接口：`/api/broad-etf/secondary-flows?group=全部`。
部署 `deploy/systemd/ashare-etf-secondary.service` 和同名 `.timer` 后，启用 timer；首次运行 service 完成回补。
北京时间工作日 09:00—16:55 每 5 分钟采集，20:40 补查；新浪 ETF 历史资金流向可能晚于交易日发布，界面明确显示实际数据日期。
服务失败保留历史数据，界面显示数据日期、覆盖率及采集失败提示。非交易日仍会检查，但不会生成伪造的新日期。
