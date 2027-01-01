# 13 · timer 服务迁移到 std:timer

## 症状

DSH 升到 `0.4.0-rc.1` 后，`dsh-plugin-usage` 仍显示已安装且启用，但
`plugin_manager` 的 `include:usage` 是 `enabled: true, fiberPhase: "pending"`，
设置页不出现「用量统计」，宿主日志也没有拒载、报错或堆栈；很容易误以为是缓存或前端问题。

## 根因

官方在 `0.4.0-alpha.2` 把 timer 服务键从 `timer` 改为 `std:timer`
（`@deepseek-ai/cordis-plugin-timer` 1.3.2-alpha.4 的 `super(ctx, "std:timer")`；
`0.4.0-alpha.1` 随包的 1.3.2-alpha.3 还是 `super(ctx, "timer")`）。本插件 host 入口原来写的是
`export const inject = ['timer']`，在 0.4.0-rc.1 上找不到服务提供方，cordis 让 fiber 一直等待，
不抛错；`engines.dsh` 的 `-0` 上界只放行版本，不会检测服务键是否还在。

## 证据

- 升级指南 `v0.4.0-alpha.2/cordis-std-timer/guide.zh.md`：注入 `timer` 的插件不再激活，
  `inject` / `ctx.inject()` / `ctx.get()` 中的服务键改为 `std:timer`，`ctx.interval()` 等
  helper 名称不变但调用前必须注入新键。
- 安装的 `@deepseek-ai/cordis-plugin-timer@1.4.0`（0.4.0-rc.1 随包）里只有
  `super(ctx, "std:timer")`；真实 cordis 4.3.0 上 `ctx.get('std:timer')` 存在，`ctx.get('timer')`
  为 `undefined`。
- 修复前实机：`include:usage` → `enabled: true, fiberPhase: "pending"`。
- 修复后隔离验证（真实 cordis 4.3.0 + timer 1.4.0）：插件 fiber `state = 2`（ACTIVE）；
  先挂插件再挂 timer 时从等待态变为 ACTIVE。
- `npm run verify:typert`（官方 `validateTypertManifest`）5 端点 OK；`npm run verify:remote`
  在真实 cordis 4.3.0 + dsh-typert-registry 0.4.0-rc.1 上 7/7 PASS。

## 结论

- host 入口改成 `export const inject = ['std:timer']`，并加 `tests/native-hygiene.test.js`
  门禁，防止退回旧键。
- `engines.dsh` 下限从 `>=0.2.1-rc.3` 抬到 `>=0.4.0-alpha.2`（首个随包提供 `std:timer` 的
  DSH 版本），上界仍为 `<0.5.0-0`；更早宿主继续使用旧版本。
- 升级 DSH 时不能只看「有没有报错」：`fiberPhase: pending` 也是服务键断层的信号，先跑
  `plugin_manager list_plugins` 与两个契约门，再查迁移指南。

## 追加（2027-01-01）：0.4.0-rc.2 复核

- 内核升到 `0.4.0-rc.2`（外壳 `2.0.32-next`，仍为 cordis 4.3.0 / timer 1.4.0 / schemastery 3.21.0 / React 19.3.1）：
  0.7.6 的代码与声明无需改动，`engines.dsh = >=0.4.0-alpha.2 <0.5.0-0` 直接覆盖。用真 cordis 4.3.0 + timer 1.4.0
  挂实际 `lib/host/index.js`：`inject=['timer']` 的 apply 不调用；`['std:timer']` 调用且无异常。
- 客户端再补一条门禁（271 → 272）：必须按 `['remote:' + service, 'remote.' + service]` 的顺序查找，防止回退到旧 `.` 键优先。
- 0.4.0-rc.2 对账：`verify:typert` 5 端点、`verify:remote` 7/7、fold-parity 数值不变、`npm test` 272/272、
  `check-docs` 30 篇、产物审计 PASS → `dsh.verifiedAgainst` 抬到 `0.4.0-rc.2`，发 `0.7.7`（纯基线补丁）。

## 日期

2026-12-27（0.7.6）
