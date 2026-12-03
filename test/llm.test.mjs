import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createLlmClient, extractJson, resolveLlmService, resolveRoute, sessionRouteOf } from '../dist/llm.js'

/** 造一个最小宿主 llm 服务：prepareCall 回显 config，stream 吐给定分片。 */
function fakeService(chunks, seen = []) {
  return {
    async prepareCall(config) {
      seen.push(config)
      return {
        config: { ...config, purpose: 'test' },
        async *stream(options) {
          seen.push(options)
          for (const chunk of chunks) yield chunk
        },
      }
    },
  }
}

test('llm(v0.10.0): extractJson 支持围栏/嵌套/前缀废话，坏输入返回 null', () => {
  assert.deepEqual(extractJson('```json\n[{"a":1}]\n```'), [{ a: 1 }])
  assert.deepEqual(extractJson('好的，结果如下：{"x":{"y":2}} 完毕'), { x: { y: 2 } })
  assert.equal(extractJson('没有任何 JSON'), null)
  assert.equal(extractJson('[1,2'), null)
})

test('llm(v0.10.0): sessionRouteOf 读 agent.session.header.config', () => {
  assert.deepEqual(sessionRouteOf({ session: { header: { config: { provider: 'deepseek', model: 'deepseek-chat' } } } }), {
    provider: 'deepseek',
    model: 'deepseek-chat',
  })
  assert.equal(sessionRouteOf({ session: { header: { config: { provider: 'deepseek' } } } }), undefined)
  assert.equal(sessionRouteOf(undefined), undefined)
})

test('llm(v0.10.3): sessionRouteOf 兜底 agent.options（实测 headless header 无 config）', () => {
  // 真实形态：session.header = { version, id, createdAt, cwd, isSeeded }，路由在 agent.options
  const agent = { session: { header: { version: 1, id: 's-1', createdAt: '2026-12-03T00:00:00.000Z', cwd: 'D:/ws', isSeeded: false } }, options: { provider: 'deepseek-official', model: 'deepseek-flash' } }
  assert.deepEqual(sessionRouteOf(agent), { provider: 'deepseek-official', model: 'deepseek-flash' })
  // header.config 优先于 agent.options
  assert.deepEqual(
    sessionRouteOf({ ...agent, session: { header: { config: { provider: 'a', model: 'b' } } } }),
    { provider: 'a', model: 'b' },
  )
  // session.config 次之
  assert.deepEqual(
    sessionRouteOf({ session: { config: { provider: 'c', model: 'd' } }, options: { provider: 'a', model: 'b' } }),
    { provider: 'c', model: 'd' },
  )
  // options 里缺 model → undefined
  assert.equal(sessionRouteOf({ options: { provider: 'x' } }), undefined)
})

test('llm(v0.10.0): resolveRoute 显式配置 > 会话 > none', () => {
  const explicit = resolveRoute({
    service: {},
    explicit: { provider: 'p', model: 'm' },
    session: { provider: 's', model: 'sm' },
  })
  assert.equal(explicit.source, 'config')
  assert.deepEqual(explicit.route, { provider: 'p', model: 'm' })

  const session = resolveRoute({ service: {}, explicit: { provider: '', model: null }, session: { provider: 's', model: 'sm' } })
  assert.equal(session.source, 'session')
  assert.deepEqual(session.route, { provider: 's', model: 'sm' })

  assert.equal(resolveRoute({ service: {} }).route, null)
})

test('llm(v0.10.0): createLlmClient 在缺服务/缺路由时返回 null', () => {
  assert.equal(createLlmClient({ service: undefined, session: { provider: 'p', model: 'm' } }), null)
  assert.equal(createLlmClient({ service: {}, session: { provider: 'p', model: 'm' } }), null)
  assert.equal(createLlmClient({ service: fakeService([]), session: undefined, explicit: null }), null)
})

test('llm(v0.10.0): complete 走 prepareCall + stream，拼接 text-delta', async () => {
  const seen = []
  const service = fakeService(
    [
      { type: 'text-delta', text: '你好' },
      { type: 'text-delta', text: '，记忆' },
      { type: 'finish', reason: { kind: 'stop' } },
    ],
    seen,
  )
  const client = createLlmClient({ service, session: { provider: 'deepseek', model: 'deepseek-chat' } })
  assert.ok(client !== null)
  assert.equal(client.source, 'session')
  const text = await client.complete({ system: 'sys', prompt: 'q' })
  assert.equal(text, '你好，记忆')
  assert.deepEqual(seen[0], { provider: 'deepseek', model: 'deepseek-chat', maxTokens: 800 })
  assert.equal(seen[1].system, 'sys')
  assert.equal(seen[1].messages[0].content[0].text, 'q')
  assert.equal(seen[1].purpose, 'test', 'prepareCall 的 config 要展开进 stream 选项')
})

test('llm(v0.10.4): sessionId 透传进 stream 选项（opencode-go 需要 x-opencode-session 头）', async () => {
  const seen = []
  const service = fakeService([{ type: 'finish', reason: { kind: 'stop' } }], seen)
  const client = createLlmClient({
    service,
    session: { provider: 'opencode-go', model: 'deepseek-v4-flash' },
    sessionId: 'session-abc',
  })
  assert.ok(client !== null)
  assert.equal(client.sessionId, 'session-abc')
  await client.complete({ system: 'sys', prompt: 'q' })
  assert.equal(seen[1].sessionId, 'session-abc', 'stream 选项要带 sessionId，否则 provider 报 400 MissingSessionID')

  // 没有会话 id 时不应凭空塞一个 undefined 字段
  const seen2 = []
  const client2 = createLlmClient({ service: fakeService([{ type: 'finish', reason: { kind: 'stop' } }], seen2), session: { provider: 'p', model: 'm' } })
  assert.ok(client2 !== null)
  await client2.complete({ system: 'sys', prompt: 'q' })
  assert.equal('sessionId' in seen2[1], false)
})

test('llm(v0.10.0): finish=error 抛错（供调用方回退启发式）', async () => {
  const service = fakeService([{ type: 'finish', reason: { kind: 'error', failure: { code: 'x', message: '额度用尽' } } }])
  const client = createLlmClient({ service, explicit: { provider: 'p', model: 'm' } })
  assert.ok(client !== null)
  await assert.rejects(() => client.complete({ system: 's', prompt: 'q' }), /额度用尽/u)
})

test('llm(v0.10.1): resolveLlmService 优先反射读，属性访问抛错也不能外泄', () => {
  const service = { prepareCall: async () => ({ config: {}, async *stream() {} }) }

  // 1) Cordis 反射可用：ctx.get('llm') 命中
  assert.equal(resolveLlmService({ get: () => service }), service)
  // 2) 反射拿不到 + 属性访问直接抛（未声明 inject 的真实行为）→ undefined，绝不抛
  const hostile = { get: () => undefined }
  Object.defineProperty(hostile, 'llm', {
    get() {
      throw new Error('cannot get property "llm" without inject')
    },
  })
  assert.equal(resolveLlmService(hostile), undefined)
  // 3) 没有 get 的普通对象：退回属性访问
  assert.equal(resolveLlmService({ llm: service }), service)
  // 4) 反射本身抛错也不外泄
  assert.equal(
    resolveLlmService({
      get() {
        throw new Error('inactive context')
      },
      llm: service,
    }),
    service,
  )
  // 5) 非对象输入
  assert.equal(resolveLlmService(null), undefined)
  assert.equal(resolveLlmService('x'), undefined)
})

test('llm(v0.10.3): resolveLlmService 支持 agent 作用域（实测 llm 只挂在 agent.ctx）', () => {
  const service = { prepareCall: async () => ({ config: {}, async *stream() {} }) }

  // agent.ctx 用反射读（Cordis 正规入口）
  assert.equal(resolveLlmService({ agent: { ctx: { get: () => service } } }), service)
  // agent.ctx 用属性访问
  assert.equal(resolveLlmService({ agent: { ctx: { llm: service } } }), service)
  // agent 自身挂 llm
  assert.equal(resolveLlmService({ agent: { llm: service } }), service)
  // 插件自身 ctx
  assert.equal(resolveLlmService({ ctx: { llm: service } }), service)
  // 全都没有 → undefined（调用方回退启发式）
  assert.equal(resolveLlmService({ agent: {} }), undefined)
  // agent.ctx 未声明 inject 抛错也不能外泄
  const hostile = { agent: { ctx: {} } }
  Object.defineProperty(hostile.agent.ctx, 'llm', {
    get() {
      throw new Error('cannot get property "llm" without inject')
    },
  })
  assert.equal(resolveLlmService(hostile), undefined)
})
