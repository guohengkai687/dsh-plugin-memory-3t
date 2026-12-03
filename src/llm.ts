/**
 * llm.ts — 演化用的最小 LLM 调用层（v0.10.0 P1）。
 *
 * 目标：周演化里的「提炼 / 语义合并」可以调用模型，且**默认就用当前会话正在用的模型**
 * （`agent.session.header.config = { provider, model }`）。
 *
 * 约束：
 * - 本插件零运行时依赖，不 import `@deepseek-ai/dsh-llm`；只需 `ctx.llm.stream()` 的
 *   最小形状（`{ provider, model, messages, system?, maxTokens?, signal? }`），
 *   返回异步分片流（`text-delta` / `finish`）。
 * - 没有可用模型时返回 `null` 客户端，调用方回退到启发式，**绝不因为 LLM 不可用而中断演化**。
 * - 每次调用都有超时与协作取消；错误只向上抛一次，由调用方决定 fail-open。
 */

/** 模型路由（provider + model 二元组）。 */
export interface LlmRoute {
  provider: string
  model: string
}

/** 一次补全请求。 */
export interface LlmRequest {
  system: string
  prompt: string
  maxTokens?: number
  timeoutMs?: number
}

/** 演化引擎看到的客户端形状（测试可注入假客户端）。 */
export interface LlmClient {
  /** 实际使用的路由（createLlmClient 在没有可用模型时返回 null，故此处非空）。 */
  readonly route: LlmRoute
  /** 路由来源：session（当前会话模型）/ config（显式配置）。 */
  readonly source: 'session' | 'config'
  /**
   * 调用所属会话 id（v0.10.4）。opencode-go 等 provider 要求请求带
   * `x-opencode-session` 路由头，否则返回 400 `MissingSessionID`；
   * 宿主 dsh-llm-pi-ai 会从 stream options 的 `sessionId` 生成该头。
   */
  readonly sessionId?: string | undefined
  complete(request: LlmRequest): Promise<string>
}

/** DSH `llm` 服务的最小形状（运行时由宿主提供；真实 API 是 prepareCall + call.stream）。 */
export interface LlmPreparedCall {
  config: Record<string, unknown>
  stream(options: Record<string, unknown>): AsyncIterable<Record<string, unknown>>
}

export interface LlmServiceLike {
  prepareCall(config: Record<string, unknown>, signal?: AbortSignal): Promise<LlmPreparedCall>
  listProviders?(): Array<{ id?: string; provider?: string }>
}

export interface LlmClientOptions {
  service: unknown
  /** 配置里显式指定的路由（`evolve.llm`）。 */
  explicit?: { provider?: string | null; model?: string | null } | undefined
  /** 当前会话的路由（`agent.session.header.config` / `agent.options`）。 */
  session?: LlmRoute | undefined
  /** 当前会话 id（`agent.session.id`），透传给 provider 作路由头。 */
  sessionId?: string | undefined
  defaultMaxTokens?: number
  defaultTimeoutMs?: number
}

export const LLM_MAX_TOKENS_DEFAULT = 800
export const LLM_TIMEOUT_MS_DEFAULT = 60_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonEmpty(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

/** 从会话对象里读当前模型路由：`agent.session.header.config.{provider,model}`。 */
export function sessionRouteOf(agent: unknown): LlmRoute | undefined {
  if (!isRecord(agent)) return undefined
  const session = isRecord(agent.session) ? agent.session : undefined
  const header = session !== undefined && isRecord(session.header) ? session.header : undefined
  // v0.10.3：不同 DSH 版本把会话模型放在不同位置，逐层找第一个 provider+model 齐全的配置。
  // 实测（2026-12-03，headless 探针）：session.header 只有 {version,id,createdAt,cwd,isSeeded}，
  // 真正的路由在 **agent.options = { provider, model }**。
  const candidates: unknown[] = [
    header !== undefined ? header.config : undefined,
    session !== undefined ? session.config : undefined,
    agent.config,
    agent.options,
  ]
  for (const candidate of candidates) {
    if (!isRecord(candidate)) continue
    const provider = nonEmpty(candidate.provider)
    const model = nonEmpty(candidate.model)
    if (provider !== null && model !== null) return { provider, model }
  }
  return undefined
}

/** 解析路由：显式配置 > 当前会话 > 宿主已注册的第一个 provider（不猜模型名）。 */
export function resolveRoute(options: LlmClientOptions): { route: LlmRoute | null; source: 'session' | 'config' | 'none' } {
  const explicitProvider = nonEmpty(options.explicit?.provider)
  const explicitModel = nonEmpty(options.explicit?.model)
  if (explicitProvider !== null && explicitModel !== null) {
    return { route: { provider: explicitProvider, model: explicitModel }, source: 'config' }
  }
  if (options.session !== undefined) return { route: { ...options.session }, source: 'session' }
  return { route: null, source: 'none' }
}

/** 仅当宿主提供 `llm` 服务、且能解析出完整路由时才构造客户端。 */
export function createLlmClient(options: LlmClientOptions): LlmClient | null {
  const service = options.service
  if (!isRecord(service) || typeof service.prepareCall !== 'function') return null
  const { route, source } = resolveRoute(options)
  if (route === null) return null
  const resolvedSource: 'session' | 'config' = source === 'config' ? 'config' : 'session'
  const llm = service as unknown as LlmServiceLike
  const maxTokensDefault = options.defaultMaxTokens ?? LLM_MAX_TOKENS_DEFAULT
  const timeoutDefault = options.defaultTimeoutMs ?? LLM_TIMEOUT_MS_DEFAULT

  const sessionId = nonEmpty(options.sessionId) ?? undefined
  return {
    route,
    source: resolvedSource,
    sessionId,
    async complete(request: LlmRequest): Promise<string> {
      const timeoutMs = request.timeoutMs ?? timeoutDefault
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        // 宿主的正规入口：先 prepareCall（按 provider/model 绑定适配器），再 stream
        const call = await llm.prepareCall(
          { provider: route.provider, model: route.model, maxTokens: request.maxTokens ?? maxTokensDefault },
          controller.signal,
        )
        const chunks = call.stream({
          ...call.config,
          // opencode-go 等 provider 必需：会话级路由头（由 pi-ai 转成 x-opencode-session）
          ...(sessionId === undefined ? {} : { sessionId }),
          system: request.system,
          messages: [{ role: 'user', content: [{ type: 'text', text: request.prompt }] }],
          signal: controller.signal,
        })
        let text = ''
        for await (const chunk of chunks) {
          const type = nonEmpty(chunk.type)
          if (type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
          else if (type === 'finish') {
            const reason = isRecord(chunk.reason) ? chunk.reason : {}
            const kind = nonEmpty(reason.kind)
            if (kind === 'error' || kind === 'aborted') {
              const failure = isRecord(reason.failure) ? reason.failure : {}
              const message = nonEmpty(failure.message) ?? kind
              throw new Error(`llm ${kind}: ${message}`)
            }
          }
        }
        return text
      } finally {
        clearTimeout(timer)
      }
    },
  }
}

/** 插件上下文里取 llm 服务的最小形状（见 index.ts 的 PluginContext）。 */
export interface LlmHostContext {
  get?(name: string, strict?: boolean): unknown
  [key: string]: unknown
}

/**
 * v0.10.1：安全取宿主 llm 服务。
 *
 * Cordis 对**未声明 inject** 的服务做属性访问会直接抛
 * `cannot get property "llm" without inject`；v0.10.0 正是因此在会话启动时抛出，
 * 把周演化懒触发整体中断（实机上 14 天没跑）。这里优先走 Cordis 反射读
 * `ctx.get('llm')`，失败再退化为属性访问并吞掉异常——拿不到就当"没有模型"，
 * 由调用方回退启发式。
 */
function resolveLlmFrom(node: unknown): unknown {
  if (node === null || typeof node !== 'object') return undefined
  const host = node as LlmHostContext
  if (typeof host.get === 'function') {
    try {
      const viaGet = host.get('llm')
      if (viaGet !== undefined && viaGet !== null) return viaGet
    } catch {
      // 反射不可用（headless stub）：继续尝试属性访问
    }
  }
  try {
    const viaProp = host.llm
    if (viaProp !== undefined && viaProp !== null) return viaProp
  } catch {
    // 未声明 inject 时属性访问会抛错 → 视为该层没有服务
  }
  return undefined
}

/**
 * v0.10.3：安全取宿主 llm 服务，支持 agent 作用域。
 *
 * 实测（v0.10.0–0.10.2）根 ctx 上拿不到 llm：周报 4 次都是 `llm.source = "none"`，
 * 而 DSH 的 llm 服务挂在 agent 作用域（`agent.ctx`）。这里依次探测
 * 目标自身 → `target.agent` → `agent.ctx` → `target.ctx`，任一层拿到即返回。
 */
export function resolveLlmService(target: unknown): unknown {
  const direct = resolveLlmFrom(target)
  if (direct !== undefined) return direct
  if (target === null || typeof target !== 'object') return undefined
  const record = target as Record<string, unknown>
  const agent = record.agent
  if (agent !== null && typeof agent === 'object') {
    const fromAgent = resolveLlmFrom(agent)
    if (fromAgent !== undefined) return fromAgent
    const fromAgentCtx = resolveLlmFrom((agent as Record<string, unknown>).ctx)
    if (fromAgentCtx !== undefined) return fromAgentCtx
  }
  // 兜底：显式走 reflect / root（部分宿主把 get 混入 ctx.reflect 而非 ctx 本身）
  for (const node of [record.ctx, record.reflect, record.root]) {
    if (node === null || typeof node !== 'object') continue
    const probe = node as Record<string, unknown>
    const fromNode = typeof probe.get === 'function' ? (() => {
      try {
        return (probe.get as (name: string) => unknown).call(node, 'llm')
      } catch {
        return undefined
      }
    })() : resolveLlmFrom(node)
    if (fromNode !== undefined && fromNode !== null) return fromNode
  }
  return undefined
}

/**
 * 从模型输出里提取第一个 JSON 值（允许 ```json 围栏、前后废话）。
 * 解析失败返回 null，调用方据此回退启发式。
 */
export function extractJson<T = unknown>(text: string): T | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/iu.exec(text)
  const candidate = (fenced?.[1] ?? text).trim()
  const start = candidate.search(/[[{]/u)
  if (start < 0) return null
  const opener = candidate[start]
  const closer = opener === '{' ? '}' : ']'
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < candidate.length; index += 1) {
    const char = candidate[index]
    if (escaped) {
      escaped = false
      continue
    }
    if (char === '\\') {
      escaped = true
      continue
    }
    if (char === '"') {
      inString = !inString
      continue
    }
    if (inString) continue
    if (char === opener) depth += 1
    else if (char === closer) {
      depth -= 1
      if (depth === 0) {
        try {
          return JSON.parse(candidate.slice(start, index + 1)) as T
        } catch {
          return null
        }
      }
    }
  }
  return null
}
