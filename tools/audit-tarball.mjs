#!/usr/bin/env node
// ============================================================================
// 产物审计 —— 校验的是**用户拿到的那个 tarball**，不是仓库里的源码
// ----------------------------------------------------------------------------
// 为什么要有这一步：仓库里的测试跑在 `src/` 上，CI 的 `Pack contents` 只对
// `npm pack --dry-run` 的输出做 grep —— 两者都不打开真正的包。于是下面这一类
// 缺陷可以一路绿灯发出去：shipped 的 `lib/` 是旧的/坏的、宿主入口 import 了
// 包里没声明的包、客户端工厂在真 loader 参数下抛错、patch 行丢了。
//
// 检查项（任何一条不过 → 退出码 1，CI/publish 必须停在它前面）：
//   1. 包身份与版本声明（含「上界必须是 x.y.z-0」那条反直觉的规则）
//   2. lib/*.js 全部通过 `node --check`
//   3. 裸导入只允许 dependencies / peerDependencies / node: / loader 提供的 react
//   4. 宿主入口能 import，并导出 apply + inject（有 Config 时要求是函数）
//   5. 客户端包自登记 id == package.json#name，工厂返回 { apply, inject }
//   6. cordis.patch.yml 里至少有一行 `- id:`
//   7. exports 声明的入口文件都在包里
//
// 用法：
//   node tools/audit-tarball.mjs              # 自己 pack + 解包 + 审计（默认）
//   node tools/audit-tarball.mjs <解包目录>    # 审计已解包的 package 目录
// ============================================================================
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { pathToFileURL, fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const LOG = []
const log = (...parts) => LOG.push(parts.join(' '))
const ok = (message) => log('ok  ', message)
let failures = 0
const fail = (message) => {
  failures += 1
  log('FAIL', message)
}

/** 跑一条外部命令；失败时把 stderr 第一行抛出来，别让调用方自己猜。 */
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options })
  if (result.error) throw new Error(command + ' failed to start: ' + result.error.message)
  return result
}

/** pack 出 tarball 并用系统 tar 解包；返回 { pkgDir, tempRoot }。 */
function packAndExtract() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-audit-'))
  const pack = run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['pack', '--pack-destination', tempRoot], {
    cwd: ROOT,
    shell: process.platform === 'win32',
  })
  if (pack.status !== 0) throw new Error('npm pack failed:\n' + (pack.stderr || pack.stdout))
  const tgz = fs.readdirSync(tempRoot).find((name) => name.endsWith('.tgz'))
  if (!tgz) throw new Error('npm pack produced no tarball in ' + tempRoot)
  const unpacked = path.join(tempRoot, 'unpacked')
  fs.mkdirSync(unpacked)
  const tar = run('tar', ['-xzf', path.join(tempRoot, tgz), '-C', unpacked])
  if (tar.status !== 0) throw new Error('tar failed:\n' + (tar.stderr || tar.stdout))
  return { pkgDir: path.join(unpacked, 'package'), tempRoot }
}

const [argument] = process.argv.slice(2)
const { pkgDir, tempRoot } = argument
  ? { pkgDir: path.resolve(argument), tempRoot: null }
  : packAndExtract()

try {
  const manifest = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'))
  log('package        ', manifest.name + '@' + manifest.version)
  log('engines.dsh    ', manifest.engines && manifest.engines.dsh)
  log('verifiedAgainst', manifest.dsh && manifest.dsh.verifiedAgainst)

  // ---- 1. 声明 ------------------------------------------------------------
  if (typeof manifest.name === 'string' && manifest.name.length > 0) ok('name is set')
  else fail('package.json has no name')

  const range = String((manifest.engines && manifest.engines.dsh) || '')
  const ceiling = /<\s*(\S+)$/.exec(range)
  if (ceiling && /^\d+\.\d+\.\d+-0$/.test(ceiling[1])) ok('engines.dsh ceiling is a -0 boundary (' + ceiling[1] + ')')
  else fail('engines.dsh ceiling is not a x.y.z-0 boundary: ' + (ceiling ? ceiling[1] : range))

  const verified = manifest.dsh && manifest.dsh.verifiedAgainst
  if (typeof verified === 'string' && /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(verified)) ok('verifiedAgainst names one build')
  else fail('verifiedAgainst is not a concrete version: ' + verified)

  // ---- 2. 语法 ------------------------------------------------------------
  const libFiles = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.js')) libFiles.push(full)
    }
  }
  walk(path.join(pkgDir, 'lib'))
  let broken = 0
  for (const file of libFiles) {
    const checked = run(process.execPath, ['--check', file])
    if (checked.status !== 0) {
      broken += 1
      log('  syntax error', path.relative(pkgDir, file), (checked.stderr || '').split('\n')[0])
    }
  }
  if (broken === 0) ok(libFiles.length + ' lib/*.js files pass node --check')
  else fail(broken + ' lib/*.js files fail node --check')

  // ---- 3. 裸导入白名单 ----------------------------------------------------
  // 注释里的 `from "…"` 也是散文（踩过：'today ± 1'、'页面改版了'），所以按
  // 「模块标识符的形状」过滤，而不是去剥注释。
  const specifiers = new Set()
  for (const file of libFiles) {
    const text = fs.readFileSync(file, 'utf8')
    // 四种形态都要收：`from 'x'`、`require('x')`、动态 `import('x')`、以及
    // 副作用式的 `import 'x'` —— 最后这种没有 from，第一版漏过它（反向验收抓到）。
    const patterns = [
      /(?:from|require\()\s*['"]([^'"]+)['"]/g,
      /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
      /(?:^|[\n;{}])\s*import\s*['"]([^'"]+)['"]/g,
    ]
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        if (/^[@a-zA-Z0-9._/-]+$/.test(match[1])) specifiers.add(match[1])
      }
    }
  }
  const declared = new Set([
    ...Object.keys(manifest.dependencies || {}),
    ...Object.keys(manifest.peerDependencies || {}),
  ])
  // 浏览器半的框架模块由 loader 提供，不是 npm 依赖。
  const loaderProvided = new Set(['react', 'react-dom', 'react/jsx-runtime', 'react-dom/client'])
  const outside = [...specifiers].filter(
    (name) => !name.startsWith('.') && !name.startsWith('node:') && !declared.has(name) && !loaderProvided.has(name),
  )
  if (outside.length === 0) {
    ok('bare imports stay inside ' + [...declared].join(', ') + ' + node:* + loader-provided react (' + specifiers.size + ' specifiers)')
  } else fail('undeclared bare imports: ' + outside.join(', '))

  // ---- 4. 宿主入口 --------------------------------------------------------
  // 解包后的包没有 node_modules，把仓库里的依赖借给它，才谈得上「能 import」。
  const scopeDir = path.join(pkgDir, 'node_modules', '@deepseek-ai')
  fs.mkdirSync(scopeDir, { recursive: true })
  for (const name of [...declared].filter((item) => item.startsWith('@deepseek-ai/'))) {
    const short = name.slice('@deepseek-ai/'.length)
    const source = path.join(ROOT, 'node_modules', '@deepseek-ai', short)
    const target = path.join(scopeDir, short)
    if (fs.existsSync(source) && !fs.existsSync(target)) {
      fs.symlinkSync(source, target, process.platform === 'win32' ? 'junction' : 'dir')
    }
  }

  const hostEntry = manifest.exports['.']?.default || manifest.main
  // 导入失败时必须变成一条 FAIL，而不是让异常逃出去 —— 否则「包里缺依赖」这种
  // 最典型的坏产物会让审计自己崩掉，退出码还是 1，但证据全丢。
  let host = null
  try {
    const hostModule = await import(pathToFileURL(path.join(pkgDir, hostEntry)).href)
    host = hostModule.default || hostModule
  } catch (error) {
    fail('host entry failed to import: ' + error.message)
  }
  if (host && typeof host.apply === 'function' && 'inject' in host) {
    ok('host entry exposes apply + inject' + (host.Config ? ' + Config' : ''))
  } else if (host) fail('host entry is missing apply/inject')
  if (host && host.Config !== undefined && typeof host.Config !== 'function') fail('Config is not a Schema factory')
  if (host && typeof host.Config === 'function') ok('Config is a schemastery Schema factory')

  // ---- 5. 客户端 ----------------------------------------------------------
  const clientEntry = manifest.exports['./client']?.default
  if (!clientEntry) fail('package.json exports no ./client')
  else {
    const code = fs.readFileSync(path.join(pkgDir, clientEntry), 'utf8')
    const registrations = []
    const react = {
      createElement: () => null,
      Fragment: Symbol('Fragment'),
      createContext: () => ({ Provider: null }),
      useContext: () => undefined,
      useState: () => [undefined, () => {}],
      useEffect: () => {},
      useLayoutEffect: () => {},
      useMemo: (factory) => factory(),
      useRef: () => ({ current: undefined }),
      useCallback: (callback) => callback,
      memo: (factory) => factory,
      forwardRef: (factory) => factory,
      isValidElement: () => false,
      Children: { map: () => [] },
    }
    const requireStub = (id) => {
      if (id === 'react') return react
      if (id === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null, Fragment: Symbol('Fragment') }
      return new Proxy({}, { get: () => () => undefined })
    }
    const windowStub = { __ModuleLoader__: { load: (registration) => registrations.push(registration) } }
    const documentStub = {
      createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
      head: { appendChild() {} },
      querySelector: () => null,
      addEventListener() {},
    }
    // 客户端包是给浏览器 loader 用的 IIFE 形状：给它 window/document 就能跑。
    new Function('window', 'document', 'globalThis', code)(windowStub, documentStub, globalThis)
    if (registrations.length !== 1) fail('client registered ' + registrations.length + ' times, expected 1')
    else if (registrations[0].id !== manifest.name) fail('client loader id ' + registrations[0].id + ' != package name ' + manifest.name)
    else ok('client registers once as ' + registrations[0].id)

    if (registrations.length === 1) {
      try {
        const descriptor = registrations[0].factory(requireStub)
        if (descriptor && typeof descriptor.apply === 'function' && Array.isArray(descriptor.inject)) {
          ok('client factory returns { apply, inject: [' + descriptor.inject.join(', ') + '] }')
        } else fail('client factory returned an unexpected shape')
      } catch (error) {
        fail('client factory threw: ' + error.message)
      }
    }
  }

  // ---- 6. patch 行 --------------------------------------------------------
  const patch = fs.readFileSync(path.join(pkgDir, 'cordis.patch.yml'), 'utf8')
  const rows = [...patch.matchAll(/^\s*-\s*id:\s*(\S+)\s*$/gm)].map((match) => match[1])
  if (rows.length > 0) ok('cordis.patch.yml rows: ' + rows.join(', '))
  else fail('cordis.patch.yml declares no `- id:` row')

  // ---- 7. exports 声明的入口都在包里 -------------------------------------
  const entryFiles = new Set([manifest.main, `${manifest.main}`.replace(/index\.js$/, '')])
  for (const value of Object.values(manifest.exports || {})) {
    if (typeof value === 'string') entryFiles.add(value)
    else if (value && typeof value === 'object') for (const inner of Object.values(value)) if (typeof inner === 'string') entryFiles.add(inner)
  }
  const absent = [...entryFiles]
    .filter((item) => !item.includes('*') && item !== manifest.main?.replace(/index\.js$/, ''))
    .filter((item) => !fs.existsSync(path.join(pkgDir, item)))
  if (absent.length === 0) ok('every literal path in exports/main exists in the package')
  else fail('exports names files that are not shipped: ' + absent.join(', '))

  // ---- 8. README 的链接 ---------------------------------------------------
  // 包里的 README 有两类读者：npmjs 页面（会把相对链接改写到仓库地址）和直接
  // 读 tarball 的人（相对链接只能指向包内文件）。所以不随包发布的文档必须写成
  // 绝对 URL，否则第二类读者撞死链。0.7.3 起这条判红。
  const readme = path.join(pkgDir, 'README.md')
  if (fs.existsSync(readme)) {
    const links = [...fs.readFileSync(readme, 'utf8').matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)]
      .map((match) => match[1])
      .filter((link) => !/^[a-z]+:/i.test(link) && !link.startsWith('#'))
    const missing = [...new Set(links.filter((link) => !fs.existsSync(path.join(pkgDir, link))))]
    if (missing.length === 0) ok('every relative README link resolves inside the package (' + links.length + ' links)')
    else fail('README links to files that are not shipped (use an absolute URL): ' + missing.join(', '))
  }
} catch (error) {
  // 任何一处抛出的异常都要留成证据，而不是静默变成一次「退出码 1、没有输出」。
  fail('audit aborted: ' + (error && error.message ? error.message : String(error)))
} finally {
  if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true })
}

log('')
log(failures === 0 ? 'RESULT: PASS' : 'RESULT: ' + failures + ' failure(s)')
process.stdout.write(LOG.join('\n') + '\n')
process.exit(failures === 0 ? 0 : 1)
