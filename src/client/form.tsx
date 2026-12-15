/**
 * 会话视图左栏的表单核心：在宿主配置表单（DSH 0.1.7 `ctx.configForms`）之上做 staged 编辑
 * （草稿 → 保存）。
 *
 * - form：ctx.configForms.get('dsh-plugin-memory-3t')（宿主 profile 条目的设置文档读写）。
 * - 字段分两类：组字段（值在 snapshot.value[group][key]，保存时整体写回该组对象，
 *   保留同组其它已生效字段）与标量字段（snapshot.value[key]）。
 * - 保存 = 逐草稿 form.set(fieldOrGroup, value)；丢弃 = 只清草稿不写。
 *   组字段写回的是"解析值"（含 base 层），不会误删用户层以外的继承字段；
 *   宿主端写入持久化到 profile 的 cordis.patch.yml，volatile 字段不重挂载即生效。
 *
 * v0.11.1（精简参数面）：
 * - 默认只展开 **常用 7 项**（`SECTION_FIELDS`），其余 17 项收进「高级设置」
 *   （`ADVANCED_FIELDS`，默认折叠，单次渲染只出现一组，草稿与保存仍是同一个表单）；
 * - 每个常用项带 `recommend` 徽标（「推荐：开启」这类直白结论）——
 *   用户不需要理解 salience/预算/防抖也能设对；
 * - 顶部给「快速预设」（推荐 / 省 token / 功能全开）：一键把推荐值填进草稿，
 *   仍然要点「保存」才生效，且预设没列出的参数保持用户当前值。
 */

import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import type { ConfigForm, ConfigFormSnapshot } from './contract.js'
import type { LocaleKey } from './locales.js'

/** 字段公共属性。 */
interface FieldBase {
  /** 组名（无 = 顶层标量）。 */
  group?: string
  /** 组内字段名或标量字段名。 */
  key: string
  label: LocaleKey
  hint?: LocaleKey
  /** 推荐值徽标（只在常用区显示）：给"不知道怎么设"的人一句结论。 */
  recommend?: LocaleKey
}

/** 布尔开关字段。 */
export interface ToggleField extends FieldBase {
  kind: 'toggle'
}

/** 数字字段（空串 = 不写；min 手动钳制；step<1 时保留小数）。 */
export interface NumberField extends FieldBase {
  kind: 'number'
  min?: number
  step?: number
}

/** 枚举字段：存字符串，选项值即配置值，标签走 locale。 */
export interface SelectField extends FieldBase {
  kind: 'select'
  options: Array<{ value: string; label: LocaleKey }>
}

export type Field = ToggleField | NumberField | SelectField

/**
 * 一键预设：`values` 的键是组名或标量名。
 * 组值是**部分组对象**（应用时与当前生效值合并），标量值直接覆盖。
 */
export interface FormPreset {
  id: string
  label: LocaleKey
  /** 悬停提示：这个预设改了哪些东西。 */
  hint: LocaleKey
  values: Record<string, unknown>
}

export interface DevMemoryFormProps {
  form: ConfigForm<Record<string, unknown>>
  /** locale bind：key → 当前语言文案。 */
  t: (key: LocaleKey) => string
  /** 常用字段（默认展开）。 */
  fields: Field[]
  /** 高级字段（v0.11.1：默认折叠，点「高级设置」才出现）。 */
  advancedFields?: Field[]
  /** 一键预设（v0.11.1）。 */
  presets?: FormPreset[]
  /** 紧凑模式：隐藏分组标题与提示。 */
  compact?: boolean
  /** 脏状态回调（供外层头部显示「未保存」徽标等）。 */
  onDirtyChange?: (dirty: boolean) => void
}

const style = {
  wrap: { display: 'flex', flexDirection: 'column' as const, gap: 7 },
  presets: { display: 'flex', flexDirection: 'column' as const, gap: 6, paddingBottom: 4 },
  presetRow: { display: 'flex', flexWrap: 'wrap' as const, gap: 6 },
  presetBtn: {
    appearance: 'none' as const, background: 'transparent', color: 'var(--dsw-alias-label-primary)',
    border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 999,
    padding: '3px 12px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
  },
  advancedToggle: {
    appearance: 'none' as const, background: 'transparent', color: 'var(--dsw-alias-brand-primary)',
    border: '1px dashed var(--dsw-alias-border-l2)', borderRadius: 8,
    padding: '5px 12px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
    marginTop: 6, alignSelf: 'flex-start' as const,
  },
  group: { margin: '14px 0 3px', fontSize: 12, fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' },
  row: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    padding: '9px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)',
  },
  rowLabel: { display: 'flex', flexDirection: 'column' as const, gap: 2, minWidth: 0 },
  labelRow: { display: 'flex', alignItems: 'center' as const, gap: 6, flexWrap: 'wrap' as const },
  label: { fontSize: 13, color: 'var(--dsw-alias-label-primary)' },
  recommend: {
    fontSize: 11, lineHeight: '16px', padding: '0 7px', borderRadius: 999,
    border: '1px solid currentColor', color: 'var(--dsw-alias-state-success-primary)', whiteSpace: 'nowrap' as const,
  },
  hint: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.35 },
  control: { flex: '0 0 auto', display: 'flex', alignItems: 'center' as const },
  input: {
    background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
    border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8,
    padding: '2px 12px', fontSize: 13, width: 110, height: 34, fontFamily: 'inherit', boxSizing: 'border-box' as const,
  },
  check: { width: 16, height: 16, accentColor: 'var(--dsw-alias-brand-primary)', cursor: 'pointer' },
  footer: {
    display: 'flex', alignItems: 'center' as const, gap: 8, marginTop: 10,
    justifyContent: 'flex-end', flexWrap: 'wrap' as const,
  },
  btn: {
    appearance: 'none' as const, background: 'var(--dsw-alias-label-primary)', color: 'var(--dsw-alias-bg-layer-1)',
    border: 0, borderRadius: 8, padding: '5px 14px', fontSize: 13, cursor: 'pointer',
  },
  btnGhost: {
    appearance: 'none' as const, background: 'transparent', color: 'var(--dsw-alias-label-primary)',
    border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8,
    padding: '5px 14px', fontSize: 13, cursor: 'pointer',
  },
  status: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' },
  error: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' },
  note: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginTop: 2, lineHeight: 1.5 },
  disabled: { opacity: 0.4, cursor: 'default' },
} as const

function groupOf(snap: ConfigFormSnapshot<Record<string, unknown>>, group: string): Record<string, unknown> {
  const v = snap.value?.[group]
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function groupLabel(group: string): LocaleKey {
  switch (group) {
    case 'diag': return 'groupDiag'
    case 'recallNudge': return 'groupNudge'
    case 'vcs': return 'groupVcs'
    case 'embedding': return 'groupEmbedding'
    case 'seed': return 'groupSeed'
    default: return 'groupDigestRecall'
  }
}

export function DevMemoryForm({ form, t, fields, advancedFields = [], presets = [], compact = false, onDirtyChange }: DevMemoryFormProps) {
  const [snap, setSnap] = useState<ConfigFormSnapshot<Record<string, unknown>>>(() => form.getSnapshot())
  const [drafts, setDrafts] = useState<Record<string, unknown>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)

  useEffect(() => form.subscribe(() => setSnap(form.getSnapshot())), [form])

  const dirty = Object.keys(drafts).length > 0

  useEffect(() => onDirtyChange?.(dirty), [onDirtyChange, dirty])

  /** 展示态 = 生效值叠加草稿（组草稿是完整组对象，直接覆盖）。 */
  const effective = useMemo(() => {
    const out: Record<string, unknown> = { ...(snap.value ?? {}) }
    for (const [key, value] of Object.entries(drafts)) out[key] = value
    return out
  }, [snap, drafts])

  const fieldValue = (field: Field): unknown => {
    if (field.group !== undefined) {
      const g = effective[field.group]
      return isPlainObject(g) ? g[field.key] : undefined
    }
    return effective[field.key]
  }

  const stage = (field: Field, next: unknown): void => {
    setError(null)
    setSaved(false)
    setDrafts((prev) => {
      if (field.group !== undefined) {
        const base = groupOf(snap, field.group)
        const prior = prev[field.group]
        const merged = { ...base, ...(isPlainObject(prior) ? prior : {}), [field.key]: next }
        return { ...prev, [field.group]: merged }
      }
      return { ...prev, [field.key]: next }
    })
  }

  /** 一键预设：把预设值填进草稿（组值与原值合并），仍需用户点保存才写 profile。 */
  const applyPreset = (preset: FormPreset): void => {
    setError(null)
    setSaved(false)
    setDrafts((prev) => {
      const next: Record<string, unknown> = { ...prev }
      for (const [key, value] of Object.entries(preset.values)) {
        if (isPlainObject(value)) {
          const prior = prev[key]
          next[key] = { ...groupOf(snap, key), ...(isPlainObject(prior) ? prior : {}), ...value }
        } else {
          next[key] = value
        }
      }
      return next
    })
  }

  const save = async (): Promise<void> => {
    const entries = Object.entries(drafts)
    if (entries.length === 0 || saving) return
    setSaving(true)
    setError(null)
    try {
      for (const [key, value] of entries) {
        // set 返回 false = 宿主拒绝（版本冲突 / 字段非 volatile / 被更高配置层覆盖）。
        if ((await form.set(key, value)) === false) throw new Error(t('saveFailed'))
      }
      setDrafts({})
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2500)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setSaving(false)
    }
  }

  const discard = (): void => {
    setDrafts({})
    setError(null)
    setSaved(false)
  }

  if (snap.status === 'loading') {
    return <div style={style.status}>{t('loading')}</div>
  }
  if (snap.status !== 'ready') {
    return <div style={style.status}>{t('unavailable')}</div>
  }
  if (!snap.writable) {
    return <div style={style.status}>{t('readOnly')}</div>
  }

  /** 渲染一行字段（含控件）。 */
  const renderRow = (field: Field, keyPrefix: string): ReactNode => {
    const rowKey = `${keyPrefix}:${field.group ?? 'scalar'}:${field.key}`
    const value = fieldValue(field)
    return (
      <div key={rowKey} style={style.row}>
        <div style={style.rowLabel}>
          <span style={style.labelRow}>
            <span style={style.label}>{t(field.label)}</span>
            {!compact && field.recommend !== undefined && (
              <span style={style.recommend}>{t(field.recommend)}</span>
            )}
          </span>
          {!compact && field.hint !== undefined && <span style={style.hint}>{t(field.hint)}</span>}
        </div>
        <div style={style.control}>
          {field.kind === 'toggle' ? (
            <input
              type="checkbox"
              style={style.check}
              checked={value === true}
              disabled={saving}
              onChange={(event) => stage(field, event.target.checked)}
            />
          ) : field.kind === 'select' ? (
            <select
              style={{ ...style.input, width: 172, paddingRight: 4 }}
              value={typeof value === 'string' ? value : ''}
              disabled={saving}
              onChange={(event) => stage(field, event.target.value)}
            >
              {field.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="number"
              style={style.input}
              value={typeof value === 'number' ? Number(value) : ''}
              min={field.min}
              step={field.step ?? 1}
              disabled={saving}
              onChange={(event) => {
                const raw = event.target.value.trim()
                if (raw === '') {
                  stage(field, undefined)
                  return
                }
                const n = Number(raw)
                if (!Number.isFinite(n)) return
                const clipped = field.min !== undefined && n < field.min ? field.min : n
                const step = field.step ?? 1
                const next = step % 1 !== 0 ? Number(clipped.toFixed(4)) : Math.floor(clipped)
                stage(field, next)
              }}
            />
          )}
        </div>
      </div>
    )
  }

  /**
   * 渲染一组字段：非紧凑时在每组首行前插入分组标题。
   * 注意：标题是**独立元素**、不携带字段——v0.5.5 修复前把组内首个字段一并推入标题条目，
   * 导致每个分组的第一个参数被渲染两次（用户报"参数显示 2 次"）。
   */
  const renderFields = (list: Field[], keyPrefix: string): ReactNode[] => {
    const out: ReactNode[] = []
    let lastGroup: string | undefined
    for (const field of list) {
      if (!compact && field.group !== undefined && field.group !== lastGroup) {
        out.push(
          <div key={`${keyPrefix}:group:${field.group}`} style={style.group}>
            {t(groupLabel(field.group))}
          </div>,
        )
      }
      out.push(renderRow(field, keyPrefix))
      lastGroup = field.group
    }
    return out
  }

  return (
    <div style={style.wrap}>
      {!compact && <div style={style.note}>{t('restartNote')}</div>}

      {!compact && presets.length > 0 && (
        <div style={style.presets}>
          <div style={style.group}>{t('presetTitle')}</div>
          <div style={style.presetRow}>
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                style={style.presetBtn}
                disabled={saving}
                title={t(preset.hint)}
                onClick={() => applyPreset(preset)}
              >
                {t(preset.label)}
              </button>
            ))}
          </div>
          <div style={style.note}>{t('presetNote')}</div>
        </div>
      )}

      {renderFields(fields, 'common')}

      {!compact && advancedFields.length > 0 && (
        <button
          type="button"
          style={style.advancedToggle}
          onClick={() => setShowAdvanced((prev) => !prev)}
        >
          {showAdvanced ? t('advancedHide') : `${t('advancedShow')}（${advancedFields.length}）`}
        </button>
      )}

      {!compact && showAdvanced && renderFields(advancedFields, 'advanced')}

      <div style={style.footer}>
        <button type="button" style={{ ...style.btn, ...(saving || !dirty ? style.disabled : {}) }} disabled={!dirty || saving} onClick={() => void save()}>
          {t(saving ? 'saving' : 'save')}
        </button>
        <button type="button" style={{ ...style.btnGhost, ...(saving || !dirty ? style.disabled : {}) }} disabled={!dirty || saving} onClick={discard}>
          {t('discard')}
        </button>
        {dirty && <span style={style.status}>{t('unsaved')}</span>}
        {saved && <span style={style.status}>{t('saved')}</span>}
        {error !== null && <span style={style.error}>{error}</span>}
      </div>
    </div>
  )
}

/**
 * 常用字段（v0.11.2，默认展开的 6 项）。
 *
 * 选择标准：**"要不要开" 是用户能判断的，调数值不是**。数值类参数全部下放到高级区，
 * 这里只留开关与一个策略枚举，并逐项给推荐结论。
 *
 * v0.11.2：删除「启用面板」（`webui.enabled`）——会话视图右栏就是面板，
 * 把它关掉的结果只有"右栏永远 404"，不是一个可选状态。
 */
export const SECTION_FIELDS: Field[] = [
  { kind: 'toggle', group: 'diag', key: 'enabled', label: 'diagEnabled', hint: 'diagEnabledHint', recommend: 'recommendOn' },
  { kind: 'toggle', group: 'vcs', key: 'enabled', label: 'vcsEnabled', hint: 'vcsEnabledHint', recommend: 'recommendOn' },
  { kind: 'toggle', group: 'vcs', key: 'autoCommit', label: 'vcsAutoCommit', hint: 'vcsAutoCommitHint', recommend: 'recommendOn' },
  {
    kind: 'select',
    key: 'toolsProfile',
    label: 'toolsProfile',
    hint: 'toolsProfileHint',
    recommend: 'recommendCore',
    options: [
      { value: 'core', label: 'toolsProfileCore' },
      { value: 'full', label: 'toolsProfileFull' },
    ],
  },
  {
    kind: 'select',
    key: 'l3Inject',
    label: 'l3Inject',
    hint: 'l3InjectHint',
    recommend: 'recommendL3Off',
    options: [
      { value: 'off', label: 'l3InjectOff' },
      { value: 'salience', label: 'l3InjectSalience' },
      { value: 'query', label: 'l3InjectQuery' },
    ],
  },
  { kind: 'toggle', group: 'embedding', key: 'enabled', label: 'embeddingEnabled', hint: 'embeddingEnabledHint', recommend: 'recommendEmbeddingOff' },
]

/** 高级字段（v0.11.1，默认折叠）：数值调参与低频开关，一般不用动。 */
export const ADVANCED_FIELDS: Field[] = [
  { kind: 'number', group: 'diag', key: 'maxEvents', label: 'diagMaxEvents', hint: 'diagMaxEventsHint', min: 0, step: 100 },
  { kind: 'number', group: 'vcs', key: 'debounceMs', label: 'vcsDebounceMs', min: 0, step: 100 },
  { kind: 'number', group: 'vcs', key: 'batch', label: 'vcsBatch', min: 1 },
  { kind: 'number', group: 'embedding', key: 'timeoutMs', label: 'embeddingTimeoutMs', min: 0, step: 100 },
  { kind: 'number', group: 'digest', key: 'maxMessages', label: 'digestMaxMessages', min: 0 },
  { kind: 'number', group: 'recall', key: 'minSalience', label: 'recallMinSalience', min: 0, step: 0.05 },
  { kind: 'toggle', group: 'recallNudge', key: 'enabled', label: 'nudgeEnabled', hint: 'nudgeEnabledHint' },
  { kind: 'toggle', group: 'seed', key: 'enabled', label: 'seedEnabled', hint: 'seedEnabledHint' },
  { kind: 'toggle', group: 'seed', key: 'auto', label: 'seedAuto', hint: 'seedAutoHint' },
  { kind: 'number', group: 'seed', key: 'gitCommits', label: 'seedGitCommits', hint: 'seedGitCommitsHint', min: 0, step: 10 },
  { kind: 'number', group: 'seed', key: 'maxEntries', label: 'seedMaxEntries', min: 1, step: 10 },
  { kind: 'number', key: 'maxBootTokens', label: 'maxBootTokens', min: 0, step: 100 },
  { kind: 'number', key: 'maxRuntimeTokens', label: 'maxRuntimeTokens', min: 0, step: 100 },
  { kind: 'number', key: 'maxSpaceTokens', label: 'maxSpaceTokens', min: 0, step: 100 },
  { kind: 'number', key: 'maxViewTokens', label: 'maxViewTokens', hint: 'maxViewTokensHint', min: 0, step: 100 },
  { kind: 'number', key: 'l1MaxCharsPerLine', label: 'l1MaxCharsPerLine', hint: 'l1MaxCharsPerLineHint', min: 0, step: 20 },
  { kind: 'toggle', key: 'subagentInject', label: 'subagentInject', hint: 'subagentInjectHint' },
]

/**
 * 一键预设（v0.11.1）。值 = 项目实测推荐值，不是新机制：
 * 组值只写该组里需要改的键，应用时与当前生效值合并（未列出的键保持原值）。
 */
export const SECTION_PRESETS: FormPreset[] = [
  {
    id: 'recommended',
    label: 'presetRecommended',
    hint: 'presetRecommendedHint',
    values: {
      diag: { enabled: true, maxEvents: 2000 },
      vcs: { enabled: true, autoCommit: true },
      embedding: { enabled: false },
      recallNudge: { enabled: false },
      digest: { maxMessages: 24 },
      recall: { minSalience: 0.25 },
      seed: { enabled: true, auto: false },
      toolsProfile: 'core',
      l3Inject: 'off',
      subagentInject: false,
      maxBootTokens: 600,
      maxRuntimeTokens: 1200,
      maxSpaceTokens: 800,
      maxViewTokens: 2000,
      l1MaxCharsPerLine: 160,
    },
  },
  {
    id: 'lean',
    label: 'presetLean',
    hint: 'presetLeanHint',
    values: {
      toolsProfile: 'core',
      l3Inject: 'off',
      subagentInject: false,
      embedding: { enabled: false },
      digest: { maxMessages: 40 },
      recall: { minSalience: 0.3 },
      maxBootTokens: 400,
      maxRuntimeTokens: 800,
      maxSpaceTokens: 400,
      maxViewTokens: 1200,
      l1MaxCharsPerLine: 120,
    },
  },
  {
    id: 'full',
    label: 'presetFull',
    hint: 'presetFullHint',
    values: {
      toolsProfile: 'full',
      l3Inject: 'salience',
      seed: { enabled: true, auto: true },
      maxBootTokens: 800,
      maxRuntimeTokens: 1600,
      maxSpaceTokens: 1000,
      maxViewTokens: 3000,
      l1MaxCharsPerLine: 200,
    },
  },
]

/**
 * 历史 `CARD_FIELDS`（settings.plugin.item 可配置卡片用）已在 v0.11.2 删除：
 * 该槽位 v0.5.3 就撤销了，表一直没人引用，还带着已删除的 `webui` 字段。
 */
