/**
 * 记忆库合并（v0.12.0 `src/unify.ts`）回归。
 *
 * 覆盖三条合并规则与两个边界：
 * 1. L1 按日期文件合并行、逐行去重（同一天两个工作区问过同一句话只留一行）；
 * 2. L3 同 id 内容相同 → 跳过；不同 → 改名 `<id>--<slug>.md` 且改写 frontmatter 的 id；
 * 3. L2 同路径内容相同 → 跳过；不同 → 改名 `<name>--<slug>.md` 保留两份；
 * 4. 预演（apply=false）不写盘，且报告里的增量与落盘一致；
 * 5. 重复执行幂等（第二次增量全 0）。
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { mergeLibraries } from '../dist/unify.js'

/** 造一个最小记忆库（可选 L1/L2/L3/meta 内容）。 */
async function makeLib(root, { l1 = {}, l2 = {}, l3 = {}, meta = null } = {}) {
  await mkdir(join(root, 'runtime'), { recursive: true })
  await mkdir(join(root, 'docs'), { recursive: true })
  await mkdir(join(root, 'spaces'), { recursive: true })
  for (const [day, lines] of Object.entries(l1)) {
    await writeFile(join(root, 'runtime', `${day}.md`), lines.join('\n') + '\n', 'utf8')
  }
  for (const [rel, body] of Object.entries(l2)) {
    const abs = join(root, 'docs', rel)
    await mkdir(join(abs, '..'), { recursive: true })
    await writeFile(abs, body, 'utf8')
  }
  for (const [id, entry] of Object.entries(l3)) {
    await writeFile(join(root, 'spaces', `${id}.md`), entry, 'utf8')
  }
  if (meta !== null) await writeFile(join(root, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
}

const entry = (id, body) =>
  ['---', `id: "${id}"`, 'kind: "context"', 'created: "2026-01-01T00:00:00.000Z"', 'updated: "2026-01-01T00:00:00.000Z"', 'salience: 0.5', 'accesses: 0', 'tags: []', 'links: []', '---', body, ''].join('\n')

test('unify: 预演不写盘，落盘按规则合并（L1 去重 / L3 同 id 改名 / L2 同路径改名）', async () => {
  const base = await mkdtemp(join(tmpdir(), 'dm3t-unify-'))
  const a = join(base, 'ws-a', '.memory')
  const b = join(base, 'ws-b', '.memory')
  const target = join(base, 'global', '.memory')
  try {
    await makeLib(a, {
      l1: { '2026-01-02': ['- user: 共同的话', '- user: A 独有'], '2026-01-01': ['- user: 只有 A 说过'] },
      l2: { 'notes/same.md': 'AAA\n', 'notes/conflict.md': 'A 版本\n' },
      l3: { 'ctx-1': entry('ctx-1', '同一条事实'), 'ctx-2': entry('ctx-2', 'A 的条目') },
      meta: { schemaVersion: 2, createdAt: '2026-01-01T00:00:00.000Z', digest: { lastRunAt: '2026-01-05T00:00:00.000Z', pending: false, retries: 0, lastError: null }, evolve: { lastRunAt: '2026-01-04T00:00:00.000Z', runs: 3 } },
    })
    await makeLib(b, {
      l1: { '2026-01-02': ['- user: 共同的话', '- user: B 独有'] },
      l2: { 'notes/same.md': 'AAA\n', 'notes/conflict.md': 'B 版本\n' },
      l3: { 'ctx-1': entry('ctx-1', '同一条事实'), 'ctx-2': entry('ctx-2', 'B 的条目') },
    })

    // ---- 预演：不写盘 ----
    const dry = await mergeLibraries({ target, sources: [a, b], apply: false })
    assert.equal(dry.applied, false)
    await assert.rejects(readdir(target), /ENOENT/, '预演不得创建目标库')
    // A 有 3 行（01-02 两行 + 01-01 一行）；B 的 01-02 两行里「共同的话」重复 → 只加「B 独有」
    assert.equal(dry.totals.l1LinesAdded, 4, '预演应算出 4 行计划增量')

    // ---- 落盘 ----
    const done = await mergeLibraries({ target, sources: [a, b], apply: true })
    assert.equal(done.applied, true)
    assert.equal(done.totals.l1LinesAdded, dry.totals.l1LinesAdded, '预演与落盘计划一致')
    assert.equal(done.totals.l1LinesDeduped, 1, '同一天重复的一行应被去重')

    // L1：2026-01-02 两库内容合并且去重
    const day2 = (await readFile(join(target, 'runtime', '2026-01-02.md'), 'utf8')).trim().split('\n')
    assert.deepEqual(day2, ['- user: 共同的话', '- user: A 独有', '- user: B 独有'])
    const day1 = (await readFile(join(target, 'runtime', '2026-01-01.md'), 'utf8')).trim()
    assert.equal(day1, '- user: 只有 A 说过')

    // L3：同内容跳过；同 id 不同内容 → 改名且改写 id
    const spaces = (await readdir(join(target, 'spaces'))).sort()
    assert.deepEqual(spaces, ['ctx-1.md', 'ctx-2--ws-b.md', 'ctx-2.md'])
    const renamed = await readFile(join(target, 'spaces', 'ctx-2--ws-b.md'), 'utf8')
    assert.match(renamed, /^id: "ctx-2--ws-b"$/m, '改名后的条目必须改写 frontmatter id')
    assert.ok(!renamed.includes('id: "ctx-2"'), renamed)
    assert.equal(done.totals.l3Added, 2, '两个不同的 id 各写入一次')
    assert.equal(done.totals.l3Renamed, 1, '冲突的 ctx-2 改名保留')

    // L2：同内容跳过；不同内容改名
    const docs = (await readdir(join(target, 'docs', 'notes'))).sort()
    assert.deepEqual(docs, ['conflict--ws-b.md', 'conflict.md', 'same.md'])
    assert.equal((await readFile(join(target, 'docs', 'notes', 'same.md'), 'utf8')).trim(), 'AAA')
    assert.equal((await readFile(join(target, 'docs', 'notes', 'conflict.md'), 'utf8')).trim(), 'A 版本')
    assert.equal((await readFile(join(target, 'docs', 'notes', 'conflict--ws-b.md'), 'utf8')).trim(), 'B 版本')

    // 主库的 digest / evolve 状态被搬到目标 meta（避免合并后立刻重跑）
    const meta = JSON.parse(await readFile(join(target, 'meta.json'), 'utf8'))
    assert.equal(meta.digest.lastRunAt, '2026-01-05T00:00:00.000Z')
    assert.equal(meta.evolve.runs, 3)

    // ---- 幂等：再跑一次不应再有任何增量 ----
    const again = await mergeLibraries({ target, sources: [a, b], apply: true })
    assert.equal(again.totals.l1LinesAdded, 0, '重复合并不得重复追加 L1')
    assert.equal(again.totals.l3Added, 0)
    assert.equal(again.totals.l3Renamed, 0)
    assert.equal(again.totals.l2Renamed, 0)
    assert.equal(again.counts.l3, 3, '三层计数保持稳定')
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('unify: 单个源库空目录也能合并（不抛错）', async () => {
  const base = await mkdtemp(join(tmpdir(), 'dm3t-unify-empty-'))
  const empty = join(base, 'ws-empty', '.memory')
  const target = join(base, 'global', '.memory')
  try {
    await makeLib(empty)
    const report = await mergeLibraries({ target, sources: [empty], apply: true })
    assert.equal(report.totals.l1LinesAdded, 0)
    assert.equal(report.counts.l1, 0)
    assert.deepEqual(await readdir(join(target, 'spaces')), [])
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})
