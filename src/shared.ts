/**
 * 服务端与客户端 bundle 共享的纯常量（零依赖，可被浏览器 bundle 内联）。
 */

/** 客户端 i18n 字典命名空间（本插件自有，与宿主设置命名空间无关）。 */
export const DEV_MEMORY_SETTINGS_NS = 'dev-memory'

/**
 * 只读面板路由前缀（v0.3 起由宿主 webServer 提供；v0.11 起会话视图直接消费）。
 *
 * 服务端（`src/webui.ts` 的 `WEB_PANEL_PATH`）与客户端会话视图共用这一份常量，
 * 避免"改了一边忘了另一边"导致视图里面板 404。
 */
export const PANEL_PATH = '/dev-memory'

/**
 * DSH 设置表单的命名空间 = profile 条目 id（cordis.patch.yml 的 `id:`）。
 * 服务端 `Config`（volatile 字段）与客户端 `ctx.configForms.get(...)` 都用它。
 */
export const DEV_MEMORY_ENTRY_ID = 'dsh-plugin-memory-3t'

/**
 * 插件版本（必须与 package.json 的 `version` 一致，由 `test/version.test.mjs` 断言）。
 *
 * 用途：`apply` 启动时打一行自报日志。DSH 的 loader 按 URL 缓存 ESM 模块，
 * **重装插件但不重启 dsh 进程时，运行中的仍是旧模块**（新文件在磁盘上，进程里是旧的）——
 * 有这行日志才能一眼看出当前跑的到底是哪份代码。
 */
export const PLUGIN_VERSION = '0.12.0'

// ------------------------------------------------------------ 三层占比（v0.11.2）

/** 三层条目计数（与 `store.status().counts` 同形）。 */
export interface LayerCounts {
  l1: number
  l2: number
  l3: number
}

/** 层 id（服务端检索参数与客户端展示共用）。 */
export type LayerName = 'l1' | 'l2' | 'l3'

/** 单层占比：条数 + 四舍五入后的百分比整数。 */
export interface LayerShare {
  layer: LayerName
  count: number
  percent: number
}

export interface LayerBreakdown {
  total: number
  shares: LayerShare[]
}

/**
 * 把三层计数折算成"数量 + 占比"（会话视图右栏的图标条即用它）。
 *
 * 放在 shared 里而不是组件里，是因为它是纯计算：服务端产物（`dist/shared.js`）
 * 与浏览器 bundle 内联的是**同一份实现**，因此可以直接单测占比取整与空库边界。
 * 负数与非法值一律按 0 处理（面板只读，不做防御性报错）。
 */
export function layerBreakdown(counts: LayerCounts): LayerBreakdown {
  const safe = (value: number): number => (Number.isFinite(value) && value > 0 ? value : 0)
  const l1 = safe(counts.l1)
  const l2 = safe(counts.l2)
  const l3 = safe(counts.l3)
  const total = l1 + l2 + l3
  const percent = (count: number): number => (total <= 0 ? 0 : Math.round((count / total) * 100))
  return {
    total,
    shares: [
      { layer: 'l1', count: l1, percent: percent(l1) },
      { layer: 'l2', count: l2, percent: percent(l2) },
      { layer: 'l3', count: l3, percent: percent(l3) },
    ],
  }
}
