# 版本兼容

> 本插件跟随 DSH 实例升级。每次升级的结论与证据记在 [CHANGELOG.md](../../CHANGELOG.md)，
> 取证细节见 [原生对齐](native-alignment.md)。

## 验证基线

| 项 | 值 |
| --- | --- |
| 插件版本 | **0.7.7**（2027-01-01 对账；发布准备） |
| Harness 内核 | **0.4.0-rc.2**（cordis 4.3.0 / schemastery 3.21.0） |
| `dsh.verifiedAgainst` | `0.4.0-rc.2` |
| `engines.dsh` | `>=0.4.0-alpha.2 <0.5.0-0` |
| `engines.node` | `>=22` |

`engines.dsh` 的下限随本次真实 API 迁移从 `0.2.1-rc.3` 抬到 `0.4.0-alpha.2`：官方在
`0.4.0-alpha.2` 把 timer 服务键从 `timer` 改成 `std:timer`，本插件 0.7.6 起按升级指南硬注入
`std:timer`，在更早内核上不会 apply（实测 0.4.0-rc.1 上旧键只剩 `fiberPhase: pending`）。
0.4.0-alpha.1 及更早宿主继续使用已发布的 0.7.4（或未发布的 0.7.5 本地版）。DSH 判定时用
`includePrerelease: true`，rc 版本落在区间内。

**上界写成 `<0.5.0-0` 不是笔误**：`0.4.0-rc.1` 已在隔离 profile 实机验证，`0.4.0-rc.2` 于
2027-01-01 通过全部离线门禁（272 项单测、官方 typert 校验、真实 cordis 4.3.0 + registry 注册、
fold 对账与宿主激活）。把上界放到 `<0.5.0-0` 同时放行 0.4.x 的预发布与 `0.4.0` 正式版、堵住
`0.5.0-*`（0.x 的次版本就是破坏性边界）。此前 `<0.4.0-0` 正是 0.7.4 被 0.4 alpha 拒载的原因。

0.4.0-alpha.1 的 gateway 把 Remote 关联服务键从 `remote.<namespace>` 改为 `remote:<namespace>`
（cordis 4.2.2-alpha.3 仍把旧点号键归一化为冒号，但该兼容层将在后续破坏性发布移除）。
本插件客户端优先读取 `remote:<namespace>`，读不到再回退旧 `remote.<namespace>`，同时覆盖
0.4 与更早宿主。

## 兼容矩阵

0.7.6 起 `engines.dsh` 下限为 `0.4.0-alpha.2`；`0.4.0-alpha.1` 及更早行仅记录 0.7.5 及之前版本的
历史兼容。`0.4.0-alpha.2`/`0.4.0-alpha.3` 在 `engines.dsh` 声明范围内（同一 timer 键迁移之后、
未逐版实机）；当前基线是 0.4.0-rc.2。

| 内核 | 设置页仪表盘 | 导航图标 | 输入区 pill | 详情页求星行 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 0.4.0-rc.2 | ✅ | ✅ 官方槽位 | ✅ | ✅ | 当前验证基线（2027-01-01 对账；`std:timer` 迁移；272 项单测、官方 typert 校验、真实 cordis 4.3.0 + registry 注册、fold 对账与宿主激活通过；重启后确认页面） |
| 0.4.0-rc.1 | ✅ | ✅ 官方槽位 | ✅ | ✅ | 上一基线（0.7.6 发布时；2026-12-27 对账；271 项单测、真实 cordis 4.3.0 + timer 1.4.0 宿主激活通过） |
| 0.4.0-alpha.1 | ✅ | ✅ 官方槽位 | ✅ | ✅ | 0.7.5 本地验证（未发布）；0.7.6 起因 `std:timer` 迁移不再支持 |
| 0.3.0-rc.2 | ✅ | ✅ 官方槽位 | ✅ | ✅ | 0.7.4 验证（2026-12-15 对账，代码零改动；React 19.3.1 / cordis 4.2.0）；0.7.6 起不再支持 |
| 0.3.0-rc.1 | ✅ | ✅ 官方槽位 | ✅ | ✅ | 上一基线（0.7.2 / 0.7.3 发布时；2026-12-13 对账，代码零改动） |
| 0.2.3-alpha.4 | ✅ | ✅ 官方槽位 | ✅ | ✅ | 上一基线（0.7.1 发布时） |
| 0.2.2-rc.3 | ✅ | ✅ 官方槽位 | ✅ | ✅ | 0.6.1 / 0.7.0 发布时的基线 |
| 0.2.2-rc.1 | ✅ | ✅ 官方槽位 | ✅ | ✅ | 上一基线（0.6.0 发布时） |
| 0.2.1-rc.4 / rc.3 / rc.2 | ✅ | 齿轮（无 `settings.section.icon`） | ✅ | ❌ | 图标与求星行是 0.2.2 新增槽位 |
| 0.2.0 | ✅ | 齿轮 | ❌（无 composer dock） | ❌ | 更早的宿主保留 `Session.events` / `readFrom` 回退路径 |

**降级是刻意的**：没有的槽位 `slots.inject` 不触发，对应入口静默消失，插件不为它保留第二套
自绘实现；其余功能（统计、定价、两条通道）不受影响。

## 只在新内核上才有的能力

| 能力 | 依赖 | 首次可用 |
| --- | --- | --- |
| 导航行图标（非齿轮） | `settings.section.icon` | 0.2.2-rc.1 |
| 详情页底部求星行 | `plugins.detail.section` | 0.2.2-rc.1 |
| 输入区成本 pill | `conversation.composer.dock` | 0.2.1-rc.1 |
| 活跃会话按 `session/event` 推送折叠 | `session/event` 事件 | 0.2.1-rc.1 |
| 原生 typert Remote 通道 | `typert` 注册表 | 已在 0.2.1-rc.3 / 0.2.2-rc.1 / 0.2.2-rc.3 验证 |

## DSH 升级对账清单

1. `npm run verify:typert` —— 官方 `validateTypertManifest` 接受贡献（5 端点）；
2. `npm run verify:remote` —— 真实 cordis + typert 注册表下 7/7，含「激活期一次性探测必然失败」
   的反向验证；
3. 重跑 `node scripts/fold-parity-fixture.mjs`，再跑 `tests/fold-parity.test.js`；
4. `npm test` —— 四层自动化门（沙箱内按 [验收记录](../testing.md) 的读法记录 EPERM）；
5. 对照 [装配契约](architecture.md) 的槽位与服务清单，用实时 Slots 目录复核槽位名；
6. 实机点一遍：设置页 / 输入区 pill / 详情页求星行 / 定价匹配；
7. 把结论与证据写进 `CHANGELOG.md`（零迁移也要写依据）。

0.5.1 在 0.2.2-rc.1 上的逐文件比对结论（0.6.0 运行时相同）：会话持久化 `list()` / `read(offset, length, options)`
签名未变，`tokenUsage` 投影字段未变（只有 `contextPressure` 多了 `summary: false`），
`settings.section` / `conversation.composer.dock` 槽位契约未变。

0.6.1 在 0.2.2-rc.3 上的对账（2026-11-14，代码零改动）：

- 官方升级指南只有 `v0.2.2-rc.1` 一个版本段（19 条），`v0.2.2-rc.2` / `v0.2.2-rc.3` 没有条目；
  19 条逐条核对后**无一涉及**本插件使用的表面（Client 槽位、typert、`sessionPersistence`、
  `session/event`、locale、settings）——其中 `plugin-update-method` 只影响消费 `BundleInfo` 的代码，
  `session-append-overloads` 只影响替换 `Session.append` 的代码，`window-drag-regions` 只影响自建浮层；
- 两个原生契约门：`verify:typert` 4 端点 OK、`verify:remote` 7/7；
- fold-parity fixture 重录：官方折叠给出**完全相同**的四个计数（1860 / 340 / 5910 / 100），
  只有 `provenance.version` / `recordedAt` 变为 `0.2.2-rc.3` / `2026-11-14`；
- 实机：`plugins.detail.section` 的 `usage-star`（order 80）、`settings.section.icon` 的
  `token-stats`、`conversation.composer.dock` 的 `usage-cost` 均 active；宿主日志显示
  `native typert Remote (4 endpoints)` 与扫描 pass 正常。

## 容易踩的两条

- **包标题/描述在宿主启动时读取**：改 `locale/*.json` 的 `meta` 后必须重启 app，刷新页面只
  重载客户端；界面字典（`ctx.locale.register`）则刷新即可。
- **`verifiedAgainst` 必须落在 `engines.dsh` 区间内**：验证了更新的构建就把基线抬上去，但不要
  顺手收紧下限；`tests/native-hygiene.test.js` 按区间判定而不是字符串相等。
