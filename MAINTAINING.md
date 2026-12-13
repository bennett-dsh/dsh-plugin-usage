# 维护者手册

本文件是**公开的维护者作业规则**：发版、宿主升级对账、安装硬规矩、文档分层与诊断入口。面向未来的计划、决策过程、本机环境在 `docs-private/`（只有入口 README 入库）。

## 仓库与发布渠道

| 渠道 | 位置 | 说明 |
| --- | --- | --- |
| 仓库 | `github.com/bennett-dsh/dsh-plugin-usage` | 主干 `main`；功能分支 + PR |
| npm | `dsh-plugin-usage` | 包名与仓库名一致；`dsh plugin add dsh-plugin-usage` |
| 插件市场 | 上游目录条目 | 描述/版本更新走上游 PR，需批准 |
| Release | GitHub Releases | `.github/workflows/release.yml` 在 `v*` tag 上校验版本、构建测试、建 Release |

`release.yml` **不发布 npm**。npm 发布由 `publish.yml` 负责：它走 **Trusted Publishing (OIDC)**，不需要 npm token、不需要 OTP。信任关系已于 2026-11-19 在 npmjs 的包设置里建好并验为 `Valid`：

| 字段 | 值 |
| --- | --- |
| Provider | GitHub Actions |
| Organization or user | `bennett-dsh` |
| Repository | `dsh-plugin-usage` |
| Workflow filename | `publish.yml`（只写文件名，没有路径） |
| Environment name | 留空 |
| Allowed actions | `npm publish` + `npm stage publish` |

`publish.yml` 的两种触发都可用：建 GitHub Release（`release: published`）或手动 `workflow_dispatch`。**用 token 建出来的 Release 不会触发它**（GitHub 不让 `GITHUB_TOKEN` 产生的事件再触发 workflow），所以要么用 `gh release create` / 网页建 Release，要么直接 dispatch。手动 `npm publish --registry=https://registry.npmjs.org/ --access public` 依然可行（需要本机 `npm login` + 浏览器 2FA），作为 CI 不可用时的退路。

## 日常验证

```sh
npm ci
npm run build
npm test                 # 五层：单测 + 构建产物门 + 文档链接 + 产物审计
node tools/audit-tarball.mjs  # 只跑产物审计（已包含在 npm test 里，约 4 s）
npm run verify:typert    # 官方 loader 校验 typert 贡献（5 端点）
npm run verify:remote    # 真实 cordis + typert 注册表（7/7）
npm run check:docs       # 只跑文档链接
```

CI（`.github/workflows/ci.yml`）在 Node 22/24 上跑 install → build → test → bundle id 契约 → tarball 内容检查 → **产物审计**（`tools/audit-tarball.mjs`：语法、裸导入白名单、宿主入口可 import、客户端自登记、patch 行、exports 路径；`publish.yml` 在 `npm publish` 前也跑同一条，红则不发）。价目/节假表由 `prices.yml` 每周重生成，只有**事实**变化（价格、日期）才动手 —— `capturedAt` / `fetchedAt` / `coverage.basis` 这类每次都变的 provenance 用 `git diff -I` 排除，否则每个安静的周一都会提一个只有时间戳的 PR。

`prices.yml` 的最后一步会尝试开 PR。**这个仓库目前不允许 GitHub Actions 创建 PR**（`bennett-dsh/*` 下当前账号只有写权限、没有 admin，改不了那个设置），所以它退化成：分支推上去 + run 判绿 + job summary 里给「开 PR 的链接」。看到那条 `##[warning]could not open the PR automatically` 就点链接手动开 PR —— 数据不会自己进 `main`。管理员在 Settings → Actions → General 打开「Allow GitHub Actions to create and approve pull requests」之后，这条路径自动恢复成自动开 PR，不用改文件。

价目表现在有两条来路，改抓取逻辑时两边一起改：`scripts/gen-prices.mjs`（发布用的内置表）与 `src/host/reference-refresh.js`（用户点「拉取最新定价」时的运行时拉取）。解析与校验只有一份，在 `src/host/reference-parse.js`；新增/改动页面解析规则就改它，两边自动同口径。运行时那次拉取**同时**抓节假年历（`holiday-cn`），两者一起换、一起落在 `<DSH_HOME>/cache/dsh-plugin-usage/reference/table.json`（读取时再跑一遍校验，不合格就当没有）。

折叠记录不存峰谷分桶：分桶是 `record.time` + 日历的派生值。所以换历不需要重扫会话日志，只需 `aggregate.rebuildIndex`（本机 13.8k 条记录约 12 ms）。动 `fold-cache` 的签名或记录形状时记住这条：**别把派生值写进缓存**，否则换历/改判据又会退化成全量重扫。

## 发版步骤

1. 确认 `CHANGELOG.md` 有本版定版段（Added / Changed / Fixed / Tests / Verified）。
2. 改 `package.json` 的 `version`：只有**重大功能更新或重构**才抬次版本号（`0.x` 的 `x`），其余一律只抬补丁号（`z`）；纯文档、纯基线改动同样走补丁版。版本号绑的是**发布**，不是提交 —— 本机 link 安装刷新即可见到改动，`package.json` 留到真正要发那一刻再写。
3. 跑完整验证：`npm test`、两个契约门、`node tools/audit-tarball.mjs`（必须 `RESULT: PASS`）；`docs/testing.md` 的实机清单逐项勾选。
4. 提交并推 `main`；打 annotated tag `vX.Y.Z`（tag 必须等于 `package.json` 版本）。
5. 推 tag → `release.yml` 建 GitHub Release（正文取 CHANGELOG 对应段）。
6. **经批准后**发布 npm：Release 建好后 `publish.yml` 会走 OIDC 自动发（也可手动 `gh workflow run publish.yml`）；核对 `dist-tags.latest` 与 tarball 内容。若版本已存在，它会停在 `You cannot publish over the previously published versions` —— 预期行为，说明认证通过、只是不能重复发。手工退路：`npm publish --registry=https://registry.npmjs.org/ --access public`（需 `npm login` + 浏览器 2FA）。
7. 市场条目按需更新（描述前缀、版本、截图）；对外动作逐项批准。

发版后回写 `docs/experience/` 与私有 `release/X.Y.Z-checklist.md` 的结论；不要把本机路径带进公开文档。

## 宿主基线升级

DSH 升级后，按顺序做，不要先改代码：

1. `npm run verify:typert` → 应仍是 5 端点 OK；
2. `npm run verify:remote` → 应仍是 7/7；
3. `node scripts/fold-parity-fixture.mjs` → 重录 `tests/fixtures/token-usage-parity.json`；数值必须与旧 fixture 一致，只有 `provenance.version` / `recordedAt` 变化；**不要手改数字**；
4. 跑 `npm test`；若有失败，先判断是契约变化还是环境（沙箱 spawn EPERM 不是代码问题）；
5. 更新 `package.json` 的 `dsh.verifiedAgainst` 与 README / docs 的基线；`engines.dsh` 只在确实缩小支持范围时才收窄，且**上界一律写成 `x.y.z-0`**（写成正式版号会放行预发布、拒掉正式版，见 [经验 12](docs/experience/12-上界放行预发布却拒正式版.md)）；
6. 在 `docs/experience/` 记录本次对账结论（版本、结果、差异）。

## 安装与升级的硬规矩

用官方插件管理器装（`plugin_manager install_bundle` + `file:` tarball）。pnpm 对**同版本号、同路径**的 `file:` 依赖有坑（实测 2026-10-31，pnpm 11.7/11.28）：

| 尝试 | 结果 |
| --- | --- |
| 同版本、换掉 tarball 内容后再 `install_bundle` | `ambiguous-install`：只有清理没有新增 |
| `pnpm install --force` | `Already up to date`，仍装旧内容 |
| 删掉 `node_modules/<pkg>` 再 `pnpm install` | 依旧 `Already up to date`，目录不会恢复 |

唯一稳的路径：**升版本号 → `install_bundle` → 重启**。不要为同版本重装写脚本兜底。

> ⚠️ 不要在 DSH 运行时手工覆盖 `node_modules/<pkg>`：2026-10-31 02:00 实测，tarball 铺进运行中的 profile 后约 0.8 秒宿主以 `0xC0000005` 退出。先退出 DSH，或走管理器 + 重启。
>
> 开发期用 junction / `link:` 安装时，`npm run build` 会重写 `lib/`，而运行中的宿主正在读它；构建避开长时间任务。

装完必须核对产物：读 `package.json` 版本、`grep` 本次新增标识；客户端改动刷新页面，宿主半改动重启应用。管理器回 `applied` 不等于改动已生效。

## 文档分层

| 层 | 位置 | 入库 | 读者 |
| --- | --- | --- | --- |
| 公开 | `README.md` / `README.en.md` / `docs/` | ✅ | 使用者、贡献者 |
| 维护者 | 本文件 | ✅ | 维护者 |
| 私有 | `docs-private/` | 仅入口 README | 维护者（计划、决策、本机环境） |

规则：公开文档只记已发生的事实；计划、未定稿取舍、本机信息留私有，结论稳定后按 `docs-private/README.md` 的升级路径提升。改文档后跑 `npm run check:docs`。

## 诊断面

页面与日志之外，插件把「为什么是这个结果」放在数据里，排查时先看这些：

- `usage/query` 响应的 `channel`：实际走了 `remote` 还是 `fetch`，以及原因；
- `backfill`：`status` / `done` / `total`（面板加载态的依据）；
- `scan`：最近一轮扫描的会话数、缓存命中数、耗时；
- `<DSH_HOME>/cache/dsh-plugin-usage/last-pass.json`：同一份扫描摘要落盘；
- `<DSH_HOME>/logs/`：`host.kernel.usage-host` 的日志行（插件 logger 不总是落到桌面日志）。

不要为了排查顺手改 `node_modules` 或删缓存目录以外的内容；缓存目录可以整目录删除重算。
