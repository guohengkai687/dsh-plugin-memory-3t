/**
 * 路径工具：库根解析与防逃逸的安全拼接。
 *
 * 所有接受用户/模型路径参数的工具都必须经过 `safeJoin`，
 * 拒绝 `..` 越界与绝对路径，防止写出记忆库根（对齐 OpenViking 的 URI 防护思路）。
 */

import { homedir } from 'node:os'
import { isAbsolute, relative, resolve, sep } from 'node:path'

/**
 * 解析**唯一**记忆库根目录（v0.12.0 单库架构）。
 *
 * 之前（v0.3–v0.11）库根按 `scope` 分区：`workspace` 用会话工作区根作基准（每工作区一库），
 * `user` 用用户主目录作基准。v0.12.0 起不再分区——**所有工作区共用一份记忆**，
 * 基准固定为用户主目录（`~/.memory`），绝对路径原样使用。
 *
 * @param storageDir - 配置值：绝对路径原样使用；相对路径基于 `baseDir` 解析（默认 `.memory`）。
 * @param baseDir - 解析基准目录，默认**用户主目录**。测试/迁移脚本可显式传一个临时目录把库钉住
 *   （生产路径不传，恒为主目录）。
 */
export function resolveRoot(storageDir: string, baseDir: string = homedir()): string {
  return isAbsolute(storageDir) ? storageDir : resolve(baseDir, storageDir)
}

/**
 * 在库根内安全拼接路径；任何逃逸（`..`、绝对路径、符号链接导致的越界由调用方另行把关）都会抛错。
 * @param root - 记忆库根（必须是 resolve 后的绝对路径）。
 * @param segments - 相对根的子路径片段。
 */
export function safeJoin(root: string, ...segments: string[]): string {
  const out = resolve(root, ...segments)
  const rel = relative(root, out)
  if (rel === '') return out
  if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) {
    throw new Error(`path escapes memory root: ${segments.join('/') || '(empty)'}`)
  }
  return out
}

/** 三层目录名与路径。 */
export interface LayerDirs {
  runtime: string
  docs: string
  spaces: string
}

export function layerDirs(root: string): LayerDirs {
  return {
    runtime: safeJoin(root, 'runtime'),
    docs: safeJoin(root, 'docs'),
    spaces: safeJoin(root, 'spaces'),
  }
}

/** L1 流水文件名：YYYY-MM-DD.md（本地日期）。 */
export function runtimeFileName(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}.md`
}
