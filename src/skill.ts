/**
 * dev-memory skill 内容加载：读取包内 skills/dev-memory.md。
 *
 * 构建后该文件位于 dist/skill.js 相邻的包根 skills/ 下，
 * `new URL('../skills/dev-memory.md', import.meta.url)` 始终指向包根。
 */

import { readFileSync } from 'node:fs'

let cached: string | null = null

export function loadMemorySkillContent(): string {
  if (cached !== null) return cached
  const url = new URL('../skills/dev-memory.md', import.meta.url)
  cached = readFileSync(url, 'utf8')
  return cached
}

export const MEMORY_SKILL_NAME = 'dev-memory'

/**
 * v0.12.1：DSH 0.2.0-rc.2 起，`skills.get()` 的 `validateDefinition` 要求
 * `source` 与 `provider` 都是字符串；`skills.register()` 只补 `provider` 默认值
 * （'runtime'），不补 `source`——不传就会在加载时报
 * `loaded skill "dev-memory" source must be a string`。
 * `source` 取值与 DSH 内置打包 skill 对齐（'bundled'）。
 */
export const MEMORY_SKILL_SOURCE = 'bundled'

/** 显式声明提供方（与 dsh-cua 等内置插件同一约定），避免依赖 register 的默认值。 */
export const MEMORY_SKILL_PROVIDER = 'dsh-plugin-memory-3t'

export const MEMORY_SKILL_DESCRIPTION =
  '三层长期记忆协议：按层读写记忆（L1 会话流水 / L2 知识笔记 / L3 长期事实，库根 <工作区>/.memory/），执行 recall / remember / note / consolidate，低频运维走 devmemory_admin（link / forget / history / diff / restore / diag / seed / evolve）；周演化每周自动跑一轮（v0.10.0 起默认用当前会话大模型提炼与语义判重、失败回退启发式；回放算 hit@5/waste@5、可开阈值 tune、灰区互链与库自检；dry-run 可预览、归档可恢复）；记忆库由 git 管理版本，可回溯；WebUI 面板与参数可在 DSH 设置「记忆管理」页管理（v0.5、v0.7）。'

export const MEMORY_SKILL_WHEN_TO_USE =
  '用户提到旧事/偏好/决策、说"记住/忘掉/整理一下记忆"、需要检索项目历史或会话历史、问"最近学到什么/上周做了什么"、会话收尾沉淀时。'

export const MEMORY_SKILL_INVOCATION = { modelInvocable: true, userInvocable: false } as const