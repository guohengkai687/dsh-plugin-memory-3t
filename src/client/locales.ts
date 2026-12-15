/**
 * 会话视图「记忆」文案（zh/en）。
 * 键与宿主 locale.register 约定一致（普通字符串字典）。
 *
 * v0.11.0：设置页（settings.section）→ 会话视图（conversation.view），
 * 新增左栏（参数）/ 右栏（面板：状态、诊断、检索）文案；旧页的 nav/openPanel/openPanelHint 移除。
 */

export type LocaleKey =
  // ---- 视图外壳 ----
  | 'viewTitle'
  | 'settingsTitle'
  | 'settingsSubtitle'
  // ---- 左栏：预设与高级折叠（v0.11.1） ----
  | 'presetTitle'
  | 'presetNote'
  | 'presetRecommended'
  | 'presetRecommendedHint'
  | 'presetLean'
  | 'presetLeanHint'
  | 'presetFull'
  | 'presetFullHint'
  | 'advancedShow'
  | 'advancedHide'
  | 'recommendOn'
  | 'recommendCore'
  | 'recommendL3Off'
  | 'recommendEmbeddingOff'
  // ---- 右栏：面板外壳 ----
  | 'panelTitle'
  | 'panelSubtitle'
  | 'openExternal'
  | 'refresh'
  | 'readonlyBadge'
  | 'loadFailed'
  | 'panelRouteMissing'
  | 'renderFailed'
  // ---- 右栏：库状态 ----
  | 'statusTitle'
  | 'statusUnavailable'
  | 'labelRoot'
  | 'labelLastDigest'
  | 'labelVcs'
  | 'labelSearchMode'
  // ---- 右栏：分层占比（v0.11.2） ----
  | 'layerTitle'
  | 'layerTotal'
  | 'layerEmpty'
  | 'ready'
  | 'notReady'
  | 'availabilityEmpty'
  | 'availabilityUnavailable'
  | 'indexStaleHint'
  | 'vcsDisabled'
  | 'vcsDegraded'
  | 'vcsOn'
  | 'embeddingOff'
  | 'embeddingFused'
  | 'embeddingDegraded'
  // ---- 右栏：诊断 ----
  | 'diagTitle'
  | 'diagDisabled'
  | 'diagTotal'
  | 'diagError'
  | 'diagUnexpected'
  | 'diagInfo'
  | 'diagEmpty'
  // ---- 右栏：检索 ----
  | 'searchTitle'
  | 'searchPlaceholder'
  | 'searchButton'
  | 'searching'
  | 'searchEmptyQuery'
  | 'searchNoHits'
  | 'searchFailed'
  | 'layerL1'
  | 'layerL2'
  | 'layerL3'
  // ---- 左栏：表单分组 ----
  | 'groupDiag'
  | 'groupNudge'
  | 'groupVcs'
  | 'groupEmbedding'
  | 'groupDigestRecall'
  | 'groupSeed'
  | 'groupBudgets'
  // ---- 左栏：表单字段 ----
  | 'diagEnabled'
  | 'diagEnabledHint'
  | 'diagMaxEvents'
  | 'diagMaxEventsHint'
  | 'nudgeEnabled'
  | 'nudgeEnabledHint'
  | 'vcsEnabled'
  | 'vcsEnabledHint'
  | 'vcsAutoCommit'
  | 'vcsAutoCommitHint'
  | 'vcsDebounceMs'
  | 'vcsBatch'
  | 'embeddingEnabled'
  | 'embeddingEnabledHint'
  | 'embeddingEndpoint'
  | 'embeddingModel'
  | 'embeddingTimeoutMs'
  | 'digestMaxMessages'
  | 'recallMinSalience'
  | 'l3Inject'
  | 'l3InjectHint'
  | 'l3InjectOff'
  | 'l3InjectSalience'
  | 'l3InjectQuery'
  | 'seedEnabled'
  | 'seedEnabledHint'
  | 'seedAuto'
  | 'seedAutoHint'
  | 'seedGitCommits'
  | 'seedGitCommitsHint'
  | 'seedMaxEntries'
  | 'maxBootTokens'
  | 'maxRuntimeTokens'
  | 'maxSpaceTokens'
  | 'maxViewTokens'
  | 'maxViewTokensHint'
  | 'l1MaxCharsPerLine'
  | 'l1MaxCharsPerLineHint'
  | 'subagentInject'
  | 'subagentInjectHint'
  | 'toolsProfile'
  | 'toolsProfileHint'
  | 'toolsProfileCore'
  | 'toolsProfileFull'
  // ---- 左栏：表单状态 ----
  | 'restartNote'
  | 'save'
  | 'saving'
  | 'discard'
  | 'reset'
  | 'unsaved'
  | 'saved'
  | 'saveFailed'
  | 'readOnly'
  | 'loading'
  | 'unavailable'

export type LocaleDict = Record<LocaleKey, string>

export const zh: LocaleDict = {
  viewTitle: '记忆',
  settingsTitle: '记忆插件参数',
  settingsSubtitle: '默认只显示 7 个常用开关，数值类参数都收在「高级设置」里；不确定怎么设就点预设「推荐」，再点保存。',

  presetTitle: '快速预设',
  presetNote: '预设只是把推荐值填进表单，点「保存」才写进 profile；预设没列出的参数保持你当前的值。',
  presetRecommended: '推荐（日常）',
  presetRecommendedHint: '项目默认值：面板 + 诊断 + git 回溯开，向量检索关，工具精简，L3 不注入，预算 600/1200/800/2000。',
  presetLean: '省 token',
  presetLeanHint: '工具精简、注入预算收紧（400/800/400/1200）、L3 不注入、digest 更晚触发——上下文紧张时用。',
  presetFull: '功能全开',
  presetFullHint: '12 个独立工具 + L3 按 salience 注入 + 空库自动 seed，预算放宽到 800/1600/1000/3000。',
  advancedShow: '高级设置',
  advancedHide: '收起高级设置',
  recommendOn: '推荐：开启',
  recommendCore: '推荐：精简',
  recommendL3Off: '推荐：不注入',
  recommendEmbeddingOff: '推荐：关闭',

  panelTitle: '记忆库',
  panelSubtitle: '只读视图：库状态、诊断记录与跨层检索（L1 流水 / L2 笔记 / L3 事实）。',
  openExternal: '新标签页打开',
  refresh: '刷新',
  readonlyBadge: '只读',
  loadFailed: '面板加载失败：',
  panelRouteMissing:
    '面板路由未注册（HTTP 404）：当前宿主没有 webServer 服务（headless 启动时属正常），或插件版本过旧。',
  renderFailed: '这一栏渲染出错（另一栏仍可用）：',

  statusTitle: '库状态',
  statusUnavailable: '库状态不可用：确认宿主确实提供 /dev-memory 路由（重启插件后重试）。',
  labelRoot: '库根',
  labelLastDigest: '最近 digest',
  labelVcs: '版本回溯',
  labelSearchMode: '检索',
  layerTitle: '记忆分层',
  layerTotal: '合计',
  layerEmpty: '库为空：还没有任何记忆条目。',
  ready: '就绪',
  notReady: '未就绪',
  availabilityEmpty: '空库',
  availabilityUnavailable: '不可用',
  indexStaleHint: '索引快照与库内文档数不一致——下一次检索或状态读取会自动重建。',
  vcsDisabled: '未启用',
  vcsDegraded: '降级',
  vcsOn: 'VCS on',
  embeddingOff: 'BM25',
  embeddingFused: '向量 + BM25',
  embeddingDegraded: '向量降级 BM25',

  diagTitle: '诊断记录',
  diagDisabled: '诊断记录已禁用（diag.enabled=false）。',
  diagTotal: '累计事件',
  diagError: 'error（异常）',
  diagUnexpected: 'unexpected（不符预期）',
  diagInfo: 'info（正常探测）',
  diagEmpty: '暂无异常记录（记录会随使用自动积累）。',

  searchTitle: '检索记忆',
  searchPlaceholder: '检索记忆：跨 L1 流水 / L2 笔记 / L3 事实',
  searchButton: '检索',
  searching: '检索中…',
  searchEmptyQuery: '输入关键词后检索。',
  searchNoHits: '无命中（记忆库中没有相关内容）。',
  searchFailed: '检索失败：',
  layerL1: 'L1 流水',
  layerL2: 'L2 笔记',
  layerL3: 'L3 事实',

  groupDiag: '诊断与异常记录',
  diagEnabled: '启用诊断记录',
  diagEnabledHint: '记录调用异常与不符合预期的行为到 <库>/diag/events.jsonl（实时生效）。',
  diagMaxEvents: '事件保留上限',
  diagMaxEventsHint: '0 = 不限；超过 2 倍上限自动压缩只留最新 N 条（实时生效）。',
  groupNudge: '主动追忆（recall nudge）',
  nudgeEnabled: '启用主动追忆',
  nudgeEnabledHint: '30–240 分钟随机间隔经 agent.followup 温和提醒一次（实时生效）。',
  groupVcs: '版本回溯（git）',
  vcsEnabled: '启用 git 回溯',
  vcsEnabledHint: '关闭后完全跳过 git（实时生效，已有提交历史保留）。',
  vcsAutoCommit: '自动提交',
  vcsAutoCommitHint: '事件驱动自动提交（防抖+计数合并）；关闭则仅边界事件提交。',
  vcsDebounceMs: '防抖窗口（毫秒）',
  vcsBatch: '提交计数阈值（条）',
  groupEmbedding: '向量检索（Ollama，可选）',
  embeddingEnabled: '启用向量检索',
  embeddingEnabledHint: '开启后 L2/L3 写入同步生成向量；检索走向量+BM25 融合（实时生效）。',
  embeddingEndpoint: 'Ollama 地址',
  embeddingModel: '嵌入模型',
  embeddingTimeoutMs: '超时（毫秒）',
  groupDigestRecall: 'digest / recall 细调',
  digestMaxMessages: 'digest 触发消息数',
  recallMinSalience: '注入 top-k 最低 salience',
  l3Inject: 'L3 长期事实注入',
  l3InjectHint:
    '默认「不注入」：L3 的 salience 排序选不出与当前任务相关的事实，会拿老条目占预算；需要时让模型用 devmemory_recall 按需查。下一会话生效。',
  l3InjectOff: '不注入（推荐）',
  l3InjectSalience: '按 salience 取 top-5',
  l3InjectQuery: '按会话首条消息检索',
  groupSeed: '冷启动 seed（项目骨架）',
  seedEnabled: '启用冷启动 seed 能力',
  seedEnabledHint: '库为空时由模型调用，从 git 历史 / package.json / README / 顶层结构生成项目骨架（无 LLM、零成本）。',
  seedAuto: '库为空时自动 seed 一次',
  seedAutoHint: '开启即复刻 Hindsight 的"零配置开箱"；默认关——写库是显式动作，由 skill 引导模型按需调用。下一次会话启动生效。',
  seedGitCommits: '读取提交条数',
  seedGitCommitsHint: 'seed 读最近多少条 git 提交（0 = 不读 git）。',
  seedMaxEntries: '顶层条目上限',
  groupBudgets: '注入预算（字符）',
  maxBootTokens: 'boot 块',
  maxRuntimeTokens: '运行时流水',
  maxSpaceTokens: 'L3 空间',
  maxViewTokens: '会话视图总量',
  maxViewTokensHint: '状态块 + L1 回放 + L3 三块合计上限，按序扣减（防止前一块挤光后面）。',
  l1MaxCharsPerLine: 'L1 单行摘要字数',
  l1MaxCharsPerLineHint: '流水行是提问原文，超长按此字数截断（0 = 不摘要）。注入只保留"哪天问过什么"。',
  subagentInject: '子代理也注入视图',
  subagentInjectHint: '默认关：子代理保留记忆工具但不自动注入状态块/流水/提醒（扇出场景实测零使用）。',
  toolsProfile: '工具暴露面',
  toolsProfileHint: 'core = 5 个高频工具 + 1 个 action 式 admin（省约 1.2k tokens/次调用）；full = v0.6 的 12 个独立工具。改动需重启插件生效。',
  toolsProfileCore: '精简（推荐）',
  toolsProfileFull: '完整（12 工具）',
  restartNote: '库位置（storageDir）属启动期绑定，需编辑配置文件后重启；其余参数保存即生效。现在是单库：全部工作区共用一份记忆。',
  save: '保存',
  saving: '保存中…',
  discard: '丢弃',
  reset: '恢复默认',
  unsaved: '有未保存修改',
  saved: '已保存',
  saveFailed: '保存失败，请重试',
  readOnly: '当前设置文档只读（进程内 memory 模式），请重启后再改。',
  loading: '加载中…',
  unavailable: '表单不可用：宿主未挂载本插件条目，或当前 profile 没有设置服务。',
}

export const en: LocaleDict = {
  viewTitle: 'Memory',
  settingsTitle: 'Memory plugin settings',
  settingsSubtitle:
    'Only the 7 common switches show by default; numeric knobs live under Advanced. If unsure, pick the “Recommended” preset and save.',

  presetTitle: 'Presets',
  presetNote: 'A preset only fills the form with recommended values — Save writes them. Parameters it does not list keep your current value.',
  presetRecommended: 'Recommended',
  presetRecommendedHint: 'Project defaults: panel + diagnostics + git on, vectors off, core tool surface, no L3 injection, budgets 600/1200/800/2000.',
  presetLean: 'Lean tokens',
  presetLeanHint: 'Core tools, tighter budgets (400/800/400/1200), no L3 injection, digest later — for tight context windows.',
  presetFull: 'Everything on',
  presetFullHint: '12 separate tools + L3 by salience + auto-seed on an empty library; budgets raised to 800/1600/1000/3000.',
  advancedShow: 'Advanced settings',
  advancedHide: 'Hide advanced settings',
  recommendOn: 'Recommended: on',
  recommendCore: 'Recommended: core',
  recommendL3Off: 'Recommended: off',
  recommendEmbeddingOff: 'Recommended: off',

  panelTitle: 'Memory library',
  panelSubtitle: 'Read-only: library status, diagnostics, and cross-layer search (L1 stream / L2 notes / L3 facts).',
  openExternal: 'Open in new tab',
  refresh: 'Refresh',
  readonlyBadge: 'Read-only',
  loadFailed: 'Panel failed to load: ',
  panelRouteMissing:
    'Panel route is not registered (HTTP 404): this Host has no webServer service (normal for a headless launch), or the plugin version is stale.',
  renderFailed: 'This column failed to render (the other one still works): ',

  statusTitle: 'Library status',
  statusUnavailable: 'Library status unavailable: make sure the Host serves the /dev-memory route, then reload the plugin and retry.',
  labelRoot: 'Library root',
  labelLastDigest: 'Last digest',
  labelVcs: 'Versioning',
  labelSearchMode: 'Search',
  layerTitle: 'Memory layers',
  layerTotal: 'Total',
  layerEmpty: 'Library is empty: no entries yet.',
  ready: 'Ready',
  notReady: 'Not ready',
  availabilityEmpty: 'Empty',
  availabilityUnavailable: 'Unavailable',
  indexStaleHint: 'The index snapshot does not match the library — the next status read or search rebuilds it.',
  vcsDisabled: 'Disabled',
  vcsDegraded: 'Degraded',
  vcsOn: 'VCS on',
  embeddingOff: 'BM25',
  embeddingFused: 'Vector + BM25',
  embeddingDegraded: 'Vector degraded to BM25',

  diagTitle: 'Diagnostics',
  diagDisabled: 'Diagnostics are disabled (diag.enabled=false).',
  diagTotal: 'Total events',
  diagError: 'error (failures)',
  diagUnexpected: 'unexpected',
  diagInfo: 'info (probes)',
  diagEmpty: 'No abnormal records yet (they accumulate as you use the plugin).',

  searchTitle: 'Search memory',
  searchPlaceholder: 'Search memory across L1 stream / L2 notes / L3 facts',
  searchButton: 'Search',
  searching: 'Searching…',
  searchEmptyQuery: 'Type a keyword first.',
  searchNoHits: 'No hits (nothing relevant in the library).',
  searchFailed: 'Search failed: ',
  layerL1: 'L1 stream',
  layerL2: 'L2 notes',
  layerL3: 'L3 facts',

  groupDiag: 'Diagnostics',
  diagEnabled: 'Enable diagnostics',
  diagEnabledHint: 'Record invocation errors and unexpected behavior to <library>/diag/events.jsonl (live).',
  diagMaxEvents: 'Event retention cap',
  diagMaxEventsHint: '0 = unlimited; above 2× the cap compaction keeps the newest N (live).',
  groupNudge: 'Recall nudge',
  nudgeEnabled: 'Enable proactive reminder',
  nudgeEnabledHint: 'Gentle followup every 30–240 min via agent.followup (live).',
  groupVcs: 'Git versioning',
  vcsEnabled: 'Enable git backtrack',
  vcsEnabledHint: 'Disabling skips git entirely (live; existing history is kept).',
  vcsAutoCommit: 'Auto commit',
  vcsAutoCommitHint: 'Event-driven auto commits (debounced+batched); off = boundary commits only.',
  vcsDebounceMs: 'Debounce window (ms)',
  vcsBatch: 'Commit batch threshold',
  groupEmbedding: 'Vector search (Ollama, optional)',
  embeddingEnabled: 'Enable vector search',
  embeddingEnabledHint: 'Writes generate vectors; search fuses vectors with BM25 (live).',
  embeddingEndpoint: 'Ollama endpoint',
  embeddingModel: 'Embedding model',
  embeddingTimeoutMs: 'Timeout (ms)',
  groupDigestRecall: 'Digest / recall tuning',
  digestMaxMessages: 'Messages before digest',
  recallMinSalience: 'Min salience for boot top-k',
  l3Inject: 'L3 fact injection',
  l3InjectHint:
    'Default “off”: salience ranking cannot tell relevance, so stale facts crowd the budget — let the model call devmemory_recall instead. Takes effect next session.',
  l3InjectOff: 'Off (recommended)',
  l3InjectSalience: 'Top-5 by salience',
  l3InjectQuery: 'Retrieve by first message',
  groupSeed: 'Cold-start seed (project skeleton)',
  seedEnabled: 'Enable cold-start seeding',
  seedEnabledHint:
    'Lets the model generate a project skeleton from git history / package.json / README / top-level layout. No LLM, zero cost.',
  seedAuto: 'Auto-seed when the library is empty',
  seedAutoHint:
    'Turn on to mimic Hindsight’s zero-setup behaviour. Off by default — writing is explicit, driven by the skill. Takes effect on the next session start.',
  seedGitCommits: 'Commits to read',
  seedGitCommitsHint: 'How many recent git commits seed reads (0 = skip git).',
  seedMaxEntries: 'Top-level entry cap',
  groupBudgets: 'Injection budget (chars)',
  maxBootTokens: 'Boot block',
  maxRuntimeTokens: 'Runtime stream',
  maxSpaceTokens: 'L3 space',
  maxViewTokens: 'Session view total',
  maxViewTokensHint: 'Combined cap for status + L1 replay + L3, deducted in order (no block can starve the rest).',
  l1MaxCharsPerLine: 'L1 line summary length',
  l1MaxCharsPerLineHint: 'Stream lines are raw prompts; longer ones are cut at this many chars (0 = no summary).',
  subagentInject: 'Inject view into subagents',
  subagentInjectHint: 'Off by default: subagents keep the memory tools but get no auto-injected status/stream/reminder.',
  toolsProfile: 'Tool surface',
  toolsProfileHint: 'core = 5 hot tools + one action-style admin (saves ~1.2k tokens per call); full = the 12 separate tools. Restart the plugin to apply.',
  toolsProfileCore: 'Core (recommended)',
  toolsProfileFull: 'Full (12 tools)',
  restartNote:
    'Library location (storageDir) is a boot-time binding — edit the config file and restart. Other settings apply on save. One library is shared by every workspace.',
  save: 'Save',
  saving: 'Saving…',
  discard: 'Discard',
  reset: 'Reset',
  unsaved: 'Unsaved changes',
  saved: 'Saved',
  saveFailed: 'Save failed, retry',
  readOnly: 'Settings document is read-only (in-process memory mode); restart to edit.',
  loading: 'Loading…',
  unavailable: 'Form unavailable: the Host does not mount this plugin entry, or this profile has no settings service.',
}
