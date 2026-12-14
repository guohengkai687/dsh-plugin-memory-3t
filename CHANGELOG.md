# Changelog

本文件记�?dsh-plugin-memory-3t 的版本变更。版本号�?`package.json` / `src/shared.ts`
�?`PLUGIN_VERSION` 一致（`test/version.test.mjs` 断言），发版�?`v<version>` tag�?
## v0.10.5 �?2026-12-14

**主题�?0 天观察期后的三个小修**（数据来�?12-03 �?12-14 实机周报）：

### 1) 召回默认条数 10 �?5，L3 注入 top-k 5 �?3
实测 8 条回放样本：`hit@5 100%` �?`waste@5 91%` —�?�?5 条里 4 条是低分尾部命中（BM25 长尾噪声），既费 token 也不利于模型判断。把 `recall.defaultLimit` 降到 5、注入用�?`L3_TOP_K` 降到 3；需要更多时仍可在工具入参里显式�?`limit`�?
### 2) 周演�?本轮没跑"记一�?info 诊断
12-10 本该到期却没有产生演化，事后无法回溯原因。新�?`evolutionSkipReason(state, config, now)`：每个会话启动边把判定结果落 `diag`（`origin=evolve`），写明是「开关关�?/ 上一轮租约未过期 / 未到期（已过 X 天，还需�?Y 小时）」。`evolutionDue()` 改为它的布尔投影，语义不变�?
### 3) meta.counters 精确对齐（可增可减）
v0.8.0 �?`reconcileCounters()` 只向上修正，归档/删除后计数长期虚高（实测 `entriesTotal 67` vs 实际 60，差的是 7 条已归档条目）。现在每次打开库都按磁盘现状重�?`entriesTotal` / `notedTotal` / `linksTotal`（互链按 `links` 总和 ÷2 计对数），可以回落�?
**测试**：`test/evolve.test.mjs` 新增 `evolutionSkipReason` 用例；`test/store.test.mjs` 新增「归档后 counters 回落」用例；`test/meta.test.mjs` �?v1 迁移用例改为断言 counters 按实际库对齐。全�?**234 tests / 234 pass / 0 fail / 0 skip**�?
## v0.10.4 �?2026-12-03

**主题：LLM 调用真正跑通（opencode-go 会话头）**。v0.10.3 修好了「路由取不到」（路由�?`agent.options`），但实机演化仍回退启发式，周报写：

```
- 使用：是；来源：session；路由：opencode-go/deepseek-v4.1-flash
- 调用 1 次，失败 1 �?- reflect: LLM 提炼失败，回退启发式：llm error: 400: {"type":"MissingSessionID",
  "message":"Request is missing x-opencode-session and cannot be routed efficiently."}
```

**根因**：opencode-go �?provider 要求每个请求�?`x-opencode-session` 路由头（`@earendil-works/pi-ai/dist/providers/opencode-headers.js`），而宿�?`dsh-llm-pi-ai` 只在 **stream options �?`sessionId`** 时才生成该头；DSH 自己�?agent-loop 正是在请求里�?`sessionId: this.session.id`。本插件自己�?stream options，漏了它�?
**修复**：`src/llm.ts` �?`LlmClientOptions` �?`sessionId`，`complete()` 把它透传�?`call.stream({ ...call.config, sessionId, ... })`；`LlmClient` 暴露只读 `sessionId` 便于诊断。`src/index.ts` �?`handleSessionStart` 记录 `latestSessionId`（`sessionIdOf(agent)`），懒触发与 `llmFactory` 都带上�?
**验证**（headless + `--patch` 探针，真实宿主上下文）：
- 修前：`使用：是 / 调用 1 次，失败 1 �?/ MissingSessionID` �?回退启发式�?- 修后：`提炼模式：LLM（当前会话模型），草�?2 条`、`使用：是；来源：session；路由：deepseek-official/deepseek-flash`、`调用 1 次，失败 0 次`、`consolidate 新增 2`、git 提交 `[evolve] weekly 2026-12-03`�?
**测试**：`test/llm.test.mjs` 新增 1 例（`sessionId` 透传�?stream 选项；无会话 id 时不�?`undefined` 字段）。全�?**231 tests / 231 pass / 0 fail / 0 skip**�?
**升级注意**：桌面应用需重启才会加载 v0.10.4；重启后�?`evolve.lastRunAt` 已到期就会立刻用当前会话模型跑一轮，可在新生周报里看�?`调用 1 次，失败 0 次`�?
## v0.10.3 �?2026-12-03

**主题：周演化实机复盘后的配置与行为修�?*—�?2 天实机数据显�?4 次周报的 LLM 全是 `source:none`（LLM 提炼从未生效），dry-run 预览会把真实演化推迟一周，周报声称�?`[evolve]` 提交实际 0 条，多会话日的低频工作区经常空转。本轮全部在本地修复与冒烟，**未推�?GitHub**�?
### 配置调整

- `evolve.windowDays` 默认 7 �?**30**：单�?低频工作区一周可能只�?1 个会话日�? 天窗口常常只扫到 1 份流水、凑不出 2 个来源�?- `evolve.harvest.minEvidence` 默认 2 �?**1**：同话题聚类后仍常只�?1 个来源，硬性要�?2 个导致永远没有候选�?
### 修复

- **LLM 服务解析（真 bug�?*：实体机周报 4 �?`source:"none"`。根因是 llm 服务挂在 agent 作用域，�?`ctx` 取不到。`resolveLlmService()` 现按 目标 �?`target.agent` �?`agent.ctx` �?`target.ctx` 依次探测（反射读优先、属性访问兜底、异常不外泄）；`handleSessionStart` 缓存 `latestLlmService`，懒触发与手�?`op=evolve` 都用它；另加 `ctx.reflect`/`ctx.root` 兜底探测、会话路由按 `session.header.config �?session.config �?agent.config �?**agent.options**` 多路径解析（2026-12-03 �?headless 实机探针确认：DSH �?`session.header` 只有 `{version,id,createdAt,cwd,isSeeded}`，真正的 `{provider,model}` �?`agent.options` 里）；拿不到模型时记一�?info 日志**并落一�?info 诊断**（`origin=evolve`，写�?service/route 哪一层缺失），实机排查不用翻进程日志（`src/llm.ts`、`src/index.ts`）�?- **dry-run 推进调度状态（�?bug�?*：`runEvolution()` 原来无条�?`updateEvolveState({ lastRunAt, runs+1 })`，预览一次就把真实演化推迟一个周期（实机：dryRun �?`runs 5�?`）。现�?dryRun 直接返回报告：不占租约、不�?`running`、不�?`lastRunAt/runs`（`src/evolve.ts`）�?- **`[evolve]` 提交从未产生（真 bug�?*：演化写入先被防�?`[dev-memory] auto` 提交抢走，等 `flushVcs('[evolve] �?)` �?pending 已为 0 直接返回 null。`GitVcs` 新增 `beginCommitLabel()/endCommitLabel()`：标签激活期�?`record()` 只累积、不触发防抖提交，`flushInner()` 用标签当 commit message；`runEvolution()` 用标签包住整轮演化，收尾 flush 出一条真正的 `[evolve]` 提交（`src/vcs.ts`、`src/store.ts`、`src/evolve.ts`）�?- **LLM 返回空数组被当成失败（真 bug�?*：`reflectWithLlm()` 原来在模型输�?`[]`�? 本周没有值得长期保留的内容）时抛错，触发回退启发式，把模型明确判�?不值得�?的候选又写成 L3。现在空数组是合法结果：`drafts=0`、`mode:'llm'`、不写库，周报标注「LLM 判断本周没有值得长期保留的内容」（`src/evolve.ts`）�?- **指标口径**：周报里 `标签覆盖�?coverage` 实际是「新增条目命中已有条目的比例」，改名 **合并覆盖率（命中已有条目比例，非标签覆盖�?*；`hit@5` 增加回放样本数（�?`hit@5（回放召回，2 条样本）`），避免�?1~2 条样本当稳定指标（`src/evolve.ts`）�?
### 测试

- `test/llm.test.mjs` 新增 2 例（agent 作用域四种取�?+ 未声�?inject 抛错不外泄；`sessionRouteOf` 兜底 `agent.options` �?header.config/session.config 优先级）�?- `test/vcs.test.mjs` 新增 1 例（提交标签抑制防抖提交、flush 用标签消息、释放后恢复常规提交）�?- `test/evolve.test.mjs` 更新：dry-run 不再计入 `runs`（断言 1 而非 2）、周报断言适配新指标文案；新增 1 例（LLM 返回 `[]` 不回退启发式）�?- 全量 **230 tests / 230 pass / 0 fail / 0 skip**�?
### 升级与观察建�?
- 本轮**只在本地构建冒烟**，未推�?GitHub；重�?DSH 后生效�?- 重启后第一次会话启动会�?`windowDays=30` 把最�?30 天的流水重新纳入 harvest，可能首次产出若�?L3 与一�?`[evolve]` 提交；建议先 `devmemory_admin(op="evolve", dryRun=true)` 看报告，再放开正式运行�?
## v0.10.2 �?2026-11-11

**主题：修 v0.10.1 带出来的一处平台相关回�?*——v0.10.1 �?CI �?Linux runner 上失败，原因是兜底候选路径用�?`path.join`，在�?Windows 上分隔符变成 `/`，候选变�?`C:\Program Files/Git/cmd/git.exe`（本�?Windows 测不出来，因为默认分隔符就是 `\`）�?
### 修复

- `gitCandidatePaths()` 改为显式拼装 `\\Git\\cmd\\git.exe`（先去掉 base 尾部分隔符），与宿主平台无关，任何平台都产出 Windows 风格路径（`src/vcs.ts`）；同时移除已不再使用的 `join` import�?- 补充断言：带尾部分隔符的 base 不产生重复分隔符�?
## v0.10.1 �?2026-11-11

**主题：修�?v0.10.0 引入的两个实机故�?*——上�?14 天里，周演化一次都没跑成，版本回溯也从某次重启开始静默降级。两处都在诊断里留了痕，�?12 天复盘一并修掉�?
### 修复

- **llm 服务取值方式（根因�?*：`src/index.ts` 原来直接�?`ctx.llm`，而本插件 `inject` 声明里没�?`llm` —�?Cordis 对未声明 inject 的服务做属性访问会�?`cannot get property "llm" without inject`。这行代码在会话启动边的「周演化懒触发」里，异常冒泡到外层 catch（还被打成「会话视图装载失败」），于�?*演化整块被跳�?*：`meta.json#evolve.lastRunAt` 停在 2026-10-28�?4 �?`runs` 一直是 1。现改为 `resolveLlmService(ctx)`：优�?Cordis 反射�?`ctx.get('llm')`，再退化到属性访问并吞掉异常，拿不到�?没有模型"走启发式（`src/llm.ts`）�?- **触发点隔�?*：周演化懒触发单独包 try/catch，失败只�?`周演化触发失败（降级）`，不再影响会话启动边的其余步骤�?- **手动 op=evolve 同样防御**：`llmFactory` 内部�?try/catch，宿主拒绝访问时返回 null（走启发式）�?- **Windows PATH �?git**：`GitVcs.probe()` 原来只试 `git`（默认名）。桌面快捷方�?服务启动�?DSH 进程 PATH 常不�?Git，导�?`available:false`、版本回�?*静默降级**（本机实况：11-11 �?`runtime/2026-11-11.md` �?`meta.json` 改动一直没提交）。现 `gitCandidatePaths()` 兜底 `%ProgramFiles%\Git\cmd\git.exe`、`%ProgramFiles(x86)%\Git\cmd\git.exe`、`%LOCALAPPDATA%\Programs\Git\cmd\git.exe`；探测成功后缓存实际路径。显式注入的�?git（测试降级路径）不参与兜底�?
### 测试

- `test/llm.test.mjs` 新增 1 例（反射优先、属性访问抛错不外泄、反射自身抛错仍能回退、非对象输入）�?- `test/vcs.test.mjs` 新增 1 例（三个候选路径、非 Windows 返回空、环境变量缺失不产坏路径）�?- 全量 **226 tests / 226 pass / 0 fail / 0 skip**�?
### 升级�?
- 重启 DSH 后，`devmemory_status` �?`vcs.available` 应恢�?`true`，`diag.recent` 里的 `cannot get property "llm" without inject` 不再出现�?- 下一轮会话启动会补跑周演化（`lastRunAt` 仍是 10-28，早已到期）�?
## v0.10.0 �?2026-10-28

**主题：周演化 P1–P3**——把「无 LLM 闭环」升级成「用当前会话大模型提炼与判重、用回放指标自调阈值、顺手互链与自检」的闭环。设计文档：`docs/design/DESIGN-evolve-v0.9.md`；运维指南：`docs/evolve.md`�?
### 新增

- **P1 LLM 提炼**（`src/llm.ts` + `src/evolve.ts#reflectWithLlm`）：默认 `reflect: 'llm'`，走宿主 `ctx.llm.prepareCall({provider,model,maxTokens}, signal)` �?`call.stream({...call.config, system, messages, signal})`，路由取**当前会话模型**（`agent.session.header.config`），可用 `config.evolve.llm.{provider,model}` 覆盖。模型只�?JSON 数组（`index/kind/summary/content/tags`），解析�?`extractJson`（容�?```json 围栏与前后废话）；越�?index、空 summary、坏 JSON 一律丢弃。无服务/无路�?超时/额度失败 �?**自动回退启发�?*并记 `report.llm.failures`，不计入演化错误�?- **P1 语义判重**：字面相似度落在 `[0.3, dedupeThreshold)` �?`semanticMerge: true` 时，让模型答 `MERGE`/`KEEP`（单�?�? 次），MERGE �?`how: 'semantic'`�?- **P2 回放评估**（`evaluate`）：本周真实用户提问（≤8 条）回放�?`recall(q, { maxResults: 5, touch: false })`，得 `hit@5` �?`waste@5`�?*回放不增 `accesses`**，避免自证式污染�?- **P2 阈值调�?*（`tune`，默认关）：按指�?±10% �?`minScore`，单�?≤`maxDelta`�?.2），比上�?`hit@5` �?>0.02 回滚基线；历史存 `meta.json#evolve.tuning`（最�?20 条）�?- **P3 互链**：活跃条目两两相似度 �?`[0.3, dedupeThreshold)` 且未链接 �?贪心取前 `link.maxLinks`（默�?5）对�?`links`�?- **P3 自检**：周报新增「自检」段——重复对、孤岛（无互链）、标签覆盖率（≥2 标签）、陈旧条目�?- **阶段扩展**：`harvest/reflect/consolidate/forget/evaluate/tune/report` �?7 个，可单独跑（`--stages` / `op=evolve stages`）�?- **周报**：新增「指�?hit@5/waste@5」「自检」「调参」「LLM」「互链」段�?- **配置**：`config.evolve` 新增 `llm{provider,model,maxTokens,timeoutMs}`、`semanticMerge`、`link{enabled,maxLinks}`、`tune{enabled,maxDelta}`、`scope`；`reflect` 默认 `'llm'`�?- **工具�?*：`devmemory_evolve` / `devmemory_admin(op="evolve")` 新增 `llm` 开关（`llm=false` 强制启发式）�?
### 安全与回�?
- LLM 只产"草案"，落库仍�?`MemoryStore`；`dryRun` �?LLM 调用也不发生写盘�?- LLM 不可�?返回垃圾 �?回退启发式，演化不中断（`report.llm.failures` 可见）�?- tune 小步调整且变差自动回滚，不会把阈值调飞�?- 每轮仍是一�?`[evolve]` commit，`git revert` 整体回滚�?
### 测试

- 新增 `test/llm.test.mjs`�? 个用例：extractJson、sessionRouteOf、resolveRoute 优先级、无服务/无路由返�?null、prepareCall+stream 拼接、finish=error 抛错）�?- `test/evolve.test.mjs` 扩到 13 个用例（新增：LLM 提炼落库、LLM 失败回退、evaluate 不污�?accesses、tune 动作与落盘、灰区互链）�?- 全量 **224 tests / 224 pass / 0 fail / 0 skip**�?
## v0.9.0 �?2026-10-28

**主题：周演化（自学习闭环 P0�?*——让库每周自�?复盘"一次：�?L1 流水里反复出现、被显式强调的内容提炼成 L3，合并重复条目，衰减并归档死记录，产出一份周报。设计文档：`docs/design/DESIGN-evolve-v0.9.md`；运维指南：`docs/evolve.md`�?
### 新增

- **五个阶段**（`src/evolve.ts`）：`harvest`（L1 流水 �?候选，频次/显式/新近/新颖/复现五维打分，≥2 个独立来源且 �?.45 才进入）�?`reflect`（启发式�?L3，`reflect: 'llm'` �?P1 预留）→ `consolidate`（Jaccard �?0.55 合并，`mergedFrom` 记来源；否则新建）→ `forget`（`s' = clamp01(s·0.5^(Δt/90) + min(0.3, 0.05·窗口访问�?)`，零访问 + �?90 �?+ salience < 0.2 归档�?`spaces/archive/YYYY-MM/`，单轮上�?50）→ `report`（周�?`docs/notes/YYYY-MM-DD-weekly-review.md`）�?- **纯函数层**（`src/lifecycle.ts`）：`decaySalience` / `shouldArchive` / `similarity` / `mergeInto` / `tokenSet`，无 IO、可单测�?- **懒触�?*（`src/index.ts`）：会话启动时若 `now - lastRunAt �?intervalDays(7)` 且未�?10 分钟租约占用，则后台跑一轮（不阻塞会话）；日�?`[dev-memory] 周演化完成：新增 x / 合并 y / 归档 z`�?- **手动入口**：`devmemory_admin(op="evolve")`（`dryRun` / `windowDays` / `stages`），full 面新�?`devmemory_evolve`（full �?12 �?13 个工具）�?- **CLI**（`bin/dev-memory-evolve.mjs` + `package.json#bin`）：`dev-memory-evolve --root <dir> [--dry-run] [--window N] [--stages a,b] [--json]`，退出码 0/1/2，可 cron 兜底�?- **数据模型**：L3 新增可�?`status`（active/superseded/archived）、`supersedes`、`mergedFrom`、`archivedAt`、`archiveReason`；`meta.json` 新增 `evolve {lastRunAt,lastOutcome,lastError,running,runs}`�?- **归档/恢复**：`archiveEntry` / `restoreEntry` / `listArchived` / `archiveMonths`（`devmemory_admin(op="restore")` 可恢复）�?- **配置**：`config.evolve`（enabled/intervalDays/windowDays/dryRun/stages/harvest/dedupeThreshold/reflect/forget.*），设置页可改，全部带默认值�?
### 安全与回�?
- `dryRun: true` 时零写盘，只产报告；老库建议先滚两周�?- 每轮演化 = 一�?`[evolve] weekly YYYY-MM-DD` git commit，`git revert` 即可整体回滚�?- 归档�?*移动**不是删除；`restore` �?`git checkout` 可完整取回�?- 演化�?`exec.agent.session.header.cwd` 解析库（沿用 v0.8.0 B1 的隔离约束）�?
### 测试

- 新增 `test/evolve.test.mjs`�? 个用例：衰减/归档判定/Jaccard 合并/due+租约+标签+周报渲染/dry-run 与正式写�?归档与恢�?间隔与租�?CLI smoke）�?- 调整 `test/tools.test.mjs`（full �?13 个工具、admin op enum �?`evolve`、core �?schema �?< 1000 tokens）、`test/mcp.test.mjs`（op enum）、`test/version.test.mjs`�?.9.0）�?- 全量不回归：205 �?**213 tests**（新�?8 个演化用例），MCP 用例需放开 spawn 权限�?
### 已知边界（P1/P2 计划�?
- �?LLM �?`reflect` 只能�?提炼 + 归类"，不产洞见；`tune`（自调参）默认关�?- 周报里的 `hit@5 / waste@5` �?`P2`（需要回放评估）�?- 老库首次演化会一次性归档多批条目（�?`maxPrune` 限制），建议�?dry-run 观察�?
## v0.8.0 �?2026-10-21

审计�?026-10-21，对 `D:\DeepSeek\Harness\.memory` �?`D:\GitLabCode\FlexOne014_master\.memory`
两个真实库的存储/用量取证）暴露的问题集中修复�?*唯一破坏性变�?*：索引快�?`schemaVersion` 3 �?4（序号倒排），�?`index.json` 一律判废、下次访问自动重建，
无需手工迁移�?
### B1（严重）多工作区串库：工具读写、boot 块、状态块按错误库根解�?
- 现象（有实证）：同一 dsh 进程�?A/B 两个工作区交替使用时，B 会话�?`devmemory_recall`
  命中 A 工作区库的条目；B 会话�?`devmemory_remember` 把内容写�?A 工作区库
  �?026-10-12 14:42 �?`ctx-20261012-f6286829316` 落在 FlexOne 库，内容却是 Harness �?  robocopy/junction 事故教训）；同一会话�?runtime-context 里「库根」在 seq=11/230/465 �?  Harness、seq=130/425 变成 FlexOne�?- 根因：`ensureStore()` �?`active` �?*进程�?*单值（进程最后绑定的那本库），而工具注�?  `createTools(() => ensureStore().store, ...)` �?getter 不传调用方会话；boot 块又读全局
  `cachedStatus`——三者都跟着"最后绑�?走，不是跟着"是谁在调�?走�?- 修复�?  - `src/index.ts`：工�?getter 改签�?`(exec) => storeForCall(exec).store`，`storeForCall`
    �?DSH 宿主真实传入�?`exec.agent` �?`session.header.cwd`，走
    `ensureStore(cwd, { sessionContext: true })`（同时吃�?v0.6.5 写入守卫）；�?`exec.agent`
    的路径（MCP `tool.execute(args, {})`、headless）保持旧回退�?  - `src/tools.ts`：`StoreGetter`/`EngineGetter` 接受 `exec`，`wrapDiag` �?    `AsyncLocalStorage` �?本次调用解析出的 store/engine"绑定到执行期�?3 个工具主体无需�?    签名；`devmemory_admin` 分发到子动作同样继承绑定�?  - `src/render.ts`：boot 块改�?*纯常�?*（`renderBootBlock(budget)` 不再接收 status），
    删掉动态「库根」行与不可用告警；「库根」下放到每会话一次的 `renderStatusBlock`（那里的
    status 由该会话自己�?store 产出）。副作用：boot 文本不再随会话变化，前缀缓存更稳�?  - `src/index.ts`：删除全局 `cachedStatus` �?`bootStatus()`（串根传播面），状态信息统一�?    会话视图承载�?- 回归：`test/lifecycle.test.mjs` 改为�?`exec.agent` 断言双工作区库根与写读闭环�?
### F1 诊断噪声：正常生命周期探测被记成 unexpected

- 会话启动�?`agent/created`、`agent/created �?agent/session-start` 升级�?*正常**事件�?  却按 `unexpected` 落盘（两个真实库�?155 条，占全部事件的 99%），把真正需要看的降级记�?  淹掉�?- 修复：`DiagLevel` 增加 `'info'`；两类启动探测改�?`info`；`DiagCounters`/`byLevel`/WebUI
  徽章与计数卡、`devmemory_diag` �?`level` 入参同步支持 `info`；状态块只在
  `error + unexpected > 0` 时报警�?
### F5 历史噪声归正（不删证据）

- 已落盘的历史事件（`会话启动�?…`、`会话启动边升级：…`、`TEMP-DIAG …`）在读取时按
  `normalizedLevel()` 统一归为 `info`；`compact()` 重写文件时顺手改写级别。老库无需手工清理�?- 已删代码留下�?`TEMP-DIAG` 计数不再计入异常，清理后不会"复活"�?
### F2 Windows �?L2 笔记 docKey 分隔符不一�?
- 索引侧用 `path.join` 产出 `l2:notes\x.md`，向量侧�?`l2:notes/x.md`，导�?embedding
  融合路径�?docKey 命中/去重对不上号（Windows 上向量检索对 L2 事实上失效）�?- 修复：`listMarkdownFiles()` 的相对键统一 posix 分隔符，三层 docKey 与向量文件键一致�?
### F3 索引陈旧告警常驻 + `indexDocCount` 少报

- `index.json.dirty` 常驻�?`status()` 只读旧快照，于是状态块永久显示「索引快照与库内不一�?  （快�?N �?vs 库内 M 篇）」，真实�?快照比库内少 6 �?反而没人信�?- 修复：`status()` 在检测到脏标记时先走一�?`index.get(scan)`�?4 篇量级毫秒级），拿到重建�?  的真�?`docCount` 再渲染；空库�?`null` 变为 `0`�?
### F4 索引体积：docKey 在倒排里重�?�?序号倒排�?71%�?
- 旧格�?`postings: { term: { docKey: tf } }` �?~40 字节�?docKey 在每条倒排项里重复�?  真实�?82 篇实测：`index.json` 1,444,099 B，其�?31,308 �?docKey 出现�?- 修复：`IndexFile` 增加 `docKeys: string[]`，`postings` 改为
  `{ term: { docIndex: tf } }`，`searchIndex` 先建 `docIndexByKey` 反查表；BM25 / 覆盖�?/
  标题加权语义不变。同一份库快照换算�?*1,444,099 B �?413,536 B�?.286×，约 -71%�?*�?- `schemaVersion` 3 �?4；`loadFromDisk()` 额外校验 `docKeys.length === docCount`，不符即判废重建�?
### F6 发版与计数卫�?
- `meta.json` �?`counters.entriesTotal/notedTotal` 落后于真实库�?5/24 vs 实际 55/13）：
  启动�?`reconcileCounters()` 按磁盘实�?*只向上修�?*，不再只依赖写路径累加�?- 版本号统一�?`0.8.0`（`package.json` + `src/shared.ts` �?`PLUGIN_VERSION`）�?- 新增 `npm run verify:dist`（`scripts/verify-dist.mjs`）：源码 mtime 晚于 dist 产物时退出码 1�?  拦住"改了 src �?build"的假�?bug�?- 补齐历史�?tag：`v0.6.1`�?488b27）、`v0.6.4`�?3d60be）�?*v0.7.1–v0.7.3 从未有独立提�?*
  （三者为 0.7.4 同一工作树内的连续发版），因此不补假 tag；`v0.7.4` = 6ec445f 覆盖其全部内容�?
### 测试

- 全量：`node --test --test-isolation=none --test-concurrency=1 "test/*.test.mjs"` �?  205 tests / 181 pass / 14 skip / 10 fail�?0 �?fail 全部�?`test/mcp.test.mjs` 在受限沙箱下
  `spawn EPERM`（与本次改动无关，放开权限单跑该文�?**10/10 pass**）�?- 受影�?7 个文件（diag / indexer / lifecycle / render / guard / meta / tools）：
  **86 tests / 85 pass / 0 fail / 1 skip**�?- `npm run typecheck` �?`npm run build` 均通过；`npm run verify:dist` 通过�?
## v0.7.4 �?2026-09-24（tag: v0.7.4 = 6ec445f�?
- 适配 DSH 0.1.7 设置模型（表单来自插件自�?schemastery `Config` �?volatile 字段，客户端改用
  `ctx.configForms`，不再依�?`@deepseek-ai/dsh-settings`）�?- �?session format v4 注入消息来源：生产者自�?kind `plugin:dsh-plugin-memory-3t`
  （旧�?`{kind:'plugin',plugin}` 会让本轮运行�?"requires a producer-owned source kind" 失败）�?- 启动日志自报版本（loader �?URL 缓存 ESM �?重装不重启会继续跑旧模块）�?- `meta.json` 重构�?schemaVersion 2（只保留库身份与库自身状态，v1 自动迁移）�?- 同批发布�?v0.7.1 / v0.7.2 / v0.7.3 �?0.7.4 之前的三次连续发版，无独立提交与 tag�?
## v0.7.0 �?2026-09-23（tag: v0.7.0 = 284207e�?
- 工具瘦身：常驻面 12 �?6 个（5 高频 + 1 �?action �?`devmemory_admin`），schema
  2,081 �?919 tokens/次调用（-55.8%）�?- 子代理默认不注入（`subagentInject: false`）；L1 回放逐行摘要 + 整行截断�?  检索加覆盖率与标题命中加权（index schema 2 �?3）；修注入依赖事件顺序导�?headless
  单步会话静默丢注入�?
## v0.6.6 / v0.6.5 / v0.6.3 / v0.6.2 / v0.6.0

- v0.6.6�?c4b6c8）：注入瘦身——L3 默认不注入、逐条钳制、全局视图预算、L1 回放去重�?- v0.6.5（f4a8af4）：事件勘误 + 注入时机重构 + 三态可用�?+ 库根写入守卫 + 冷启�?seed + MCP 面�?- v0.6.3�?560f84）：库根 A→B→A 切换复用已初始化 store；v0.6.2�?a4ef75）：status 暴露索引
  快照一致性；v0.6.1�?488b27）：修索引陈旧导�?recall 恒为空�?- v0.6.0�?e5ab19）：更名 `dsh-dev-memory-3t` �?`dsh-plugin-memory-3t`�?