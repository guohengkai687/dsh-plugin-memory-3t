/**
 * 会话视图「记忆」（v0.11.0，`conversation.view` 槽位）。
 *
 * 左栏 = 参数设置：原「设置 → 记忆管理」页的完整表单（`DevMemoryForm` + `SECTION_FIELDS`）
 * 原样迁入，仍是插件参数的唯一编辑面（staged 编辑 → 保存写 profile entry）。
 * 右栏 = 记忆面板：库状态 / 诊断 / 检索（`MemoryPanel`，消费宿主只读端点）。
 *
 * 为什么放在会话视图而不是设置页：记忆库随**会话工作区**变化，参数调整与"库现在什么样"
 * 是同一件事的两个面——左右并排才能边改边看；设置页里只能点出去跳转 /dev-memory/ 看。
 *
 * 布局：宽屏左右分栏（左栏固定 380px，可内部滚动），窄屏（≤900px）上下堆叠。
 * 根节点不设 z-index / sticky，避免与宿主 View 标签栏（在视图上缘 1px 处、z-index 1）打架。
 */

import { Component, useEffect, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

import type { ConfigForm } from './contract.ts'
import { ADVANCED_FIELDS, DevMemoryForm, SECTION_FIELDS, SECTION_PRESETS } from './form.tsx'
import type { LocaleKey } from './locales.ts'
import { MemoryPanel } from './panel.tsx'

/** 窄屏断点：低于该宽度改为上下堆叠。 */
const NARROW_QUERY = '(max-width: 900px)'

interface BoundaryProps {
  /** 出错时的替代内容（带上错误消息，便于用户回报）。 */
  fallback: (message: string) => ReactNode
  children: ReactNode
}

interface BoundaryState {
  message: string | null
}

/**
 * 视图内局部错误边界（v0.11.0）。
 *
 * 宿主对槽位条目的策略是"组件抛错就整格变空白"（console 里只有一行 `slot entry crashed`），
 * 而本视图一半是不受我们控制的数据面（`/dev-memory/api/*` 的返回形状可能随版本/降级路径变化）。
 * 因此把左栏表单与右栏面板各自包一层边界：一侧塌了另一侧照常可用，
 * 用户也能把错误消息直接贴回来。
 */
class RenderBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { message: null }

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { message: error instanceof Error ? error.message : String(error) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    try {
      console.error('[dev-memory] 会话视图渲染出错', error, info.componentStack)
    } catch {
      /* console 不可用时静默 */
    }
  }

  render(): ReactNode {
    if (this.state.message !== null) return this.props.fallback(this.state.message)
    return this.props.children
  }
}

/** 订阅窄屏断点（不依赖宿主注入的 hook，避免槽位 props 契约差异）。 */
function useNarrow(): boolean {
  const read = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(NARROW_QUERY).matches
    : false
  const [narrow, setNarrow] = useState<boolean>(read)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mql = window.matchMedia(NARROW_QUERY)
    const onChange = (): void => setNarrow(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])
  return narrow
}

const style = {
  root: {
    display: 'flex', height: '100%', minHeight: 0, minWidth: 0, overflow: 'hidden',
    isolation: 'isolate' as const,
  },
  aside: {
    display: 'flex', flexDirection: 'column' as const, minWidth: 0, minHeight: 0,
    overflowY: 'auto' as const, padding: '18px 18px 28px',
  },
  asideHead: { display: 'flex', flexDirection: 'column' as const, gap: 3, marginBottom: 12 },
  title: { margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
  subtitle: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 },
  separator: { height: 1, background: 'var(--dsw-alias-border-l1)', margin: '2px 0 10px' },
  main: { flex: '1 1 auto', minWidth: 0, minHeight: 0, overflowY: 'auto' as const },
  crash: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)', lineHeight: 1.6, padding: '6px 0', wordBreak: 'break-word' as const },
} as const

export interface DevMemoryViewProps {
  /** locale bind：key → 当前语言文案。 */
  t: (key: LocaleKey) => string
  /** 宿主条目表单（`ctx.configForms.get(条目 id)`）。 */
  form: ConfigForm<Record<string, unknown>>
}

export function DevMemoryView({ t, form }: DevMemoryViewProps) {
  const narrow = useNarrow()
  return (
    <div style={{ ...style.root, flexDirection: narrow ? 'column' : 'row' }}>
      <aside
        style={{
          ...style.aside,
          ...(narrow
            ? { flex: '0 0 auto', maxHeight: '55%', borderBottom: '1px solid var(--dsw-alias-border-l1)' }
            : { flex: '0 0 380px', maxWidth: '46%', borderRight: '1px solid var(--dsw-alias-border-l1)' }),
        }}
      >
        <div style={style.asideHead}>
          <h2 style={style.title}>{t('settingsTitle')}</h2>
          <div style={style.subtitle}>{t('settingsSubtitle')}</div>
        </div>
        <div style={style.separator} />
        <RenderBoundary
          fallback={(message) => <div style={style.crash}>{`${t('renderFailed')}${message}`}</div>}
        >
          <DevMemoryForm
            form={form}
            t={t}
            fields={SECTION_FIELDS}
            advancedFields={ADVANCED_FIELDS}
            presets={SECTION_PRESETS}
          />
        </RenderBoundary>
      </aside>
      <main style={style.main}>
        <RenderBoundary
          fallback={(message) => <div style={{ ...style.crash, padding: '18px 20px' }}>{`${t('renderFailed')}${message}`}</div>}
        >
          <MemoryPanel t={t} />
        </RenderBoundary>
      </main>
    </div>
  )
}
