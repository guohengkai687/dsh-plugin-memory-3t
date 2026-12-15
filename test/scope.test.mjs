/**
 * 单库架构的库根解析测试（v0.12.0 重写；原 v0.3 的 scope:workspace / scope:user 用例）。
 *
 * 断言四件事：
 * 1. 生产路径（不传 baseDir）**恒以用户主目录为基准**——不是进程 cwd，也不是会话工作区；
 * 2. 相对 storageDir 落在 baseDir 下（测试/迁移用它把库钉在临时目录）；
 * 3. 绝对 storageDir 原样使用；
 * 4. `scope` / `workspaceDir` 这些分区字段已被移除：传进来也只是被忽略，库根不再随工作区变化。
 *
 * 独立文件：会临时改写 USERPROFILE/HOME（Windows 上 os.homedir 优先 USERPROFILE），
 * 与其他文件错峰（--test-concurrency=1 顺序执行），finally 恢复环境与临时目录。
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

import { DEFAULT_CONFIG, mergeConfig } from '../dist/config.js'
import { resolveRoot } from '../dist/paths.js'
import { MemoryStore } from '../dist/store.js'

test('单库: 生产路径以用户主目录为基准，与进程 cwd / 工作区无关', async () => {
  const ws = await mkdtemp(join(tmpdir(), 'dm3t-uni-ws-'))
  const fakeHome = await mkdtemp(join(tmpdir(), 'dm3t-uni-home-'))
  const backup = {
    USERPROFILE: process.env.USERPROFILE,
    HOME: process.env.HOME,
    HOMEDRIVE: process.env.HOMEDRIVE,
    HOMEPATH: process.env.HOMEPATH,
  }
  const cwd = process.cwd()
  try {
    process.chdir(ws)
    process.env.USERPROFILE = fakeHome
    process.env.HOME = fakeHome
    process.env.HOMEDRIVE = undefined
    process.env.HOMEPATH = undefined

    // 生产构造：不带 baseDir
    const store = new MemoryStore({ ...DEFAULT_CONFIG, vcs: { ...DEFAULT_CONFIG.vcs, enabled: false } })
    assert.equal(store.root, join(fakeHome, '.memory'), '库根应落在用户主目录，而不是进程 cwd')
    assert.notEqual(store.root, join(ws, '.memory'), '不得再按工作区建库')
    await store.init()
    await access(join(store.root, 'spaces'))

    // 工作区 .gitignore 不再被维护（v0.3 的 AC3 行为已移除）
    await assert.rejects(access(join(ws, '.gitignore')), /ENOENT/)

    // 换一个"工作区"（改 cwd）不会换库
    const other = await mkdtemp(join(tmpdir(), 'dm3t-uni-ws2-'))
    try {
      process.chdir(other)
      const again = new MemoryStore({ ...DEFAULT_CONFIG, vcs: { ...DEFAULT_CONFIG.vcs, enabled: false } })
      assert.equal(again.root, store.root, '不同工作区必须指向同一个库')
    } finally {
      process.chdir(ws)
      await rm(other, { recursive: true, force: true })
    }
  } finally {
    for (const [key, value] of Object.entries(backup)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    process.chdir(cwd)
    await new Promise((r) => setTimeout(r, 80))
    await rm(ws, { recursive: true, force: true })
    await rm(fakeHome, { recursive: true, force: true })
  }
})

test('单库: 相对 storageDir 落在 baseDir 下，绝对路径原样', async () => {
  const base = await mkdtemp(join(tmpdir(), 'dm3t-uni-base-'))
  const absolute = await mkdtemp(join(tmpdir(), 'dm3t-uni-abs-'))
  try {
    const store = new MemoryStore(
      { ...DEFAULT_CONFIG, storageDir: '.memory', vcs: { ...DEFAULT_CONFIG.vcs, enabled: false } },
      { baseDir: base },
    )
    assert.equal(store.root, join(base, '.memory'))
    await store.init()
    await access(join(store.root, 'spaces'))

    const named = new MemoryStore(
      { ...DEFAULT_CONFIG, storageDir: 'mem-alt', vcs: { ...DEFAULT_CONFIG.vcs, enabled: false } },
      { baseDir: base },
    )
    assert.equal(named.root, join(base, 'mem-alt'))

    const pinned = new MemoryStore(
      { ...DEFAULT_CONFIG, storageDir: absolute, vcs: { ...DEFAULT_CONFIG.vcs, enabled: false } },
      { baseDir: base },
    )
    assert.equal(pinned.root, absolute, '绝对 storageDir 必须原样使用')

    // 解析函数本身：不传 baseDir = 用户主目录基准
    assert.equal(resolveRoot('.memory'), join(homedir(), '.memory'))
    assert.equal(resolveRoot(absolute), absolute)
  } finally {
    await rm(base, { recursive: true, force: true })
    await rm(absolute, { recursive: true, force: true })
  }
})

test('单库: scope / workspaceDir 已移除——传进来被忽略，库根不受影响', async () => {
  const base = await mkdtemp(join(tmpdir(), 'dm3t-uni-legacy-'))
  try {
    // 旧 profile 里可能还留着这两个字段；mergeConfig 不应报错，且 config 上不再有它们
    const config = mergeConfig({ storageDir: '.memory', scope: 'user', workspaceDir: base })
    assert.equal('scope' in config, false, 'config 上不应再有 scope')
    assert.equal('workspaceDir' in config, false, 'config 上不应再有 workspaceDir')

    const store = new MemoryStore({ ...config, vcs: { ...DEFAULT_CONFIG.vcs, enabled: false } }, { baseDir: base })
    assert.equal(store.root, join(base, '.memory'), '旧字段不得改变库根')

    // 库真的落在 base 下，不留任何"工作区库"痕迹
    await store.init()
    const meta = JSON.parse(await readFile(join(store.root, 'meta.json'), 'utf8'))
    assert.deepEqual(meta.identity, { storageDir: '.memory' }, 'meta.identity 不再带 scope')
    assert.equal(meta.lastOpen.root, store.root)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('单库: 同一库被多次打开仍是同一份（不按工作区派生身份）', async () => {
  const base = await mkdtemp(join(tmpdir(), 'dm3t-uni-identity-'))
  try {
    const config = { ...DEFAULT_CONFIG, vcs: { ...DEFAULT_CONFIG.vcs, enabled: false } }
    const first = new MemoryStore(config, { baseDir: base })
    await first.init()
    await writeFile(join(first.root, 'placeholder.txt'), 'x')
    const second = new MemoryStore(config, { baseDir: base })
    await second.init()
    assert.equal(second.root, first.root)
    const meta1 = JSON.parse(await readFile(join(first.root, 'meta.json'), 'utf8'))
    const meta2 = JSON.parse(await readFile(join(second.root, 'meta.json'), 'utf8'))
    assert.equal(meta2.createdAt, meta1.createdAt, '同一库重复打开必须复用库身份（createdAt 不变）')
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})
