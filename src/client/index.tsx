/**
 * dsh-plugin-memory-3t 客户端 bundle（v0.5 新增；v0.7.1 迁移到 DSH 0.1.7 设置模型；
 * v0.11.0 从设置页迁到会话视图）。
 *
 * 通过 package.json `dsh.client` 声明 + `exports["./client"]` 被 web shell 发现，
 * 加载为浏览器 cordis 客户端插件（built by tsdown，`window.__ModuleLoader__.load`
 * 工厂产物；externals 仅 react / react/jsx-runtime，其余全部内联）。
 *
 * 贡献（v0.11.0 起为单一会话视图）：
 * - `conversation.view`：会话头部 View 标签栏里的「记忆」页（id `dev-memory`）。
 *   左栏 = 插件参数（原 `settings.section`【设置 → 记忆管理】页的完整表单原样迁入），
 *   右栏 = 记忆库面板（库状态 / 诊断 / 检索，消费 /dev-memory/api/*）。
 *
 * v0.11.0 变更：**移除 `settings.section` 注册**——记忆库随会话工作区变化，
 * 参数与库状态是同一件事的两个面，设置页只能跳转外部面板查看，割裂且多一次跳转。
 * 参数编辑面因此只剩会话视图一处（不再有第二个入口，避免参数两处可见）。
 *
 * 数据面（0.1.7）：`ctx.configForms.get(DEV_MEMORY_ENTRY_ID)` 读写宿主 profile 条目
 * `dsh-plugin-memory-3t` 的 volatile 字段。视图本身**无条件注册**（面板与参数无关，
 * 参数表单不可用时 DevMemoryForm 自己给出 unavailable 说明），不再用 `whileServed`——
 * 会话视图是常驻入口，让它因为"设置服务未就绪"整块消失反而更糟。
 */

import type { ComponentType } from 'react'

import { DEV_MEMORY_ENTRY_ID, DEV_MEMORY_SETTINGS_NS } from '../shared.ts'
import { DevMemoryView } from './view.tsx'
import { en, zh } from './locales.ts'
import type { LocaleKey } from './locales.ts'
import type { BrowserPluginContext } from './contract.ts'

/** 本客户端插件的完整 id（与包名一致，用于 dsh.client 发现与 __ModuleLoader__ id）。 */
const PLUGIN_ID = 'dsh-plugin-memory-3t'
/** 会话视图的 entry id（View 标签栏的单元格键；避开宿主自带的 chat/trajectory/context/stats 等）。 */
const VIEW_ID = 'dev-memory'
/** View 标签栏顺序：排在宿主自带视图（chat 0 / trajectory 10 / context 20 / git-panel 30 / fleet 30 / stats 40）之后。 */
const VIEW_ORDER = 45

export const name = PLUGIN_ID

/** 依赖的客户端服务（`configForms` 提供宿主条目表单读写）。 */
export const inject = ['slots', 'locale', 'configForms']

export function apply(ctx: BrowserPluginContext): void {
  const NS = DEV_MEMORY_SETTINGS_NS
  const t = ctx.locale.bind(NS) as (key: LocaleKey) => string

  ctx.effect(() => ctx.locale.register(NS, { zh, en }), `${PLUGIN_ID}: dictionaries`)

  // 宿主条目 id（profile cordis.patch.yml 的 `id:`）同时就是表单的命名空间。
  const form = ctx.configForms.get<Record<string, unknown>>(DEV_MEMORY_ENTRY_ID)

  // 会话视图 = 参数 + 面板的唯一界面入口（原 settings.section 设置页已于 v0.11.0 迁入此处）
  ctx.effect(
    () =>
      ctx.slots.inject('conversation.view', () =>
        ctx.slots.register(
          {
            name: 'conversation.view',
            id: VIEW_ID,
            order: VIEW_ORDER,
            label: () => t('viewTitle'),
          },
          (() => <DevMemoryView t={t} form={form} />) as ComponentType<Record<string, never>>,
        ),
      ),
    `${PLUGIN_ID}: conversation view`,
  )
}
