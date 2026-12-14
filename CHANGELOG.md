# Changelog

本文件记录 dsh-plugin-memory-3t 的版本变更。版本号与 `package.json` / `src/shared.ts`
的 `PLUGIN_VERSION` 一致（`test/version.test.mjs` 断言），发版打 `v<version>` tag。

## v0.10.5 — 2026-12-14

**主题：10 天观察期后的三个小修**（数据来自 12-03 → 12-14 实机周报）：

### 0) 顺手发现的真问题：已安装实例的配置来自 bundle 层，不是代码默认值
第一次改完默认值后实测 `devmemory_recall`（不传 maxResults）仍返回 10 条/层——原因是插件自带的 `cordis.patch.yml`（bundle 层）里**显式写着** `recall.defaultLimit: 10`，它会覆盖 `DEFAULT_CONFIG`。已同步改成 5（并加注释说明缘由）。这也解释了 v0.10.3 改 `evolve.windowDays`/`minEvidence` 为什么能生效——那两处 patch 层里没有旧值。**教训：改默认值必须同时检查 `cordis.patch.yml`。**

### 1) 召回默认条数 10 → 5，L3 注入 top-k 5 → 3
实测 8 条回放样本：`hit@5 100%` 但 `waste@5 91%` —— 前 5 条里 4 条是低分尾部命中（BM25 长尾噪声），既费 token 也不利于模型判断。把 `recall.defaultLimit` 降到 5、注入用的 `L3_TOP_K` 降到 3；需要更多时仍可在工具入参里显式传 `limit`。

### 2) 周演化"本轮没跑"记一条 info 诊断
12-10 本该到期却没有产生演化，事后无法回溯原因。新增 `evolutionSkipReason(state, config, now)`：每个会话启动边把判定结果落 `diag`（`origin=evolve`），写明是「开关关闭 / 上一轮租约未过期 / 未到期（已过 X 天，还需约 Y 小时）」。`evolutionDue()` 改为它的布尔投影，语义不变。

### 3) meta.counters 精确对齐（可增可减）
v0.8.0 的 `reconcileCounters()` 只向上修正，归档/删除后计数长期虚高（实测 `entriesTotal 67` vs 实际 60，差的是 7 条已归档条目）。现在每次打开库都按磁盘现状重算 `entriesTotal` / `notedTotal` / `linksTotal`（互链按 `links` 总和 ÷2 计对数），可以回落。

**测试**：`test/evolve.test.mjs` 新增 `evolutionSkipReason` 用例；`test/store.test.mjs` 新增「归档后 counters 回落」用例；`test/meta.test.mjs` 的 v1 迁移用例改为断言 counters 按实际库对齐。全量 **233 tests / 233 pass / 0 fail / 0 skip**。

## v0.10.4 — 2026-12-03

**主题：LLM 调用真正跑通（opencode-go 会话头）**。v0.10.3 修好了「路由取不到」（路由在 `agent.options`），但实机演化仍回退启发式，周报写：

```
- 使用：是；来源：session；路由：opencode-go/deepseek-v4.1-flash
- 调用 1 次，失败 1 次
- reflect: LLM 提炼失败，回退启发式：llm error: 400: {"type":"MissingSessionID",
  "message":"Request is missing x-opencode-session and cannot be routed efficiently."}
```

**根因**：opencode-go 的 provider 要求每个请求带 `x-opencode-session` 路由头（`@earendil-works/pi-ai/dist/providers/opencode-headers.js`），而宿主 `dsh-llm-pi-ai` 只在 **stream options 带 `sessionId`** 时才生成该头；DSH 自己的 agent-loop 正是在请求里塞 `sessionId: this.session.id`。本插件自己拼 stream options，漏了它。

**修复**：`src/llm.ts` 的 `LlmClientOptions` 增 `sessionId`，`complete()` 把它透传进 `call.stream({ ...call.config, sessionId, ... })`；`LlmClient` 暴露只读 `sessionId` 便于诊断。`src/index.ts` 在 `handleSessionStart` 记录 `latestSessionId`（`sessionIdOf(agent)`），懒触发与 `llmFactory` 都带上。

**验证**（headless + `--patch` 探针，真实宿主上下文）：
- 修前：`使用：是 / 调用 1 次，失败 1 次 / MissingSessionID` → 回退启发式。
- 修后：`提炼模式：LLM（当前会话模型），草案 2 条`、`使用：是；来源：session；路由：deepseek-official/deepseek-flash`、`调用 1 次，失败 0 次`、`consolidate 新增 2`、git 提交 `[evolve] weekly 2026-12-03`。

**测试**：`test/llm.test.mjs` 新增 1 例（`sessionId` 透传进 stream 选项；无会话 id 时不塞 `undefined` 字段）。全量 **231 tests / 231 pass / 0 fail / 0 skip**。

**升级注意**：桌面应用需重启才会加载 v0.10.4；重启后若 `evolve.lastRunAt` 已到期就会立刻用当前会话模型跑一轮，可在新生周报里看到 `调用 1 次，失败 0 次`。

## v0.10.3 — 2026-12-03

**主题：周演化实机复盘后的配置与行为修正**——12 天实机数据显示 4 次周报的 LLM 全是 `source:none`（LLM 提炼从未生效），dry-run 预览会把真实演化推迟一周，周报声称的 `[evolve]` 提交实际 0 条，多会话日的低频工作区经常空转。本轮全部在本地修复与冒烟，**未推送 GitHub**。

### 配置调整

- `evolve.windowDays` 默认 7 → **30**：单人/低频工作区一周可能只有 1 个会话日，7 天窗口常常只扫到 1 份流水、凑不出 2 个来源。
- `evolve.harvest.minEvidence` 默认 2 → **1**：同话题聚类后仍常只有 1 个来源，硬性要求 2 个导致永远没有候选。

### 修复

- **LLM 服务解析（真 bug）**：实体机周报 4 次 `source:"none"`。根因是 llm 服务挂在 agent 作用域，根 `ctx` 取不到。`resolveLlmService()` 现按 目标 → `target.agent` → `agent.ctx` → `target.ctx` 依次探测（反射读优先、属性访问兜底、异常不外泄）；`handleSessionStart` 缓存 `latestLlmService`，懒触发与手动 `op=evolve` 都用它；另加 `ctx.reflect`/`ctx.root` 兜底探测、会话路由按 `session.header.config → session.config → agent.config → **agent.options**` 多路径解析（2026-12-03 用 headless 实机探针确认：DSH 的 `session.header` 只有 `{version,id,createdAt,cwd,isSeeded}`，真正的 `{provider,model}` 在 `agent.options` 里）；拿不到模型时记一条 info 日志**并落一条 info 诊断**（`origin=evolve`，写明 service/route 哪一层缺失），实机排查不用翻进程日志（`src/llm.ts`、`src/index.ts`）。
- **dry-run 推进调度状态（真 bug）**：`runEvolution()` 原来无条件 `updateEvolveState({ lastRunAt, runs+1 })`，预览一次就把真实演化推迟一个周期（实机：dryRun 后 `runs 5→6`）。现在 dryRun 直接返回报告：不占租约、不写 `running`、不改 `lastRunAt/runs`（`src/evolve.ts`）。
- **`[evolve]` 提交从未产生（真 bug）**：演化写入先被防抖 `[dev-memory] auto` 提交抢走，等 `flushVcs('[evolve] …')` 时 pending 已为 0 直接返回 null。`GitVcs` 新增 `beginCommitLabel()/endCommitLabel()`：标签激活期间 `record()` 只累积、不触发防抖提交，`flushInner()` 用标签当 commit message；`runEvolution()` 用标签包住整轮演化，收尾 flush 出一条真正的 `[evolve]` 提交（`src/vcs.ts`、`src/store.ts`、`src/evolve.ts`）。
- **LLM 返回空数组被当成失败（真 bug）**：`reflectWithLlm()` 原来在模型输出 `[]`（= 本周没有值得长期保留的内容）时抛错，触发回退启发式，把模型明确判定"不值得留"的候选又写成 L3。现在空数组是合法结果：`drafts=0`、`mode:'llm'`、不写库，周报标注「LLM 判断本周没有值得长期保留的内容」（`src/evolve.ts`）。
- **指标口径**：周报里 `标签覆盖率 coverage` 实际是「新增条目命中已有条目的比例」，改名 **合并覆盖率（命中已有条目比例，非标签覆盖）**；`hit@5` 增加回放样本数（如 `hit@5（回放召回，2 条样本）`），避免把 1~2 条样本当稳定指标（`src/evolve.ts`）。

### 测试

- `test/llm.test.mjs` 新增 2 例（agent 作用域四种取法 + 未声明 inject 抛错不外泄；`sessionRouteOf` 兜底 `agent.options` 与 header.config/session.config 优先级）。
- `test/vcs.test.mjs` 新增 1 例（提交标签抑制防抖提交、flush 用标签消息、释放后恢复常规提交）。
- `test/evolve.test.mjs` 更新：dry-run 不再计入 `runs`（断言 1 而非 2）、周报断言适配新指标文案；新增 1 例（LLM 返回 `[]` 不回退启发式）。
- 全量 **230 tests / 230 pass / 0 fail / 0 skip**。

### 升级与观察建议

- 本轮**只在本地构建冒烟**，未推送 GitHub；重启 DSH 后生效。
- 重启后第一次会话启动会因 `windowDays=30` 把最近 30 天的流水重新纳入 harvest，可能首次产出若干 L3 与一条 `[evolve]` 提交；建议先 `devmemory_admin(op="evolve", dryRun=true)` 看报告，再放开正式运行。

## v0.10.2 — 2026-11-11

**主题：修 v0.10.1 带出来的一处平台相关回归**——v0.10.1 的 CI 在 Linux runner 上失败，原因是兜底候选路径用了 `path.join`，在非 Windows 上分隔符变成 `/`，候选变成 `C:\Program Files/Git/cmd/git.exe`（本机 Windows 测不出来，因为默认分隔符就是 `\`）。

### 修复

- `gitCandidatePaths()` 改为显式拼装 `\\Git\\cmd\\git.exe`（先去掉 base 尾部分隔符），与宿主平台无关，任何平台都产出 Windows 风格路径（`src/vcs.ts`）；同时移除已不再使用的 `join` import。
- 补充断言：带尾部分隔符的 base 不产生重复分隔符。

## v0.10.1 — 2026-11-11

**主题：修复 v0.10.0 引入的两个实机故障**——上线 14 天里，周演化一次都没跑成，版本回溯也从某次重启开始静默降级。两处都在诊断里留了痕，趁 12 天复盘一并修掉。

### 修复

- **llm 服务取值方式（根因）**：`src/index.ts` 原来直接读 `ctx.llm`，而本插件 `inject` 声明里没有 `llm` —— Cordis 对未声明 inject 的服务做属性访问会抛 `cannot get property "llm" without inject`。这行代码在会话启动边的「周演化懒触发」里，异常冒泡到外层 catch（还被打成「会话视图装载失败」），于是**演化整块被跳过**：`meta.json#evolve.lastRunAt` 停在 2026-10-28，14 天 `runs` 一直是 1。现改为 `resolveLlmService(ctx)`：优先 Cordis 反射读 `ctx.get('llm')`，再退化到属性访问并吞掉异常，拿不到按"没有模型"走启发式（`src/llm.ts`）。
- **触发点隔离**：周演化懒触发单独包 try/catch，失败只记 `周演化触发失败（降级）`，不再影响会话启动边的其余步骤。
- **手动 op=evolve 同样防御**：`llmFactory` 内部包 try/catch，宿主拒绝访问时返回 null（走启发式）。
- **Windows PATH 缺 git**：`GitVcs.probe()` 原来只试 `git`（默认名）。桌面快捷方式/服务启动的 DSH 进程 PATH 常不含 Git，导致 `available:false`、版本回溯**静默降级**（本机实况：11-11 的 `runtime/2026-11-11.md` 与 `meta.json` 改动一直没提交）。现 `gitCandidatePaths()` 兜底 `%ProgramFiles%\Git\cmd\git.exe`、`%ProgramFiles(x86)%\Git\cmd\git.exe`、`%LOCALAPPDATA%\Programs\Git\cmd\git.exe`；探测成功后缓存实际路径。显式注入的假 git（测试降级路径）不参与兜底。

### 测试

- `test/llm.test.mjs` 新增 1 例（反射优先、属性访问抛错不外泄、反射自身抛错仍能回退、非对象输入）。
- `test/vcs.test.mjs` 新增 1 例（三个候选路径、非 Windows 返回空、环境变量缺失不产坏路径）。
- 全量 **226 tests / 226 pass / 0 fail / 0 skip**。

### 升级后

- 重启 DSH 后，`devmemory_status` 的 `vcs.available` 应恢复 `true`，`diag.recent` 里的 `cannot get property "llm" without inject` 不再出现。
- 下一轮会话启动会补跑周演化（`lastRunAt` 仍是 10-28，早已到期）。

## v0.10.0 — 2026-10-28

**主题：周演化 P1–P3**——把「无 LLM 闭环」升级成「用当前会话大模型提炼与判重、用回放指标自调阈值、顺手互链与自检」的闭环。设计文档：`docs/design/DESIGN-evolve-v0.9.md`；运维指南：`docs/evolve.md`。

### 新增

- **P1 LLM 提炼**（`src/llm.ts` + `src/evolve.ts#reflectWithLlm`）：默认 `reflect: 'llm'`，走宿主 `ctx.llm.prepareCall({provider,model,maxTokens}, signal)` → `call.stream({...call.config, system, messages, signal})`，路由取**当前会话模型**（`agent.session.header.config`），可用 `config.evolve.llm.{provider,model}` 覆盖。模型只回 JSON 数组（`index/kind/summary/content/tags`），解析用 `extractJson`（容忍 ```json 围栏与前后废话）；越界 index、空 summary、坏 JSON 一律丢弃。无服务/无路由/超时/额度失败 → **自动回退启发式**并记 `report.llm.failures`，不计入演化错误。
- **P1 语义判重**：字面相似度落在 `[0.3, dedupeThreshold)` 且 `semanticMerge: true` 时，让模型答 `MERGE`/`KEEP`（单轮 ≤5 次），MERGE 记 `how: 'semantic'`。
- **P2 回放评估**（`evaluate`）：本周真实用户提问（≤8 条）回放进 `recall(q, { maxResults: 5, touch: false })`，得 `hit@5` 与 `waste@5`；**回放不增 `accesses`**，避免自证式污染。
- **P2 阈值调参**（`tune`，默认关）：按指标 ±10% 调 `minScore`，单次 ≤`maxDelta`（0.2），比上轮 `hit@5` 降 >0.02 回滚基线；历史存 `meta.json#evolve.tuning`（最近 20 条）。
- **P3 互链**：活跃条目两两相似度 ∈ `[0.3, dedupeThreshold)` 且未链接 → 贪心取前 `link.maxLinks`（默认 5）对写 `links`。
- **P3 自检**：周报新增「自检」段——重复对、孤岛（无互链）、标签覆盖率（≥2 标签）、陈旧条目。
- **阶段扩展**：`harvest/reflect/consolidate/forget/evaluate/tune/report` 共 7 个，可单独跑（`--stages` / `op=evolve stages`）。
- **周报**：新增「指标 hit@5/waste@5」「自检」「调参」「LLM」「互链」段。
- **配置**：`config.evolve` 新增 `llm{provider,model,maxTokens,timeoutMs}`、`semanticMerge`、`link{enabled,maxLinks}`、`tune{enabled,maxDelta}`、`scope`；`reflect` 默认 `'llm'`。
- **工具面**：`devmemory_evolve` / `devmemory_admin(op="evolve")` 新增 `llm` 开关（`llm=false` 强制启发式）。

### 安全与回滚

- LLM 只产"草案"，落库仍走 `MemoryStore`；`dryRun` 下 LLM 调用也不发生写盘。
- LLM 不可用/返回垃圾 → 回退启发式，演化不中断（`report.llm.failures` 可见）。
- tune 小步调整且变差自动回滚，不会把阈值调飞。
- 每轮仍是一个 `[evolve]` commit，`git revert` 整体回滚。

### 测试

- 新增 `test/llm.test.mjs`（6 个用例：extractJson、sessionRouteOf、resolveRoute 优先级、无服务/无路由返回 null、prepareCall+stream 拼接、finish=error 抛错）。
- `test/evolve.test.mjs` 扩到 13 个用例（新增：LLM 提炼落库、LLM 失败回退、evaluate 不污染 accesses、tune 动作与落盘、灰区互链）。
- 全量 **224 tests / 224 pass / 0 fail / 0 skip**。

## v0.9.0 — 2026-10-28

**主题：周演化（自学习闭环 P0）**——让库每周自己"复盘"一次：把 L1 流水里反复出现、被显式强调的内容提炼成 L3，合并重复条目，衰减并归档死记录，产出一份周报。设计文档：`docs/design/DESIGN-evolve-v0.9.md`；运维指南：`docs/evolve.md`。

### 新增

- **五个阶段**（`src/evolve.ts`）：`harvest`（L1 流水 → 候选，频次/显式/新近/新颖/复现五维打分，≥2 个独立来源且 ≥0.45 才进入）→ `reflect`（启发式落 L3，`reflect: 'llm'` 为 P1 预留）→ `consolidate`（Jaccard ≥ 0.55 合并，`mergedFrom` 记来源；否则新建）→ `forget`（`s' = clamp01(s·0.5^(Δt/90) + min(0.3, 0.05·窗口访问数))`，零访问 + 超 90 天 + salience < 0.2 归档到 `spaces/archive/YYYY-MM/`，单轮上限 50）→ `report`（周报 `docs/notes/YYYY-MM-DD-weekly-review.md`）。
- **纯函数层**（`src/lifecycle.ts`）：`decaySalience` / `shouldArchive` / `similarity` / `mergeInto` / `tokenSet`，无 IO、可单测。
- **懒触发**（`src/index.ts`）：会话启动时若 `now - lastRunAt ≥ intervalDays(7)` 且未被 10 分钟租约占用，则后台跑一轮（不阻塞会话）；日志 `[dev-memory] 周演化完成：新增 x / 合并 y / 归档 z`。
- **手动入口**：`devmemory_admin(op="evolve")`（`dryRun` / `windowDays` / `stages`），full 面新增 `devmemory_evolve`（full 面 12 → 13 个工具）。
- **CLI**（`bin/dev-memory-evolve.mjs` + `package.json#bin`）：`dev-memory-evolve --root <dir> [--dry-run] [--window N] [--stages a,b] [--json]`，退出码 0/1/2，可 cron 兜底。
- **数据模型**：L3 新增可选 `status`（active/superseded/archived）、`supersedes`、`mergedFrom`、`archivedAt`、`archiveReason`；`meta.json` 新增 `evolve {lastRunAt,lastOutcome,lastError,running,runs}`。
- **归档/恢复**：`archiveEntry` / `restoreEntry` / `listArchived` / `archiveMonths`（`devmemory_admin(op="restore")` 可恢复）。
- **配置**：`config.evolve`（enabled/intervalDays/windowDays/dryRun/stages/harvest/dedupeThreshold/reflect/forget.*），设置页可改，全部带默认值。

### 安全与回滚

- `dryRun: true` 时零写盘，只产报告；老库建议先滚两周。
- 每轮演化 = 一个 `[evolve] weekly YYYY-MM-DD` git commit，`git revert` 即可整体回滚。
- 归档是**移动**不是删除；`restore` 或 `git checkout` 可完整取回。
- 演化按 `exec.agent.session.header.cwd` 解析库（沿用 v0.8.0 B1 的隔离约束）。

### 测试

- 新增 `test/evolve.test.mjs`（8 个用例：衰减/归档判定/Jaccard 合并/due+租约+标签+周报渲染/dry-run 与正式写入/归档与恢复/间隔与租约/CLI smoke）。
- 调整 `test/tools.test.mjs`（full 面 13 个工具、admin op enum 含 `evolve`、core 面 schema 仍 < 1000 tokens）、`test/mcp.test.mjs`（op enum）、`test/version.test.mjs`（0.9.0）。
- 全量不回归：205 → **213 tests**（新增 8 个演化用例），MCP 用例需放开 spawn 权限。

### 已知边界（P1/P2 计划）

- 无 LLM 时 `reflect` 只能做"提炼 + 归类"，不产洞见；`tune`（自调参）默认关。
- 周报里的 `hit@5 / waste@5` 标 `P2`（需要回放评估）。
- 老库首次演化会一次性归档多批条目（受 `maxPrune` 限制），建议先 dry-run 观察。

## v0.8.0 — 2026-10-21

审计（2026-10-21，对 `D:\DeepSeek\Harness\.memory` 与 `D:\GitLabCode\FlexOne014_master\.memory`
两个真实库的存储/用量取证）暴露的问题集中修复。**唯一破坏性变更**：索引快照
`schemaVersion` 3 → 4（序号倒排），旧 `index.json` 一律判废、下次访问自动重建，
无需手工迁移。

### B1（严重）多工作区串库：工具读写、boot 块、状态块按错误库根解析

- 现象（有实证）：同一 dsh 进程里 A/B 两个工作区交替使用时，B 会话的 `devmemory_recall`
  命中 A 工作区库的条目；B 会话的 `devmemory_remember` 把内容写进 A 工作区库
  （2026-10-12 14:42 的 `ctx-20261012-f6286829316` 落在 FlexOne 库，内容却是 Harness 的
  robocopy/junction 事故教训）；同一会话的 runtime-context 里「库根」在 seq=11/230/465 是
  Harness、seq=130/425 变成 FlexOne。
- 根因：`ensureStore()` 的 `active` 是**进程级**单值（进程最后绑定的那本库），而工具注册
  `createTools(() => ensureStore().store, ...)` 的 getter 不传调用方会话；boot 块又读全局
  `cachedStatus`——三者都跟着"最后绑定"走，不是跟着"是谁在调用"走。
- 修复：
  - `src/index.ts`：工具 getter 改签名 `(exec) => storeForCall(exec).store`，`storeForCall`
    从 DSH 宿主真实传入的 `exec.agent` 取 `session.header.cwd`，走
    `ensureStore(cwd, { sessionContext: true })`（同时吃到 v0.6.5 写入守卫）；无 `exec.agent`
    的路径（MCP `tool.execute(args, {})`、headless）保持旧回退。
  - `src/tools.ts`：`StoreGetter`/`EngineGetter` 接受 `exec`，`wrapDiag` 用
    `AsyncLocalStorage` 把"本次调用解析出的 store/engine"绑定到执行期，13 个工具主体无需改
    签名；`devmemory_admin` 分发到子动作同样继承绑定。
  - `src/render.ts`：boot 块改为**纯常量**（`renderBootBlock(budget)` 不再接收 status），
    删掉动态「库根」行与不可用告警；「库根」下放到每会话一次的 `renderStatusBlock`（那里的
    status 由该会话自己的 store 产出）。副作用：boot 文本不再随会话变化，前缀缓存更稳。
  - `src/index.ts`：删除全局 `cachedStatus` 与 `bootStatus()`（串根传播面），状态信息统一由
    会话视图承载。
- 回归：`test/lifecycle.test.mjs` 改为按 `exec.agent` 断言双工作区库根与写读闭环。

### F1 诊断噪声：正常生命周期探测被记成 unexpected

- 会话启动边 `agent/created`、`agent/created → agent/session-start` 升级是**正常**事件，
  却按 `unexpected` 落盘（两个真实库共 155 条，占全部事件的 99%），把真正需要看的降级记录
  淹掉。
- 修复：`DiagLevel` 增加 `'info'`；两类启动探测改记 `info`；`DiagCounters`/`byLevel`/WebUI
  徽章与计数卡、`devmemory_diag` 的 `level` 入参同步支持 `info`；状态块只在
  `error + unexpected > 0` 时报警。

### F5 历史噪声归正（不删证据）

- 已落盘的历史事件（`会话启动边=…`、`会话启动边升级：…`、`TEMP-DIAG …`）在读取时按
  `normalizedLevel()` 统一归为 `info`；`compact()` 重写文件时顺手改写级别。老库无需手工清理。
- 已删代码留下的 `TEMP-DIAG` 计数不再计入异常，清理后不会"复活"。

### F2 Windows 下 L2 笔记 docKey 分隔符不一致

- 索引侧用 `path.join` 产出 `l2:notes\x.md`，向量侧用 `l2:notes/x.md`，导致 embedding
  融合路径按 docKey 命中/去重对不上号（Windows 上向量检索对 L2 事实上失效）。
- 修复：`listMarkdownFiles()` 的相对键统一 posix 分隔符，三层 docKey 与向量文件键一致。

### F3 索引陈旧告警常驻 + `indexDocCount` 少报

- `index.json.dirty` 常驻时 `status()` 只读旧快照，于是状态块永久显示「索引快照与库内不一致
  （快照 N 篇 vs 库内 M 篇）」，真实的"快照比库内少 6 篇"反而没人信。
- 修复：`status()` 在检测到脏标记时先走一次 `index.get(scan)`（84 篇量级毫秒级），拿到重建后
  的真实 `docCount` 再渲染；空库由 `null` 变为 `0`。

### F4 索引体积：docKey 在倒排里重复 → 序号倒排（-71%）

- 旧格式 `postings: { term: { docKey: tf } }` 把 ~40 字节的 docKey 在每条倒排项里重复。
  真实库 82 篇实测：`index.json` 1,444,099 B，其中 31,308 条 docKey 出现。
- 修复：`IndexFile` 增加 `docKeys: string[]`，`postings` 改为
  `{ term: { docIndex: tf } }`，`searchIndex` 先建 `docIndexByKey` 反查表；BM25 / 覆盖率 /
  标题加权语义不变。同一份库快照换算：**1,444,099 B → 413,536 B（0.286×，约 -71%）**。
- `schemaVersion` 3 → 4；`loadFromDisk()` 额外校验 `docKeys.length === docCount`，不符即判废重建。

### F6 发版与计数卫生

- `meta.json` 的 `counters.entriesTotal/notedTotal` 落后于真实库（35/24 vs 实际 55/13）：
  启动时 `reconcileCounters()` 按磁盘实扫**只向上修正**，不再只依赖写路径累加。
- 版本号统一升 `0.8.0`（`package.json` + `src/shared.ts` 的 `PLUGIN_VERSION`）。
- 新增 `npm run verify:dist`（`scripts/verify-dist.mjs`）：源码 mtime 晚于 dist 产物时退出码 1，
  拦住"改了 src 没 build"的假性 bug。
- 补齐历史缺 tag：`v0.6.1`（6488b27）、`v0.6.4`（73d60be）。**v0.7.1–v0.7.3 从未有独立提交**
  （三者为 0.7.4 同一工作树内的连续发版），因此不补假 tag；`v0.7.4` = 6ec445f 覆盖其全部内容。

### 测试

- 全量：`node --test --test-isolation=none --test-concurrency=1 "test/*.test.mjs"` →
  205 tests / 181 pass / 14 skip / 10 fail；10 个 fail 全部是 `test/mcp.test.mjs` 在受限沙箱下
  `spawn EPERM`（与本次改动无关，放开权限单跑该文件 **10/10 pass**）。
- 受影响 7 个文件（diag / indexer / lifecycle / render / guard / meta / tools）：
  **86 tests / 85 pass / 0 fail / 1 skip**。
- `npm run typecheck` 与 `npm run build` 均通过；`npm run verify:dist` 通过。

## v0.7.4 — 2026-09-24（tag: v0.7.4 = 6ec445f）

- 适配 DSH 0.1.7 设置模型（表单来自插件自带 schemastery `Config` 的 volatile 字段，客户端改用
  `ctx.configForms`，不再依赖 `@deepseek-ai/dsh-settings`）。
- 修 session format v4 注入消息来源：生产者自有 kind `plugin:dsh-plugin-memory-3t`
  （旧的 `{kind:'plugin',plugin}` 会让本轮运行以 "requires a producer-owned source kind" 失败）。
- 启动日志自报版本（loader 按 URL 缓存 ESM → 重装不重启会继续跑旧模块）。
- `meta.json` 重构为 schemaVersion 2（只保留库身份与库自身状态，v1 自动迁移）。
- 同批发布的 v0.7.1 / v0.7.2 / v0.7.3 为 0.7.4 之前的三次连续发版，无独立提交与 tag。

## v0.7.0 — 2026-09-23（tag: v0.7.0 = 284207e）

- 工具瘦身：常驻面 12 → 6 个（5 高频 + 1 个 action 式 `devmemory_admin`），schema
  2,081 → 919 tokens/次调用（-55.8%）。
- 子代理默认不注入（`subagentInject: false`）；L1 回放逐行摘要 + 整行截断；
  检索加覆盖率与标题命中加权（index schema 2 → 3）；修注入依赖事件顺序导致 headless
  单步会话静默丢注入。

## v0.6.6 / v0.6.5 / v0.6.3 / v0.6.2 / v0.6.0

- v0.6.6（3c4b6c8）：注入瘦身——L3 默认不注入、逐条钳制、全局视图预算、L1 回放去重。
- v0.6.5（f4a8af4）：事件勘误 + 注入时机重构 + 三态可用性 + 库根写入守卫 + 冷启动 seed + MCP 面。
- v0.6.3（9560f84）：库根 A→B→A 切换复用已初始化 store；v0.6.2（5a4ef75）：status 暴露索引
  快照一致性；v0.6.1（6488b27）：修索引陈旧导致 recall 恒为空。
- v0.6.0（1e5ab19）：更名 `dsh-dev-memory-3t` → `dsh-plugin-memory-3t`。
