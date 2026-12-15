import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { mergeConfig } from '../dist/config.js'
import { renderBootBlock, renderStatusBlock } from '../dist/render.js'
import { MemoryStore } from '../dist/store.js'

function makeStore(ws, extra = {}) {
  return new MemoryStore(mergeConfig({ storageDir: '.memory', vcs: { enabled: false }, ...extra }), { baseDir: ws })
}

test('guard: 三态可用性 empty → ok → unavailable（降级 ≠ 空库）', async () => {
  const ws = await mkdtemp(join(tmpdir(), 'dm3t-avail-'))
  const store = makeStore(ws)
  try {
    await store.init()

    const empty = await store.status()
    assert.equal(empty.availability, 'empty', '空库应为 empty')
    assert.equal(empty.firstRun, true)

    await store.remember({ kind: 'context', content: '一条已确认的事实', tags: ['t'] })
    const ok = await store.status()
    assert.equal(ok.availability, 'ok')
    assert.equal(ok.firstRun, false)

    // 故障标记：首个原因胜出（幂等），且三态切到 unavailable
    store.markUnavailable('测试注入的故障')
    store.markUnavailable('第二个原因应被忽略')
    assert.equal(store.unavailableReason, '测试注入的故障')
    const bad = await store.status()
    assert.equal(bad.availability, 'unavailable')
    assert.equal(bad.unavailableReason, '测试注入的故障')
    assert.equal(bad.firstRun, false, 'unavailable 不应被当成 firstRun 语义')

    // 渲染层必须把"降级"讲清楚，且不得同时声称"空库"
    // v0.8.0（B1）：boot 块恒定（逐请求注入，不能带随会话变化的库状态），告警下放到 status 块
    const boot = renderBootBlock(2000)
    assert.ok(!boot.includes('不可用'), 'boot 块不得含库状态告警')
    const statusBlock = renderStatusBlock(bad, 2000)
    assert.ok(statusBlock.includes('不可用'), statusBlock)
    assert.ok(!statusBlock.includes('冷启动'), 'unavailable 不得同时提示"空库/冷启动"')
  } finally {
    await rm(ws, { recursive: true, force: true })
  }
})

// v0.12.0：原「库根来源守卫」用例已删除——单库架构下库根恒为 ~/.memory，
// "按进程 cwd 建出跑偏的库"这一失效模式不存在，守卫连同 setWriteGuard / writeGuardReason 一起移除。

