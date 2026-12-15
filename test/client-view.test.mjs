/**
 * 会话视图客户端 bundle 冒烟测试（v0.11.0）。
 *
 * 为什么要有它：会话视图是纯浏览器代码，`dist/` 单测覆盖不到；而宿主对槽位条目的策略是
 * 「组件抛错 → 整格空白」。这里不发网络请求、不需要浏览器或 `react-dom`：
 *
 * 1. 直接加载**构建产物** `client/client.js`（模拟 `window.__ModuleLoader__` 拿回工厂）；
 * 2. 用假 `ctx`（slots/locale/configForms）跑 `apply()`，断言注册的是 `conversation.view`
 *    且 **不再注册 `settings.section`**（v0.11.0 的核心变更）；
 * 3. 装一个最小 hook dispatcher，直接调用注册的组件函数，遍历返回的元素树：
 *    断言根节点是左右分栏、左栏是参数表单、右栏是记忆面板（加载态），两栏文案都在。
 *
 * 它验证的是"产物能加载 + 注册契约 + 渲染不抛错 + 结构对"，不验证真实视觉与网络请求。
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const nodeRequire = createRequire(import.meta.url)
const React = nodeRequire('react')

const BUNDLE_URL = new URL('../client/client.js', import.meta.url)
const PLUGIN_ID = 'dsh-plugin-memory-3t'

/**
 * 以浏览器 `__ModuleLoader__` 的形态加载产物。
 * bundle 是脚本而不是 ES 模块：banner 调 `window.__ModuleLoader__.load({ id, factory })`。
 */
function loadBundle() {
  const code = readFileSync(BUNDLE_URL, 'utf8')
  const entries = []
  const fakeWindow = {
    __ModuleLoader__: {
      load(entry) {
        entries.push(entry)
      },
    },
  }
  new Function('window', code)(fakeWindow)
  assert.equal(entries.length, 1, 'bundle 必须注册恰好一个 ModuleLoader 工厂')
  return entries[0]
}

/** 假宿主配置表单（`ctx.configForms.get()` 的形状子集：只有 ready + 可写空值）。 */
function makeForm(value = {}) {
  const snapshot = {
    status: 'ready',
    value,
    base: undefined,
    user: undefined,
    revision: 1,
    writable: true,
    mode: 'host',
  }
  return {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    set: async () => true,
  }
}

/** 假浏览器插件上下文：记录注册行为，locale 用 zh 字典翻译。 */
function makeContext() {
  const registrations = []
  const injections = []
  const dictionaries = {}
  const ctx = {
    slots: {
      inject(name, callback) {
        injections.push(name)
        const dispose = callback()
        return () => {
          if (typeof dispose === 'function') dispose()
        }
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
    locale: {
      register(ns, dicts) {
        dictionaries[ns] = dicts
        return () => {}
      },
      bind(ns) {
        return (key) => {
          const dict = dictionaries[ns]?.['zh'] ?? {}
          return dict[key] ?? key
        }
      },
    },
    configForms: {
      get: () => makeForm(),
      whileServed() {
        throw new Error('v0.11.0 起视图不再用 whileServed 门控')
      },
    },
    effect(fn) {
      return fn()
    },
  }
  return { ctx, registrations, injections, dictionaries }
}

/**
 * 最小 hook dispatcher：直接调用函数组件时 React 没有渲染器，
 * 这里用 React 18 的 dispatcher internals 提供"每个 hook 只跑一次"的桩。
 */
function installDispatcher() {
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
  const holder = internals?.ReactCurrentDispatcher
  assert.ok(holder !== undefined && holder !== null, '需要 React 18 的 ReactCurrentDispatcher internals')
  const previous = holder.current
  holder.current = {
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useReducer: (reducer, arg, init) => [init ? init(arg) : arg, () => {}],
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useEffect: () => {},
    useLayoutEffect: () => {},
    useInsertionEffect: () => {},
    useRef: (value) => ({ current: value }),
    useContext: () => undefined,
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    useId: () => 'react-id',
    useTransition: () => [false, (fn) => fn()],
    useDeferredValue: (value) => value,
    useDebugValue: () => {},
    useImperativeHandle: () => {},
  }
  return () => {
    holder.current = previous
  }
}

const ELEMENT = Symbol.for('react.element')

/** 把元素树摊平成文本（函数组件直接调用；类组件只支持无状态 render）。 */
function flatten(node, out = []) {
  if (node === null || node === undefined || typeof node === 'boolean') return out
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node))
    return out
  }
  if (Array.isArray(node)) {
    for (const child of node) flatten(child, out)
    return out
  }
  if (typeof node !== 'object' || node.$$typeof !== ELEMENT) return out
  const { type, props } = node
  if (typeof type === 'function') {
    // React.Component.prototype.isReactComponent 是 `{}`（不是 true），所以判真值 + 原型链双保险
    const isClass = type.prototype instanceof React.Component || Boolean(type.prototype?.isReactComponent)
    const rendered = isClass ? new type(props).render() : type(props)
    return flatten(rendered, out)
  }
  // 占位/提示文案不是 children，单独收进渲染结果
  for (const key of ['placeholder', 'title', 'aria-label']) {
    const value = props?.[key]
    if (typeof value === 'string') out.push(value)
  }
  return flatten(props?.children, out)
}

test('client bundle: 注册 conversation.view「记忆」，且不再注册 settings.section', () => {
  const entry = loadBundle()
  assert.equal(entry.id, PLUGIN_ID)

  const { ctx, registrations, injections, dictionaries } = makeContext()
  const module = entry.factory((name) => nodeRequire(name))
  assert.equal(typeof module.apply, 'function')
  assert.deepEqual(module.inject, ['slots', 'locale', 'configForms'])

  module.apply(ctx)

  assert.deepEqual(injections, ['conversation.view'], '只依赖会话视图槽位')
  assert.equal(registrations.length, 1, '视图是唯一界面贡献')
  const { options } = registrations[0]
  assert.equal(options.name, 'conversation.view')
  assert.equal(options.id, 'dev-memory')
  assert.equal(options.order, 45)
  assert.equal(typeof options.label, 'function')
  assert.equal(options.label(), '记忆', '标签走 locale 字典的 viewTitle')

  const zh = dictionaries['dev-memory']?.zh ?? {}
  const en = dictionaries['dev-memory']?.en ?? {}
  for (const key of ['viewTitle', 'settingsTitle', 'panelTitle', 'statusTitle', 'diagTitle', 'searchTitle']) {
    assert.equal(typeof zh[key], 'string', `zh 缺少 ${key}`)
    assert.equal(typeof en[key], 'string', `en 缺少 ${key}`)
  }
  assert.equal(zh.nav, undefined, '旧设置页文案（nav/openPanel）应已移除')
  assert.equal(zh.openPanel, undefined, '旧设置页文案（nav/openPanel）应已移除')
  assert.equal(
    registrations.filter((item) => item.options.name === 'settings.section').length,
    0,
    'v0.11.0 移除了 settings.section「记忆管理」页',
  )
})

test('client bundle: 视图渲染为左右分栏，左栏参数表单 + 右栏记忆面板', () => {
  const entry = loadBundle()
  const { ctx, registrations } = makeContext()
  entry.factory((name) => nodeRequire(name)).apply(ctx)

  const restore = installDispatcher()
  try {
    const { component } = registrations[0]
    // 槽位渲染的是闭包组件（宿主会传 props，这里传空对象模拟）
    const viewElement = component({})
    assert.equal(viewElement.$$typeof, ELEMENT)
    // 直接调用视图组件拿到根节点，检查分栏方向与两栏结构
    const root = viewElement.type(viewElement.props)
    assert.equal(root.$$typeof, ELEMENT)
    assert.equal(root.props.style.flexDirection, 'row', '宽屏下左右分栏（窄屏才 column）')

    const text = flatten(root).join(' ')
    for (const expected of [
      '记忆插件参数', // 左栏标题
      '启用诊断记录', // 左栏表单字段（SECTION_FIELDS 首项）
      '保存', // 左栏表单操作
      '记忆库', // 右栏标题
      '记忆分层', // 右栏分层占比卡（v0.11.2）
      '加载中…', // 右栏状态卡：无 fetch 时的初始加载态
      '诊断记录', // 右栏诊断卡
      '检索记忆', // 右栏检索卡
      '检索记忆：跨 L1 流水 / L2 笔记 / L3 事实', // 右栏检索输入框占位符
    ]) {
      assert.ok(text.includes(expected), `渲染结果里应包含「${expected}」`)
    }
  } finally {
    restore()
  }
})

test('client bundle: 左栏默认精简——常用 6 项 + 预设 + 高级折叠（启用面板已删除）', () => {
  const entry = loadBundle()
  const { ctx, registrations } = makeContext()
  entry.factory((name) => nodeRequire(name)).apply(ctx)

  const restore = installDispatcher()
  try {
    const viewElement = registrations[0].component({})
    const text = flatten(viewElement.type(viewElement.props)).join(' ')

    // v0.11.2：常用区 = 6 项（「启用面板」已随面板恒注册一起删除），逐项带推荐结论
    for (const common of ['启用诊断记录', '启用 git 回溯', '自动提交', '工具暴露面', 'L3 长期事实注入', '启用向量检索']) {
      assert.ok(text.includes(common), `常用区应包含「${common}」`)
    }
    assert.ok(!text.includes('启用面板'), '「启用面板」参数应已删除（面板恒存在）')
    assert.ok(text.includes('推荐：开启'), '常用开关应带「推荐：开启」徽标')
    assert.ok(text.includes('推荐：精简'), '工具暴露面应带「推荐：精简」徽标')
    assert.ok(text.includes('推荐：不注入'), 'L3 注入应带「推荐：不注入」徽标')

    // 预设三项
    for (const preset of ['推荐（日常）', '省 token', '功能全开']) {
      assert.ok(text.includes(preset), `预设区应包含「${preset}」`)
    }

    // 高级区默认折叠：折叠按钮带条数，且高级项文案不出现
    assert.ok(text.includes('高级设置（17）'), '折叠按钮应显示高级项条数')
    for (const advancedOnly of ['事件保留上限', '防抖窗口（毫秒）', 'L1 单行摘要字数', '子代理也注入视图']) {
      assert.ok(!text.includes(advancedOnly), `默认折叠时不应渲染「${advancedOnly}」`)
    }
  } finally {
    restore()
  }
})

test('shared: 三层占比折算（layerBreakdown）', async () => {
  const { layerBreakdown } = await import('../dist/shared.js')

  const empty = layerBreakdown({ l1: 0, l2: 0, l3: 0 })
  assert.equal(empty.total, 0)
  assert.deepEqual(
    empty.shares.map((share) => share.percent),
    [0, 0, 0],
    '空库时占比全 0（右栏据此显示「库为空」）',
  )

  const mixed = layerBreakdown({ l1: 26, l2: 19, l3: 61 })
  assert.equal(mixed.total, 106)
  assert.deepEqual(
    mixed.shares.map((share) => `${share.layer}:${share.count}:${share.percent}`),
    ['l1:26:25', 'l2:19:18', 'l3:61:58'],
    '占比按条目数四舍五入（各层独立取整，合计允许 101% 这类偏差）',
  )

  const single = layerBreakdown({ l1: 0, l2: 0, l3: 7 })
  assert.deepEqual(
    single.shares.map((share) => share.percent),
    [0, 0, 100],
    '单层独占时占比 100%',
  )

  const messy = layerBreakdown({ l1: -3, l2: Number.NaN, l3: 4 })
  assert.equal(messy.total, 4, '负数与非法值按 0 处理')
  assert.deepEqual(
    messy.shares.map((share) => share.count),
    [0, 0, 4],
  )
})
