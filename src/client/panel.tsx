/**
 * 会话视图右栏：记忆库面板（只读）。
 *
 * v0.11.0：原「设置 → 记忆管理」页顶部的「打开记忆面板」链接（跳 /dev-memory/ 新标签页）
 * 升级为内嵌面板——同一个只读数据面，直接渲染在会话视图里，不再跳出应用：
 * - 库状态：库根 / 粒度 / 条目计数 / 最近 digest / 版本回溯 / 检索模式；
 * - 诊断：累计与分级计数 + 最近记录；
 * - 检索：跨 L1/L2/L3 的 BM25（或向量融合）检索，只读（服务端 touch:false）。
 *
 * 数据面就是 `src/webui.ts` 注册的宿主只读端点（同源 fetch，零新增后端）：
 * `GET /dev-memory/api/status`、`/api/diag`、`/api/search?q=&layers=`。
 * 端点不可用（webui.enabled=false / 宿主无 webServer）时给出可操作的提示，
 * 并保留「新标签页打开」的兜底入口。
 */

import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { PANEL_PATH, layerBreakdown } from '../shared.ts'
import type { LocaleKey } from './locales.ts'

/** 层 id（与 `src/shared.ts` 的 `LayerName` 同源，服务端检索参数也用它）。 */
type LayerId = 'l1' | 'l2' | 'l3'

const LAYERS: LayerId[] = ['l1', 'l2', 'l3']

/**
 * 三层各自的视觉标识（v0.11.2）。
 * 颜色只用主题 token：L1 原始流水取中性 idle、L2 笔记取品牌主色、L3 事实取成功色，
 * 明/暗主题下都成立（不做 alpha 叠加，避免 token 无法透明化的问题）。
 */
const LAYER_COLOR: Record<LayerId, string> = {
  l1: 'var(--dsw-alias-state-idle-primary)',
  l2: 'var(--dsw-alias-brand-primary)',
  l3: 'var(--dsw-alias-state-success-primary)',
}

function layerLabelKey(layer: LayerId): LocaleKey {
  return layer === 'l1' ? 'layerL1' : layer === 'l2' ? 'layerL2' : 'layerL3'
}

/** 百分比文案：占比取整到 0 但确实有条目时显示「<1%」，避免读成"没有"。 */
function formatPercent(count: number, percent: number): string {
  if (count > 0 && percent === 0) return '<1%'
  return `${percent}%`
}

/** 层图标（内联 SVG，跟随 currentColor；不引外部资源）。 */
function LayerIcon({ layer }: { layer: LayerId }) {
  const common = {
    width: 14,
    height: 14,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  if (layer === 'l1') {
    // L1 流水：多行对话/日志
    return (
      <svg {...common}>
        <path d="M2.5 4h11M2.5 8h8M2.5 12h5" />
      </svg>
    )
  }
  if (layer === 'l2') {
    // L2 笔记：文档 + 折角
    return (
      <svg {...common}>
        <path d="M4 2.5h5l3 3v8H4z" />
        <path d="M9 2.5v3h3" />
      </svg>
    )
  }
  // L3 事实：书签（被记住的结论）
  return (
    <svg {...common}>
      <path d="M4.5 2.5h7v11l-3.5-2.6-3.5 2.6z" />
    </svg>
  )
}

/** 状态端点返回的形状（`MemoryStore.status()` 的子集，只取视图要展示的字段）。 */
interface StatusView {
  ready: boolean
  root: string
  counts: { l1: number; l2: number; l3: number }
  lastDigestAt: string | null
  availability: 'ok' | 'empty' | 'unavailable'
  unavailableReason?: string
  indexStale: boolean
  vcs: { enabled: boolean; ready: boolean; branch: string | null; commits: number }
  embedding: { enabled: boolean; ready: boolean }
  diag: { enabled: boolean; total: number; error: number; unexpected: number; info: number }
}

/** 一条诊断记录。 */
interface DiagEventView {
  level: 'error' | 'unexpected' | 'info'
  origin: string
  tool?: string
  ts: string
  message: string
}

/** `/api/diag` 的 summary 子集。 */
interface DiagView {
  enabled: boolean
  total: number
  error: number
  unexpected: number
  info: number
  usage?: Record<string, number>
  recent?: DiagEventView[]
}

/** 一条检索命中。 */
interface HitView {
  id: string
  score: number
  summary: string
}

/** `/api/search` 的 hits 子集。 */
type SearchView = Record<LayerId, HitView[]>

/** 带 HTTP 状态码的端点错误（404 单独给"路由未注册"的提示）。 */
class EndpointError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`HTTP ${status}`)
    this.status = status
  }
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(PANEL_PATH + path, { headers: { accept: 'application/json' } })
  if (!response.ok) throw new EndpointError(response.status)
  return (await response.json()) as T
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function formatTime(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

const style = {
  panel: { display: 'flex', flexDirection: 'column' as const, gap: 12, padding: '18px 20px 32px', minWidth: 0 },
  head: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' as const },
  titleWrap: { display: 'flex', flexDirection: 'column' as const, gap: 3, minWidth: 0 },
  title: { margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
  subtitle: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.45 },
  actions: { display: 'flex', alignItems: 'center' as const, gap: 8, flex: '0 0 auto' },
  card: {
    display: 'flex', flexDirection: 'column' as const, gap: 10,
    border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 10,
    background: 'var(--dsw-alias-bg-layer-1)', padding: '12px 14px', minWidth: 0,
  },
  cardHead: { display: 'flex', alignItems: 'center' as const, justifyContent: 'space-between', gap: 10 },
  cardTitle: { margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 },
  cellLabel: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)', marginBottom: 3 },
  cellValue: { fontSize: 13, color: 'var(--dsw-alias-label-primary)', wordBreak: 'break-all' as const },
  layerBar: {
    display: 'flex', gap: 2, height: 8, width: '100%', borderRadius: 999,
    overflow: 'hidden', background: 'var(--dsw-alias-bg-layer-2)',
  },
  layerList: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 },
  layerItem: { display: 'flex', alignItems: 'center' as const, gap: 6, minWidth: 0 },
  layerIcon: { display: 'inline-flex', alignItems: 'center' as const, justifyContent: 'center' as const, width: 18, height: 18, flex: '0 0 auto' },
  layerName: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', flex: '0 0 auto' },
  layerCount: { fontSize: 13, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
  layerPct: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)', marginLeft: 'auto' },
  badge: {
    display: 'inline-block', border: '1px solid currentColor', borderRadius: 999,
    padding: '0 8px', fontSize: 11, lineHeight: '17px', whiteSpace: 'nowrap' as const,
  },
  hint: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 },
  error: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)', lineHeight: 1.5 },
  button: {
    appearance: 'none' as const, border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8,
    background: 'transparent', color: 'var(--dsw-alias-label-primary)',
    padding: '4px 12px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
  },
  primaryButton: {
    appearance: 'none' as const, border: 0, borderRadius: 8,
    background: 'var(--dsw-alias-label-primary)', color: 'var(--dsw-alias-bg-layer-1)',
    padding: '5px 14px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
  },
  link: {
    color: 'var(--dsw-alias-brand-primary)', fontSize: 12, textDecoration: 'none',
  },
  searchRow: { display: 'flex', alignItems: 'center' as const, gap: 8, flexWrap: 'wrap' as const },
  input: {
    flex: '1 1 220px', minWidth: 160, background: 'var(--dsw-alias-bg-base)',
    color: 'var(--dsw-alias-label-primary)', border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: 8, padding: '6px 10px', fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box' as const,
  },
  layerRow: { display: 'flex', alignItems: 'center' as const, gap: 10, flexWrap: 'wrap' as const },
  layerLabel: {
    display: 'inline-flex', alignItems: 'center' as const, gap: 4,
    fontSize: 12, color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer',
  },
  check: { width: 14, height: 14, accentColor: 'var(--dsw-alias-brand-primary)', cursor: 'pointer' },
  hits: { display: 'flex', flexDirection: 'column' as const, gap: 8 },
  hit: {
    border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 8,
    background: 'var(--dsw-alias-bg-layer-2)', padding: '8px 10px', minWidth: 0,
  },
  hitMeta: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)', marginBottom: 3, wordBreak: 'break-all' as const },
  hitBody: { fontSize: 13, color: 'var(--dsw-alias-label-primary)', whiteSpace: 'pre-wrap' as const, wordBreak: 'break-word' as const },
  diagEvent: {
    borderTop: '1px solid var(--dsw-alias-border-l1)', paddingTop: 8, marginTop: 2,
    display: 'flex', flexDirection: 'column' as const, gap: 3,
  },
  diagMeta: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)', display: 'flex', alignItems: 'center' as const, gap: 6, flexWrap: 'wrap' as const },
} as const

/** 一枚状态徽标：颜色走主题 token，明/暗主题都成立。 */
function Badge({ tone, label }: { tone: 'ok' | 'warn' | 'error' | 'off'; label: string }) {
  const color =
    tone === 'ok'
      ? 'var(--dsw-alias-state-success-primary)'
      : tone === 'warn'
        ? 'var(--dsw-alias-state-warn-primary)'
        : tone === 'error'
          ? 'var(--dsw-alias-state-error-primary)'
          : 'var(--dsw-alias-state-idle-primary)'
  return <span style={{ ...style.badge, color }}>{label}</span>
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div style={style.cellLabel}>{label}</div>
      <div style={style.cellValue}>{children}</div>
    </div>
  )
}

export interface MemoryPanelProps {
  /** locale bind：key → 当前语言文案。 */
  t: (key: LocaleKey) => string
}

export function MemoryPanel({ t }: MemoryPanelProps) {
  const [status, setStatus] = useState<StatusView | null>(null)
  const [diag, setDiag] = useState<DiagView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [query, setQuery] = useState('')
  const [layers, setLayers] = useState<Record<LayerId, boolean>>({ l1: true, l2: true, l3: true })
  const [hits, setHits] = useState<SearchView | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const [nextStatus, nextDiag] = await Promise.all([
        getJson<StatusView>('/api/status'),
        getJson<{ summary: DiagView }>('/api/diag'),
      ])
      setStatus(nextStatus)
      setDiag(nextDiag.summary)
    } catch (cause) {
      setError(cause instanceof EndpointError && cause.status === 404 ? t('panelRouteMissing') : messageOf(cause))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const runSearch = async (): Promise<void> => {
    const trimmed = query.trim()
    if (trimmed === '') {
      setSearched(true)
      setHits(null)
      setSearchError(t('searchEmptyQuery'))
      return
    }
    const selected = LAYERS.filter((layer) => layers[layer])
    setSearching(true)
    setSearchError(null)
    try {
      const result = await getJson<{ hits: SearchView }>(
        `/api/search?q=${encodeURIComponent(trimmed)}&layers=${encodeURIComponent(selected.join(','))}`,
      )
      setHits(result.hits)
      setSearched(true)
    } catch (cause) {
      setHits(null)
      setSearched(true)
      setSearchError(cause instanceof EndpointError && cause.status === 404 ? t('panelRouteMissing') : messageOf(cause))
    } finally {
      setSearching(false)
    }
  }

  const statusBadge = (() => {
    if (status === null) return null
    if (status.availability === 'unavailable') {
      return <Badge tone="error" label={t('availabilityUnavailable')} />
    }
    if (status.availability === 'empty') return <Badge tone="warn" label={t('availabilityEmpty')} />
    return <Badge tone="ok" label={status.ready ? t('ready') : t('notReady')} />
  })()

  const vcsBadge = (() => {
    if (status === null) return null
    if (!status.vcs.enabled) return <Badge tone="off" label={t('vcsDisabled')} />
    if (status.vcs.ready) {
      const branch = status.vcs.branch ?? '—'
      return <Badge tone="ok" label={`${t('vcsOn')} ${branch} · ${status.vcs.commits}`} />
    }
    return <Badge tone="warn" label={t('vcsDegraded')} />
  })()

  const searchBadge = (() => {
    if (status === null) return null
    if (!status.embedding.enabled) return <Badge tone="off" label={t('embeddingOff')} />
    return status.embedding.ready
      ? <Badge tone="ok" label={t('embeddingFused')} />
      : <Badge tone="warn" label={t('embeddingDegraded')} />
  })()

  const hitGroups = (() => {
    if (hits === null) return []
    return LAYERS.map((layer) => ({ layer, items: hits[layer] ?? [] })).filter((group) => group.items.length > 0)
  })()

  // 分层占比（v0.11.2）：数量来自 /api/status 的 counts，占比由 shared 里的纯函数折算。
  const breakdown = layerBreakdown(status?.counts ?? { l1: 0, l2: 0, l3: 0 })
  const layerTotal = breakdown.total
  const shareOf = (layer: LayerId): { count: number; percent: number } =>
    breakdown.shares.find((share) => share.layer === layer) ?? { count: 0, percent: 0 }

  return (
    <div style={style.panel}>
      <div style={style.head}>
        <div style={style.titleWrap}>
          <h2 style={style.title}>{t('panelTitle')}</h2>
          <div style={style.subtitle}>{t('panelSubtitle')}</div>
        </div>
        <div style={style.actions}>
          <button type="button" style={style.button} disabled={loading} onClick={() => void refresh()}>
            {loading ? t('loading') : t('refresh')}
          </button>
          <a style={style.link} href={PANEL_PATH + '/'} target="_blank" rel="noreferrer">
            {t('openExternal')}
          </a>
        </div>
      </div>

      {error !== null && <div style={style.error}>{`${t('loadFailed')}${error}`}</div>}

      <section style={style.card}>
        <div style={style.cardHead}>
          <h3 style={style.cardTitle}>{t('statusTitle')}</h3>
          {statusBadge}
        </div>
        {status === null ? (
          <div style={style.hint}>{error !== null ? t('statusUnavailable') : t('loading')}</div>
        ) : (
          <>
            <div style={style.grid}>
              <Cell label={t('labelRoot')}>{status.root}</Cell>
              <Cell label={t('labelLastDigest')}>{formatTime(status.lastDigestAt)}</Cell>
              <Cell label={t('labelVcs')}>{vcsBadge}</Cell>
              <Cell label={t('labelSearchMode')}>{searchBadge}</Cell>
            </div>
            {status.availability === 'unavailable' && status.unavailableReason !== undefined && (
              <div style={style.error}>{status.unavailableReason}</div>
            )}
            {status.indexStale && <div style={style.hint}>{t('indexStaleHint')}</div>}
          </>
        )}
      </section>

      <section style={style.card}>
        <div style={style.cardHead}>
          <h3 style={style.cardTitle}>{t('layerTitle')}</h3>
          {layerTotal > 0 && <span style={style.hint}>{`${t('layerTotal')} ${layerTotal}`}</span>}
        </div>
        {status === null ? (
          <div style={style.hint}>{t('loading')}</div>
        ) : layerTotal === 0 ? (
          <div style={style.hint}>{t('layerEmpty')}</div>
        ) : (
          <>
            <div style={style.layerBar}>
              {LAYERS.map((layer) => (
                <span
                  key={layer}
                  style={{
                    flexGrow: shareOf(layer).count,
                    background: LAYER_COLOR[layer],
                    height: '100%',
                    borderRadius: 999,
                  }}
                />
              ))}
            </div>
            <div style={style.layerList}>
              {LAYERS.map((layer) => {
                const share = shareOf(layer)
                return (
                  <div key={layer} style={style.layerItem}>
                    <span style={{ ...style.layerIcon, color: LAYER_COLOR[layer] }}>
                      <LayerIcon layer={layer} />
                    </span>
                    <span style={style.layerName}>{t(layerLabelKey(layer))}</span>
                    <span style={style.layerCount}>{share.count}</span>
                    <span style={style.layerPct}>{formatPercent(share.count, share.percent)}</span>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </section>

      <section style={style.card}>
        <div style={style.cardHead}>
          <h3 style={style.cardTitle}>{t('diagTitle')}</h3>
          <Badge tone="off" label={t('readonlyBadge')} />
        </div>
        {diag === null ? (
          <div style={style.hint}>{t('loading')}</div>
        ) : diag.enabled === false ? (
          <div style={style.hint}>{t('diagDisabled')}</div>
        ) : (
          <>
            <div style={style.grid}>
              <Cell label={t('diagTotal')}>{diag.total}</Cell>
              <Cell label={t('diagError')}>{diag.error}</Cell>
              <Cell label={t('diagUnexpected')}>{diag.unexpected}</Cell>
              <Cell label={t('diagInfo')}>{diag.info}</Cell>
            </div>
            {(diag.recent ?? []).length === 0 ? (
              <div style={style.hint}>{t('diagEmpty')}</div>
            ) : (
              (diag.recent ?? []).slice(0, 5).map((event, index) => (
                <div key={`${event.ts}-${index}`} style={style.diagEvent}>
                  <div style={style.diagMeta}>
                    <Badge
                      tone={event.level === 'error' ? 'error' : event.level === 'info' ? 'off' : 'warn'}
                      label={event.level}
                    />
                    <span>{event.origin}</span>
                    {event.tool !== undefined && <span>{event.tool}</span>}
                    <span>{formatTime(event.ts)}</span>
                  </div>
                  <div style={style.hitBody}>{event.message}</div>
                </div>
              ))
            )}
          </>
        )}
      </section>

      <section style={style.card}>
        <div style={style.cardHead}>
          <h3 style={style.cardTitle}>{t('searchTitle')}</h3>
          <Badge tone="off" label={t('readonlyBadge')} />
        </div>
        <div style={style.searchRow}>
          <input
            style={style.input}
            type="text"
            value={query}
            placeholder={t('searchPlaceholder')}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void runSearch()
            }}
          />
          <button type="button" style={style.primaryButton} disabled={searching} onClick={() => void runSearch()}>
            {searching ? t('searching') : t('searchButton')}
          </button>
        </div>
        <div style={style.layerRow}>
          {LAYERS.map((layer) => (
            <label key={layer} style={style.layerLabel}>
              <input
                type="checkbox"
                style={style.check}
                checked={layers[layer]}
                onChange={(event) => setLayers((prev) => ({ ...prev, [layer]: event.target.checked }))}
              />
              {t(layer === 'l1' ? 'layerL1' : layer === 'l2' ? 'layerL2' : 'layerL3')}
            </label>
          ))}
        </div>
        {searchError !== null && <div style={style.error}>{`${t('searchFailed')}${searchError}`}</div>}
        {hitGroups.length > 0 && (
          <div style={style.hits}>
            {hitGroups.map((group) => (
              <div key={group.layer} style={style.hits}>
                <div style={style.cellLabel}>
                  {`${t(group.layer === 'l1' ? 'layerL1' : group.layer === 'l2' ? 'layerL2' : 'layerL3')}（${group.items.length}）`}
                </div>
                {group.items.map((hit) => (
                  <div key={`${group.layer}:${hit.id}`} style={style.hit}>
                    <div style={style.hitMeta}>{`score ${hit.score.toFixed(3)} · ${hit.id}`}</div>
                    <div style={style.hitBody}>{hit.summary}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        {searched && searchError === null && hitGroups.length === 0 && (
          <div style={style.hint}>{t('searchNoHits')}</div>
        )}
      </section>
    </div>
  )
}
