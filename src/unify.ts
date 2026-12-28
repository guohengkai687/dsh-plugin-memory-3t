/**
 * 记忆库合并（v0.12.0 单库架构的迁移工具）。
 *
 * 背景：v0.3–v0.11 每个工作区一份 `.memory`，长期使用后同一用户名下会散落多份库
 * （本次实测三份：Harness / FlexOne014_master / FlexOne014_master_Singapore）。
 * 单库架构下只需要一份，于是需要一个**幂等、可预演**的合并器：
 *
 * - L1（`runtime/YYYY-MM-DD.md`）：按日期文件合并行，逐行去重（同一天在两个工作区都问过
 *   同一句话时只留一行），保留原有行序；
 * - L2（`docs/**`）：按相对路径合并；同路径内容相同 → 跳过，不同 → 改名
 *   `<name>--<source>.md` 并保留两份（绝不覆盖已有笔记）；
 * - L3（`spaces/**`，含 `archive/`）：按条目 id（文件名）合并；同 id 内容相同 → 跳过，
 *   不同 → 改名 `<id>--<source>.md`；
 * - `audit.jsonl` / `diag/events.jsonl`：行级追加去重；
 * - `index.json` / `vectors/` 是派生物，不合并（打开时按库内文档重建）；
 * - `meta.json`：不复制。目标库首次打开会按**实际文件数**重算 counters，
 *   这里只把主库（第一个 source）的 `digest` / `evolve` 运行状态搬过去，避免合并后
 *   立刻重跑一次 digest / 周演化。
 *
 * 设计约束（与插件其余部分一致）：
 * - **先看后写**：`apply: false` 只出报告（预演），`apply: true` 才落盘；
 * - **幂等**：重复执行不会重复追加（行/条目都按内容去重）；
 * - **不动源库**：归档（改名）由调用方决定（`bin/dev-memory-unify.mjs --archive`）。
 */

import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, dirname, extname, join, relative } from 'node:path'

import { parseFrontmatter } from './frontmatter.js'
import { PLUGIN_VERSION } from './shared.js'

/** 单个源库的合并统计。 */
export interface UnifySourceReport {
  /** 源库根。 */
  root: string
  /** 源库的短名（用于改名后缀）。 */
  slug: string
  l1: { files: number; linesAdded: number; linesDeduped: number }
  l2: { files: number; added: number; identicalSkipped: number; renamed: number }
  l3: { files: number; added: number; identicalSkipped: number; renamed: number }
}

/** 合并报告（预演与落盘同一形状，便于对比）。 */
export interface UnifyReport {
  target: string
  applied: boolean
  sources: UnifySourceReport[]
  totals: { l1Files: number; l1LinesAdded: number; l1LinesDeduped: number; l2Added: number; l2Renamed: number; l3Added: number; l3Renamed: number }
  /** 目标库合并后的三层条目数（落盘后读取；预演时为目标库当前值 + 计划增量）。 */
  counts: { l1: number; l2: number; l3: number }
  /** 主库（第一个 source）的 digest / evolve 运行状态（落盘时写入目标 meta）。 */
  carryOver: { digest: unknown; evolve: unknown } | null
}

/** 合并选项。 */
export interface UnifyOptions {
  /** 目标库根（会被创建）。 */
  target: string
  /** 源库根列表；**第一个视为主库**（沿用它的 digest/evolve 状态）。 */
  sources: string[]
  /** false = 只预演（默认）；true = 真正写盘。 */
  apply?: boolean
}

const nowStamp = (): string => new Date().toISOString().replace(/[:.]/g, '-')

/** 源库短名：目录的上一级名（`D:/x/proj/.memory` → `proj`；`~/.memory` → `home`）。 */
function slugOf(root: string): string {
  const parent = basename(dirname(root))
  if (parent === '' || parent === '.' || parent === '..') return 'root'
  return parent.replace(/[^A-Za-z0-9._-]+/g, '-').toLowerCase()
}

async function listFiles(dir: string, filter: (rel: string) => boolean): Promise<string[]> {
  if (!existsSync(dir)) return []
  const out: string[] = []
  const walk = async (current: string): Promise<void> => {
    const entries = await readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      const abs = join(current, entry.name)
      if (entry.isDirectory()) await walk(abs)
      else if (entry.isFile()) {
        const rel = relative(dir, abs).replace(/\\/g, '/')
        if (filter(rel)) out.push(rel)
      }
    }
  }
  await walk(dir)
  return out.sort()
}

/** 读文件（不存在返回 null）。 */
async function readIfExists(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}

/** 按行拆分（保留内容、丢弃空行）。 */
function lines(text: string): string[] {
  return text.split(/\r?\n/).filter((line) => line.trim() !== '')
}

/** 合并两个 jsonl 文本（行级去重，保序）。 */
function mergeJsonl(target: string, source: string): { text: string; added: number; deduped: number } {
  const seen = new Set(lines(target))
  const out = lines(target)
  let added = 0
  let deduped = 0
  for (const line of lines(source)) {
    if (seen.has(line)) {
      deduped += 1
      continue
    }
    seen.add(line)
    out.push(line)
    added += 1
  }
  return { text: out.join('\n') + (out.length > 0 ? '\n' : ''), added, deduped }
}

/** L3 条目正文（去掉 frontmatter）——判"同一条内容"用它，避免时间戳差异误判。 */
function bodyOf(text: string): string {
  try {
    const parsed = parseFrontmatter(text)
    return parsed.body.trim()
  } catch {
    return text.trim()
  }
}

/** 把条目里的 `id:` 改写为新 id（改名保留两份时需要，否则两个文件会争同一个 id）。 */
function rewriteId(text: string, nextId: string): string {
  return text.replace(/^id:\s*"?[^"\n]+"?\s*$/m, `id: "${nextId}"`)
}

/**
 * 合并多个源库到目标库。
 *
 * @param options - 目标库、源库列表、是否落盘。
 * @returns 合并报告（预演与落盘同形）。
 */
export async function mergeLibraries(options: UnifyOptions): Promise<UnifyReport> {
  const apply = options.apply === true
  const target = options.target
  const sources = options.sources
  const reports: UnifySourceReport[] = []
  const totals = { l1Files: 0, l1LinesAdded: 0, l1LinesDeduped: 0, l2Added: 0, l2Renamed: 0, l3Added: 0, l3Renamed: 0 }

  if (apply) {
    await mkdir(join(target, 'runtime'), { recursive: true })
    await mkdir(join(target, 'docs'), { recursive: true })
    await mkdir(join(target, 'spaces'), { recursive: true })
    await mkdir(join(target, 'diag'), { recursive: true })
  }

  // 目标库现有的 L1 行（用于去重）与已有条目集合
  const l1Cache = new Map<string, Set<string>>()
  const countTarget = async (dir: string): Promise<number> => (await listFiles(dir, (rel) => extname(rel) === '.md')).length
  const targetHas = (abs: string): boolean => existsSync(abs)

  // 主库的 digest / evolve 状态（只从第一个 source 读）
  let carryOver: { digest: unknown; evolve: unknown } | null = null
  if (sources.length > 0) {
    const primaryMeta = await readIfExists(join(sources[0]!, 'meta.json'))
    if (primaryMeta !== null) {
      try {
        const parsed = JSON.parse(primaryMeta) as { digest?: unknown; evolve?: unknown }
        carryOver = { digest: parsed.digest ?? null, evolve: parsed.evolve ?? null }
      } catch {
        carryOver = null
      }
    }
  }

  for (const root of sources) {
    const slug = slugOf(root)
    const report: UnifySourceReport = {
      root,
      slug,
      l1: { files: 0, linesAdded: 0, linesDeduped: 0 },
      l2: { files: 0, added: 0, identicalSkipped: 0, renamed: 0 },
      l3: { files: 0, added: 0, identicalSkipped: 0, renamed: 0 },
    }

    // ---- L1：按日期文件合并行 ----
    for (const rel of await listFiles(join(root, 'runtime'), (r) => extname(r) === '.md')) {
      report.l1.files += 1
      totals.l1Files += 1
      const sourceText = (await readIfExists(join(root, 'runtime', rel))) ?? ''
      const targetPath = join(target, 'runtime', rel)
      const existing = (await readIfExists(targetPath)) ?? ''
      let seen = l1Cache.get(rel)
      if (seen === undefined) {
        seen = new Set(lines(existing))
        l1Cache.set(rel, seen)
      }
      const out: string[] = lines(existing)
      for (const line of lines(sourceText)) {
        if (seen.has(line)) {
          report.l1.linesDeduped += 1
          totals.l1LinesDeduped += 1
          continue
        }
        seen.add(line)
        out.push(line)
        report.l1.linesAdded += 1
        totals.l1LinesAdded += 1
      }
      const text = out.join('\n') + (out.length > 0 ? '\n' : '')
      if (apply && text !== existing) await writeFile(targetPath, text, 'utf8')
    }

    // ---- L2：docs/**（按相对路径；同路径不同内容改名保留） ----
    for (const rel of await listFiles(join(root, 'docs'), (r) => extname(r) === '.md')) {
      report.l2.files += 1
      const sourceText = (await readIfExists(join(root, 'docs', rel))) ?? ''
      const direct = join(target, 'docs', rel)
      if (!targetHas(direct)) {
        if (apply) {
          await mkdir(dirname(direct), { recursive: true })
          await copyFile(join(root, 'docs', rel), direct)
        }
        report.l2.added += 1
        totals.l2Added += 1
        continue
      }
      const existing = (await readIfExists(direct)) ?? ''
      if (existing.trim() === sourceText.trim()) {
        report.l2.identicalSkipped += 1
        continue
      }
      const renamedRel = rel.replace(/\.md$/i, `--${slug}.md`)
      const renamedAbs = join(target, 'docs', renamedRel)
      if (!targetHas(renamedAbs)) {
        if (apply) {
          await mkdir(dirname(renamedAbs), { recursive: true })
          await writeFile(renamedAbs, sourceText, 'utf8')
        }
        report.l2.renamed += 1
        totals.l2Renamed += 1
      } else {
        report.l2.identicalSkipped += 1
      }
    }

    // ---- L3：spaces/**（含 archive/），按文件名（条目 id）合并 ----
    for (const rel of await listFiles(join(root, 'spaces'), (r) => extname(r) === '.md')) {
      report.l3.files += 1
      const sourceText = (await readIfExists(join(root, 'spaces', rel))) ?? ''
      const direct = join(target, 'spaces', rel)
      if (!targetHas(direct)) {
        if (apply) {
          await mkdir(dirname(direct), { recursive: true })
          await copyFile(join(root, 'spaces', rel), direct)
        }
        report.l3.added += 1
        totals.l3Added += 1
        continue
      }
      const existing = (await readIfExists(direct)) ?? ''
      if (bodyOf(existing) === bodyOf(sourceText)) {
        report.l3.identicalSkipped += 1
        continue
      }
      const id = basename(rel).replace(/\.md$/i, '')
      const nextId = `${id}--${slug}`
      const renamedAbs = join(target, 'spaces', rel.replace(/\.md$/i, `--${slug}.md`))
      if (!targetHas(renamedAbs)) {
        if (apply) {
          await mkdir(dirname(renamedAbs), { recursive: true })
          await writeFile(renamedAbs, rewriteId(sourceText, nextId), 'utf8')
        }
        report.l3.renamed += 1
        totals.l3Renamed += 1
      } else {
        report.l3.identicalSkipped += 1
      }
    }

    // ---- audit / diag：行级合并 ----
    for (const rel of ['audit.jsonl', join('diag', 'events.jsonl')]) {
      const sourceText = await readIfExists(join(root, rel))
      if (sourceText === null) continue
      const targetPath = join(target, rel)
      const existing = (await readIfExists(targetPath)) ?? ''
      const merged = mergeJsonl(existing, sourceText)
      if (apply && merged.text !== existing) {
        await mkdir(dirname(targetPath), { recursive: true })
        await writeFile(targetPath, merged.text, 'utf8')
      }
    }

    // ---- .gitignore：目标缺失时从源库复制（保持忽略规则一致） ----
    if (!targetHas(join(target, '.gitignore'))) {
      const ignore = await readIfExists(join(root, '.gitignore'))
      if (ignore !== null && apply) await writeFile(join(target, '.gitignore'), ignore, 'utf8')
    }

    reports.push(report)
  }

  // ---- meta 的 digest / evolve 状态搬运（避免合并后立刻重跑） ----
  if (apply && carryOver !== null) {
    const metaPath = join(target, 'meta.json')
    const existing = await readIfExists(metaPath)
    if (existing === null) {
      // 目标库还没打开过：先落一个最小 meta，打开时 store 会补齐 counters/lastOpen
      const now = new Date().toISOString()
      const meta = {
        schemaVersion: 2,
        createdAt: now,
        updatedAt: now,
        pluginVersion: PLUGIN_VERSION,
        identity: { storageDir: basename(target) },
        lastOpen: { at: now, root: target, platform: process.platform, node: process.versions.node },
        digest: carryOver.digest ?? { lastRunAt: null, pending: false, retries: 0, lastError: null },
        counters: {},
        ...(carryOver.evolve === null || carryOver.evolve === undefined ? {} : { evolve: carryOver.evolve }),
      }
      await writeFile(metaPath, JSON.stringify(meta, null, 2), { mode: 0o600 })
    }
  }

  return {
    target,
    applied: apply,
    sources: reports,
    totals,
    counts: {
      l1: await countTarget(join(target, 'runtime')),
      l2: await countTarget(join(target, 'docs')),
      l3: await countTarget(join(target, 'spaces')),
    },
    carryOver,
  }
}

/** 归档时间戳（供 CLI 给源库改名）。 */
export function archiveStamp(date: Date = new Date()): string {
  return nowStamp() + '-' + String(date.getTime())
}
