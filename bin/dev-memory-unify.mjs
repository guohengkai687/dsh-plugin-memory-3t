#!/usr/bin/env node
/**
 * dev-memory-unify —— 把多份记忆库合并成一份（v0.12.0 单库架构的迁移 CLI）。
 *
 * 用法：
 *   dev-memory-unify --target <统一库目录> --source <旧库目录> [--source <旧库目录> ...] [--apply] [--archive]
 *
 *   --target <dir>   统一库根（不存在会被创建）
 *   --source <dir>   旧库根，可重复；**第一个视为主库**（沿用它的 digest/evolve 运行状态）
 *   --apply          真正写盘（默认只预演，打印计划）
 *   --archive        合并成功后把旧库改名为 `<旧库>.bak-<时间戳>`（默认不动源库）
 *   --json           以 JSON 输出报告
 *
 * 退出码：0 成功 / 1 运行失败 / 2 用法错误。
 */

import { rename } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { mergeLibraries } from '../dist/unify.js'

const USAGE = `dev-memory-unify —— 记忆库合并（单库架构迁移）

用法：
  dev-memory-unify --target <dir> --source <dir> [--source <dir> ...] [--apply] [--archive]

  --target <dir>   统一库根（会被创建）
  --source <dir>   旧库根（可重复；第一个为主库，沿用其 digest/evolve 状态）
  --apply          真正写盘（默认预演）
  --archive        合并后把旧库改名为 <旧库>.bak-<时间戳>
  --json           JSON 输出

退出码：0 成功 / 1 运行失败 / 2 用法错误。`

/** 解析参数（`--k v` 与 `--k=v` 都支持）。 */
function parseArgs(argv) {
  const options = { target: undefined, sources: [], apply: false, archive: false, json: false, help: false }
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i]
    if (item === undefined) continue
    const [flag, inline] = item.includes('=') ? [item.slice(0, item.indexOf('=')), item.slice(item.indexOf('=') + 1)] : [item, undefined]
    const next = () => {
      if (inline !== undefined) return inline
      const value = argv[i + 1]
      if (value === undefined) return null
      i += 1
      return value
    }
    switch (flag) {
      case '--target': {
        const value = next()
        if (value === null || value.trim() === '') return { ok: false, message: '--target 需要非空路径' }
        options.target = value.trim()
        break
      }
      case '--source': {
        const value = next()
        if (value === null || value.trim() === '') return { ok: false, message: '--source 需要非空路径' }
        options.sources.push(value.trim())
        break
      }
      case '--apply':
        options.apply = true
        break
      case '--archive':
        options.archive = true
        break
      case '--json':
        options.json = true
        break
      case '-h':
      case '--help':
        options.help = true
        break
      default:
        return { ok: false, message: `未知参数：${flag}` }
    }
  }
  return { ok: true, options }
}

async function main(argv) {
  const parsed = parseArgs(argv)
  if (parsed.ok === false) {
    process.stderr.write(`${parsed.message}\n\n${USAGE}\n`)
    return 2
  }
  const options = parsed.options
  if (options.help) {
    process.stdout.write(`${USAGE}\n`)
    return 0
  }
  if (options.target === undefined || options.sources.length === 0) {
    process.stderr.write(`${USAGE}\n`)
    return 2
  }

  const target = resolve(options.target)
  const sources = options.sources.map((source) => resolve(source))
  const missing = sources.filter((source) => !existsSync(source))
  if (missing.length > 0) {
    process.stderr.write(`dev-memory-unify: 源库不存在：${missing.join(', ')}\n`)
    return 1
  }

  const report = await mergeLibraries({ target, sources, apply: options.apply })
  if (options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else {
    const lines = []
    lines.push(`dev-memory-unify：${options.apply ? '已合并' : '预演（未写盘）'}`)
    lines.push(`  统一库：${report.target}`)
    for (const source of report.sources) {
      lines.push(
        `  ← ${source.root}（${source.slug}）` +
          ` L1 ${source.l1.files} 天 / +${source.l1.linesAdded} 行 / 去重 ${source.l1.linesDeduped}` +
          ` · L2 +${source.l2.added}（改名 ${source.l2.renamed}，同内容 ${source.l2.identicalSkipped}）` +
          ` · L3 +${source.l3.added}（改名 ${source.l3.renamed}，同内容 ${source.l3.identicalSkipped}）`,
      )
    }
    lines.push(`  合并后：L1 ${report.counts.l1} 份流水 / L2 ${report.counts.l2} 篇 / L3 ${report.counts.l3} 条`)
    process.stdout.write(`${lines.join('\n')}\n`)
  }

  if (options.apply && options.archive) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    for (const source of sources) {
      const archived = `${source}.bak-${stamp}`
      try {
        await rename(source, archived)
        process.stderr.write(`dev-memory-unify: 旧库已归档 ${source} → ${archived}\n`)
      } catch (error) {
        process.stderr.write(`dev-memory-unify: 归档失败 ${source}: ${error instanceof Error ? error.message : String(error)}\n`)
      }
    }
  } else if (options.apply) {
    process.stderr.write('dev-memory-unify: 源库未改动（需要归档请加 --archive）\n')
  }

  return 0
}

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code
  })
  .catch((error) => {
    process.stderr.write(`dev-memory-unify: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`)
    process.exitCode = 1
  })
