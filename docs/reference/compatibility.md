# 版本兼容

> 本插件跟随 DSH 实例升级。每次升级的结论与证据记在 [CHANGELOG.md](../../CHANGELOG.md)，
> 取证细节见 [原生对齐](native-alignment.md)。

## 验证基线

| 项 | 值 |
| --- | --- |
| 插件版本 | **0.7.4**（2026-12-15 对账；npm 发布前） |
| Harness 内核 | **0.3.0-rc.2**（桌面外壳 `2.0.28-next`） |
| `dsh.verifiedAgainst` | `0.3.0-rc.2` |
| `engines.dsh` | `>=0.2.1-rc.3 <0.4.0-0` |
| `engines.node` | `>=22` |

`engines.dsh` 不随基线一起收紧：`0.2.1-rc.3` 也验证过，抬 `verifiedAgainst` 只表示「更新的
构建上验过」，不缩小可安装范围。DSH 判定时用 `includePrerelease: true`，rc 版本落在区间内。

**上界写成 `<0.4.0-0` 不是笔误**：`semver.satisfies('0.3.0', range, { includePrerelease: true })`
在 `range = ">=0.2.1-rc.3 <0.3.0"` 下为 `false` —— 数字序上 `0.3.0-rc.1 < 0.3.0`，所以旧上界放行
的是预发布版、拒掉的偏偏是正式版。`<0.4.0-0` 同时满足三件事：放行 0.3.x 的预发布、放行
`0.3.0` 正式版、堵住 `0.4.0-*`（0.x 的次版本就是破坏性边界）。

## 兼容矩阵

| 内核 | 设置页仪表盘 | 导航图标 | 输入区 pill | 详情页求星行 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 0.3.0-rc.2 | ✅ | ✅ 官方槽位 | ✅ | ✅ | 当前验证基线（2026-12-15 对账，代码零改动；React 19.3.1 / cordis 4.2.0） |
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

1. `npm run verify:typert` —— 官方 `validateTypertManifest` 接受贡献（4 端点）；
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
