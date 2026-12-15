window.__ModuleLoader__.load({
	id: "dsh-plugin-memory-3t",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region src/shared.ts
		/**
		* 服务端与客户端 bundle 共享的纯常量（零依赖，可被浏览器 bundle 内联）。
		*/
		/** 客户端 i18n 字典命名空间（本插件自有，与宿主设置命名空间无关）。 */
		const DEV_MEMORY_SETTINGS_NS = "dev-memory";
		/**
		* 只读面板路由前缀（v0.3 起由宿主 webServer 提供；v0.11 起会话视图直接消费）。
		*
		* 服务端（`src/webui.ts` 的 `WEB_PANEL_PATH`）与客户端会话视图共用这一份常量，
		* 避免"改了一边忘了另一边"导致视图里面板 404。
		*/
		const PANEL_PATH = "/dev-memory";
		/**
		* DSH 设置表单的命名空间 = profile 条目 id（cordis.patch.yml 的 `id:`）。
		* 服务端 `Config`（volatile 字段）与客户端 `ctx.configForms.get(...)` 都用它。
		*/
		const DEV_MEMORY_ENTRY_ID = "dsh-plugin-memory-3t";
		/**
		* 把三层计数折算成"数量 + 占比"（会话视图右栏的图标条即用它）。
		*
		* 放在 shared 里而不是组件里，是因为它是纯计算：服务端产物（`dist/shared.js`）
		* 与浏览器 bundle 内联的是**同一份实现**，因此可以直接单测占比取整与空库边界。
		* 负数与非法值一律按 0 处理（面板只读，不做防御性报错）。
		*/
		function layerBreakdown(counts) {
			const safe = (value) => Number.isFinite(value) && value > 0 ? value : 0;
			const l1 = safe(counts.l1);
			const l2 = safe(counts.l2);
			const l3 = safe(counts.l3);
			const total = l1 + l2 + l3;
			const percent = (count) => total <= 0 ? 0 : Math.round(count / total * 100);
			return {
				total,
				shares: [
					{
						layer: "l1",
						count: l1,
						percent: percent(l1)
					},
					{
						layer: "l2",
						count: l2,
						percent: percent(l2)
					},
					{
						layer: "l3",
						count: l3,
						percent: percent(l3)
					}
				]
			};
		}
		//#endregion
		//#region src/client/form.tsx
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
		const style$2 = {
			wrap: {
				display: "flex",
				flexDirection: "column",
				gap: 7
			},
			presets: {
				display: "flex",
				flexDirection: "column",
				gap: 6,
				paddingBottom: 4
			},
			presetRow: {
				display: "flex",
				flexWrap: "wrap",
				gap: 6
			},
			presetBtn: {
				appearance: "none",
				background: "transparent",
				color: "var(--dsw-alias-label-primary)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 999,
				padding: "3px 12px",
				fontSize: 12,
				cursor: "pointer",
				fontFamily: "inherit"
			},
			advancedToggle: {
				appearance: "none",
				background: "transparent",
				color: "var(--dsw-alias-brand-primary)",
				border: "1px dashed var(--dsw-alias-border-l2)",
				borderRadius: 8,
				padding: "5px 12px",
				fontSize: 12,
				cursor: "pointer",
				fontFamily: "inherit",
				marginTop: 6,
				alignSelf: "flex-start"
			},
			group: {
				margin: "14px 0 3px",
				fontSize: 12,
				fontWeight: 600,
				color: "var(--dsw-alias-label-secondary)"
			},
			row: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: 12,
				padding: "9px 0",
				borderBottom: "1px solid var(--dsw-alias-border-l1)"
			},
			rowLabel: {
				display: "flex",
				flexDirection: "column",
				gap: 2,
				minWidth: 0
			},
			labelRow: {
				display: "flex",
				alignItems: "center",
				gap: 6,
				flexWrap: "wrap"
			},
			label: {
				fontSize: 13,
				color: "var(--dsw-alias-label-primary)"
			},
			recommend: {
				fontSize: 11,
				lineHeight: "16px",
				padding: "0 7px",
				borderRadius: 999,
				border: "1px solid currentColor",
				color: "var(--dsw-alias-state-success-primary)",
				whiteSpace: "nowrap"
			},
			hint: {
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)",
				lineHeight: 1.35
			},
			control: {
				flex: "0 0 auto",
				display: "flex",
				alignItems: "center"
			},
			input: {
				background: "var(--dsw-alias-bg-base)",
				color: "var(--dsw-alias-label-primary)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 8,
				padding: "2px 12px",
				fontSize: 13,
				width: 110,
				height: 34,
				fontFamily: "inherit",
				boxSizing: "border-box"
			},
			check: {
				width: 16,
				height: 16,
				accentColor: "var(--dsw-alias-brand-primary)",
				cursor: "pointer"
			},
			footer: {
				display: "flex",
				alignItems: "center",
				gap: 8,
				marginTop: 10,
				justifyContent: "flex-end",
				flexWrap: "wrap"
			},
			btn: {
				appearance: "none",
				background: "var(--dsw-alias-label-primary)",
				color: "var(--dsw-alias-bg-layer-1)",
				border: 0,
				borderRadius: 8,
				padding: "5px 14px",
				fontSize: 13,
				cursor: "pointer"
			},
			btnGhost: {
				appearance: "none",
				background: "transparent",
				color: "var(--dsw-alias-label-primary)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 8,
				padding: "5px 14px",
				fontSize: 13,
				cursor: "pointer"
			},
			status: {
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)"
			},
			error: {
				fontSize: 12,
				color: "var(--dsw-alias-state-error-primary)"
			},
			note: {
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)",
				marginTop: 2,
				lineHeight: 1.5
			},
			disabled: {
				opacity: .4,
				cursor: "default"
			}
		};
		function groupOf(snap, group) {
			const v = snap.value?.[group];
			return typeof v === "object" && v !== null && !Array.isArray(v) ? v : {};
		}
		function isPlainObject(value) {
			return typeof value === "object" && value !== null && !Array.isArray(value);
		}
		function groupLabel(group) {
			switch (group) {
				case "diag": return "groupDiag";
				case "recallNudge": return "groupNudge";
				case "vcs": return "groupVcs";
				case "embedding": return "groupEmbedding";
				case "seed": return "groupSeed";
				default: return "groupDigestRecall";
			}
		}
		function DevMemoryForm({ form, t, fields, advancedFields = [], presets = [], compact = false, onDirtyChange }) {
			const [snap, setSnap] = (0, react.useState)(() => form.getSnapshot());
			const [drafts, setDrafts] = (0, react.useState)({});
			const [saving, setSaving] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(null);
			const [saved, setSaved] = (0, react.useState)(false);
			const [showAdvanced, setShowAdvanced] = (0, react.useState)(false);
			(0, react.useEffect)(() => form.subscribe(() => setSnap(form.getSnapshot())), [form]);
			const dirty = Object.keys(drafts).length > 0;
			(0, react.useEffect)(() => onDirtyChange?.(dirty), [onDirtyChange, dirty]);
			/** 展示态 = 生效值叠加草稿（组草稿是完整组对象，直接覆盖）。 */
			const effective = (0, react.useMemo)(() => {
				const out = { ...snap.value ?? {} };
				for (const [key, value] of Object.entries(drafts)) out[key] = value;
				return out;
			}, [snap, drafts]);
			const fieldValue = (field) => {
				if (field.group !== void 0) {
					const g = effective[field.group];
					return isPlainObject(g) ? g[field.key] : void 0;
				}
				return effective[field.key];
			};
			const stage = (field, next) => {
				setError(null);
				setSaved(false);
				setDrafts((prev) => {
					if (field.group !== void 0) {
						const base = groupOf(snap, field.group);
						const prior = prev[field.group];
						const merged = {
							...base,
							...isPlainObject(prior) ? prior : {},
							[field.key]: next
						};
						return {
							...prev,
							[field.group]: merged
						};
					}
					return {
						...prev,
						[field.key]: next
					};
				});
			};
			/** 一键预设：把预设值填进草稿（组值与原值合并），仍需用户点保存才写 profile。 */
			const applyPreset = (preset) => {
				setError(null);
				setSaved(false);
				setDrafts((prev) => {
					const next = { ...prev };
					for (const [key, value] of Object.entries(preset.values)) if (isPlainObject(value)) {
						const prior = prev[key];
						next[key] = {
							...groupOf(snap, key),
							...isPlainObject(prior) ? prior : {},
							...value
						};
					} else next[key] = value;
					return next;
				});
			};
			const save = async () => {
				const entries = Object.entries(drafts);
				if (entries.length === 0 || saving) return;
				setSaving(true);
				setError(null);
				try {
					for (const [key, value] of entries) if (await form.set(key, value) === false) throw new Error(t("saveFailed"));
					setDrafts({});
					setSaved(true);
					window.setTimeout(() => setSaved(false), 2500);
				} catch (cause) {
					setError(cause instanceof Error ? cause.message : String(cause));
				} finally {
					setSaving(false);
				}
			};
			const discard = () => {
				setDrafts({});
				setError(null);
				setSaved(false);
			};
			if (snap.status === "loading") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: style$2.status,
				children: t("loading")
			});
			if (snap.status !== "ready") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: style$2.status,
				children: t("unavailable")
			});
			if (!snap.writable) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: style$2.status,
				children: t("readOnly")
			});
			/** 渲染一行字段（含控件）。 */
			const renderRow = (field, keyPrefix) => {
				const rowKey = `${keyPrefix}:${field.group ?? "scalar"}:${field.key}`;
				const value = fieldValue(field);
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: style$2.row,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: style$2.rowLabel,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							style: style$2.labelRow,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: style$2.label,
								children: t(field.label)
							}), !compact && field.recommend !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: style$2.recommend,
								children: t(field.recommend)
							})]
						}), !compact && field.hint !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: style$2.hint,
							children: t(field.hint)
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: style$2.control,
						children: field.kind === "toggle" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "checkbox",
							style: style$2.check,
							checked: value === true,
							disabled: saving,
							onChange: (event) => stage(field, event.target.checked)
						}) : field.kind === "select" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
							style: {
								...style$2.input,
								width: 172,
								paddingRight: 4
							},
							value: typeof value === "string" ? value : "",
							disabled: saving,
							onChange: (event) => stage(field, event.target.value),
							children: field.options.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: option.value,
								children: t(option.label)
							}, option.value))
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "number",
							style: style$2.input,
							value: typeof value === "number" ? Number(value) : "",
							min: field.min,
							step: field.step ?? 1,
							disabled: saving,
							onChange: (event) => {
								const raw = event.target.value.trim();
								if (raw === "") {
									stage(field, void 0);
									return;
								}
								const n = Number(raw);
								if (!Number.isFinite(n)) return;
								const clipped = field.min !== void 0 && n < field.min ? field.min : n;
								const next = (field.step ?? 1) % 1 !== 0 ? Number(clipped.toFixed(4)) : Math.floor(clipped);
								stage(field, next);
							}
						})
					})]
				}, rowKey);
			};
			/**
			* 渲染一组字段：非紧凑时在每组首行前插入分组标题。
			* 注意：标题是**独立元素**、不携带字段——v0.5.5 修复前把组内首个字段一并推入标题条目，
			* 导致每个分组的第一个参数被渲染两次（用户报"参数显示 2 次"）。
			*/
			const renderFields = (list, keyPrefix) => {
				const out = [];
				let lastGroup;
				for (const field of list) {
					if (!compact && field.group !== void 0 && field.group !== lastGroup) out.push(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: style$2.group,
						children: t(groupLabel(field.group))
					}, `${keyPrefix}:group:${field.group}`));
					out.push(renderRow(field, keyPrefix));
					lastGroup = field.group;
				}
				return out;
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: style$2.wrap,
				children: [
					!compact && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: style$2.note,
						children: t("restartNote")
					}),
					!compact && presets.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: style$2.presets,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$2.group,
								children: t("presetTitle")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$2.presetRow,
								children: presets.map((preset) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: style$2.presetBtn,
									disabled: saving,
									title: t(preset.hint),
									onClick: () => applyPreset(preset),
									children: t(preset.label)
								}, preset.id))
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$2.note,
								children: t("presetNote")
							})
						]
					}),
					renderFields(fields, "common"),
					!compact && advancedFields.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						style: style$2.advancedToggle,
						onClick: () => setShowAdvanced((prev) => !prev),
						children: showAdvanced ? t("advancedHide") : `${t("advancedShow")}（${advancedFields.length}）`
					}),
					!compact && showAdvanced && renderFields(advancedFields, "advanced"),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: style$2.footer,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: {
									...style$2.btn,
									...saving || !dirty ? style$2.disabled : {}
								},
								disabled: !dirty || saving,
								onClick: () => void save(),
								children: t(saving ? "saving" : "save")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: {
									...style$2.btnGhost,
									...saving || !dirty ? style$2.disabled : {}
								},
								disabled: !dirty || saving,
								onClick: discard,
								children: t("discard")
							}),
							dirty && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: style$2.status,
								children: t("unsaved")
							}),
							saved && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: style$2.status,
								children: t("saved")
							}),
							error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: style$2.error,
								children: error
							})
						]
					})
				]
			});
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
		const SECTION_FIELDS = [
			{
				kind: "toggle",
				group: "diag",
				key: "enabled",
				label: "diagEnabled",
				hint: "diagEnabledHint",
				recommend: "recommendOn"
			},
			{
				kind: "toggle",
				group: "vcs",
				key: "enabled",
				label: "vcsEnabled",
				hint: "vcsEnabledHint",
				recommend: "recommendOn"
			},
			{
				kind: "toggle",
				group: "vcs",
				key: "autoCommit",
				label: "vcsAutoCommit",
				hint: "vcsAutoCommitHint",
				recommend: "recommendOn"
			},
			{
				kind: "select",
				key: "toolsProfile",
				label: "toolsProfile",
				hint: "toolsProfileHint",
				recommend: "recommendCore",
				options: [{
					value: "core",
					label: "toolsProfileCore"
				}, {
					value: "full",
					label: "toolsProfileFull"
				}]
			},
			{
				kind: "select",
				key: "l3Inject",
				label: "l3Inject",
				hint: "l3InjectHint",
				recommend: "recommendL3Off",
				options: [
					{
						value: "off",
						label: "l3InjectOff"
					},
					{
						value: "salience",
						label: "l3InjectSalience"
					},
					{
						value: "query",
						label: "l3InjectQuery"
					}
				]
			},
			{
				kind: "toggle",
				group: "embedding",
				key: "enabled",
				label: "embeddingEnabled",
				hint: "embeddingEnabledHint",
				recommend: "recommendEmbeddingOff"
			}
		];
		/** 高级字段（v0.11.1，默认折叠）：数值调参与低频开关，一般不用动。 */
		const ADVANCED_FIELDS = [
			{
				kind: "number",
				group: "diag",
				key: "maxEvents",
				label: "diagMaxEvents",
				hint: "diagMaxEventsHint",
				min: 0,
				step: 100
			},
			{
				kind: "number",
				group: "vcs",
				key: "debounceMs",
				label: "vcsDebounceMs",
				min: 0,
				step: 100
			},
			{
				kind: "number",
				group: "vcs",
				key: "batch",
				label: "vcsBatch",
				min: 1
			},
			{
				kind: "number",
				group: "embedding",
				key: "timeoutMs",
				label: "embeddingTimeoutMs",
				min: 0,
				step: 100
			},
			{
				kind: "number",
				group: "digest",
				key: "maxMessages",
				label: "digestMaxMessages",
				min: 0
			},
			{
				kind: "number",
				group: "recall",
				key: "minSalience",
				label: "recallMinSalience",
				min: 0,
				step: .05
			},
			{
				kind: "toggle",
				group: "recallNudge",
				key: "enabled",
				label: "nudgeEnabled",
				hint: "nudgeEnabledHint"
			},
			{
				kind: "toggle",
				group: "seed",
				key: "enabled",
				label: "seedEnabled",
				hint: "seedEnabledHint"
			},
			{
				kind: "toggle",
				group: "seed",
				key: "auto",
				label: "seedAuto",
				hint: "seedAutoHint"
			},
			{
				kind: "number",
				group: "seed",
				key: "gitCommits",
				label: "seedGitCommits",
				hint: "seedGitCommitsHint",
				min: 0,
				step: 10
			},
			{
				kind: "number",
				group: "seed",
				key: "maxEntries",
				label: "seedMaxEntries",
				min: 1,
				step: 10
			},
			{
				kind: "number",
				key: "maxBootTokens",
				label: "maxBootTokens",
				min: 0,
				step: 100
			},
			{
				kind: "number",
				key: "maxRuntimeTokens",
				label: "maxRuntimeTokens",
				min: 0,
				step: 100
			},
			{
				kind: "number",
				key: "maxSpaceTokens",
				label: "maxSpaceTokens",
				min: 0,
				step: 100
			},
			{
				kind: "number",
				key: "maxViewTokens",
				label: "maxViewTokens",
				hint: "maxViewTokensHint",
				min: 0,
				step: 100
			},
			{
				kind: "number",
				key: "l1MaxCharsPerLine",
				label: "l1MaxCharsPerLine",
				hint: "l1MaxCharsPerLineHint",
				min: 0,
				step: 20
			},
			{
				kind: "toggle",
				key: "subagentInject",
				label: "subagentInject",
				hint: "subagentInjectHint"
			}
		];
		/**
		* 一键预设（v0.11.1）。值 = 项目实测推荐值，不是新机制：
		* 组值只写该组里需要改的键，应用时与当前生效值合并（未列出的键保持原值）。
		*/
		const SECTION_PRESETS = [
			{
				id: "recommended",
				label: "presetRecommended",
				hint: "presetRecommendedHint",
				values: {
					diag: {
						enabled: true,
						maxEvents: 2e3
					},
					vcs: {
						enabled: true,
						autoCommit: true
					},
					embedding: { enabled: false },
					recallNudge: { enabled: false },
					digest: { maxMessages: 24 },
					recall: { minSalience: .25 },
					seed: {
						enabled: true,
						auto: false
					},
					toolsProfile: "core",
					l3Inject: "off",
					subagentInject: false,
					maxBootTokens: 600,
					maxRuntimeTokens: 1200,
					maxSpaceTokens: 800,
					maxViewTokens: 2e3,
					l1MaxCharsPerLine: 160
				}
			},
			{
				id: "lean",
				label: "presetLean",
				hint: "presetLeanHint",
				values: {
					toolsProfile: "core",
					l3Inject: "off",
					subagentInject: false,
					embedding: { enabled: false },
					digest: { maxMessages: 40 },
					recall: { minSalience: .3 },
					maxBootTokens: 400,
					maxRuntimeTokens: 800,
					maxSpaceTokens: 400,
					maxViewTokens: 1200,
					l1MaxCharsPerLine: 120
				}
			},
			{
				id: "full",
				label: "presetFull",
				hint: "presetFullHint",
				values: {
					toolsProfile: "full",
					l3Inject: "salience",
					seed: {
						enabled: true,
						auto: true
					},
					maxBootTokens: 800,
					maxRuntimeTokens: 1600,
					maxSpaceTokens: 1e3,
					maxViewTokens: 3e3,
					l1MaxCharsPerLine: 200
				}
			}
		];
		/**
		* 历史 `CARD_FIELDS`（settings.plugin.item 可配置卡片用）已在 v0.11.2 删除：
		* 该槽位 v0.5.3 就撤销了，表一直没人引用，还带着已删除的 `webui` 字段。
		*/
		//#endregion
		//#region src/client/panel.tsx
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
		const LAYERS = [
			"l1",
			"l2",
			"l3"
		];
		/**
		* 三层各自的视觉标识（v0.11.2）。
		* 颜色只用主题 token：L1 原始流水取中性 idle、L2 笔记取品牌主色、L3 事实取成功色，
		* 明/暗主题下都成立（不做 alpha 叠加，避免 token 无法透明化的问题）。
		*/
		const LAYER_COLOR = {
			l1: "var(--dsw-alias-state-idle-primary)",
			l2: "var(--dsw-alias-brand-primary)",
			l3: "var(--dsw-alias-state-success-primary)"
		};
		function layerLabelKey(layer) {
			return layer === "l1" ? "layerL1" : layer === "l2" ? "layerL2" : "layerL3";
		}
		/** 百分比文案：占比取整到 0 但确实有条目时显示「<1%」，避免读成"没有"。 */
		function formatPercent(count, percent) {
			if (count > 0 && percent === 0) return "<1%";
			return `${percent}%`;
		}
		/** 层图标（内联 SVG，跟随 currentColor；不引外部资源）。 */
		function LayerIcon({ layer }) {
			const common = {
				width: 14,
				height: 14,
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: 1.4,
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": true
			};
			if (layer === "l1") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				...common,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.5 4h11M2.5 8h8M2.5 12h5" })
			});
			if (layer === "l2") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				...common,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4 2.5h5l3 3v8H4z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9 2.5v3h3" })]
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				...common,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4.5 2.5h7v11l-3.5-2.6-3.5 2.6z" })
			});
		}
		/** 带 HTTP 状态码的端点错误（404 单独给"路由未注册"的提示）。 */
		var EndpointError = class extends Error {
			status;
			constructor(status) {
				super(`HTTP ${status}`);
				this.status = status;
			}
		};
		async function getJson(path) {
			const response = await fetch(PANEL_PATH + path, { headers: { accept: "application/json" } });
			if (!response.ok) throw new EndpointError(response.status);
			return await response.json();
		}
		function messageOf(error) {
			return error instanceof Error ? error.message : String(error);
		}
		function formatTime(value) {
			if (value === null || value === void 0 || value === "") return "—";
			const date = new Date(value);
			return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
		}
		const style$1 = {
			panel: {
				display: "flex",
				flexDirection: "column",
				gap: 12,
				padding: "18px 20px 32px",
				minWidth: 0
			},
			head: {
				display: "flex",
				alignItems: "flex-start",
				justifyContent: "space-between",
				gap: 12,
				flexWrap: "wrap"
			},
			titleWrap: {
				display: "flex",
				flexDirection: "column",
				gap: 3,
				minWidth: 0
			},
			title: {
				margin: 0,
				fontSize: 15,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			subtitle: {
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)",
				lineHeight: 1.45
			},
			actions: {
				display: "flex",
				alignItems: "center",
				gap: 8,
				flex: "0 0 auto"
			},
			card: {
				display: "flex",
				flexDirection: "column",
				gap: 10,
				border: "1px solid var(--dsw-alias-border-l1)",
				borderRadius: 10,
				background: "var(--dsw-alias-bg-layer-1)",
				padding: "12px 14px",
				minWidth: 0
			},
			cardHead: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: 10
			},
			cardTitle: {
				margin: 0,
				fontSize: 13,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			grid: {
				display: "grid",
				gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
				gap: 10
			},
			cellLabel: {
				fontSize: 11,
				color: "var(--dsw-alias-label-secondary)",
				marginBottom: 3
			},
			cellValue: {
				fontSize: 13,
				color: "var(--dsw-alias-label-primary)",
				wordBreak: "break-all"
			},
			layerBar: {
				display: "flex",
				gap: 2,
				height: 8,
				width: "100%",
				borderRadius: 999,
				overflow: "hidden",
				background: "var(--dsw-alias-bg-layer-2)"
			},
			layerList: {
				display: "grid",
				gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
				gap: 8
			},
			layerItem: {
				display: "flex",
				alignItems: "center",
				gap: 6,
				minWidth: 0
			},
			layerIcon: {
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				width: 18,
				height: 18,
				flex: "0 0 auto"
			},
			layerName: {
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)",
				flex: "0 0 auto"
			},
			layerCount: {
				fontSize: 13,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			layerPct: {
				fontSize: 11,
				color: "var(--dsw-alias-label-secondary)",
				marginLeft: "auto"
			},
			badge: {
				display: "inline-block",
				border: "1px solid currentColor",
				borderRadius: 999,
				padding: "0 8px",
				fontSize: 11,
				lineHeight: "17px",
				whiteSpace: "nowrap"
			},
			hint: {
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)",
				lineHeight: 1.5
			},
			error: {
				fontSize: 12,
				color: "var(--dsw-alias-state-error-primary)",
				lineHeight: 1.5
			},
			button: {
				appearance: "none",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 8,
				background: "transparent",
				color: "var(--dsw-alias-label-primary)",
				padding: "4px 12px",
				fontSize: 12,
				cursor: "pointer",
				fontFamily: "inherit"
			},
			primaryButton: {
				appearance: "none",
				border: 0,
				borderRadius: 8,
				background: "var(--dsw-alias-label-primary)",
				color: "var(--dsw-alias-bg-layer-1)",
				padding: "5px 14px",
				fontSize: 12,
				cursor: "pointer",
				fontFamily: "inherit"
			},
			link: {
				color: "var(--dsw-alias-brand-primary)",
				fontSize: 12,
				textDecoration: "none"
			},
			searchRow: {
				display: "flex",
				alignItems: "center",
				gap: 8,
				flexWrap: "wrap"
			},
			input: {
				flex: "1 1 220px",
				minWidth: 160,
				background: "var(--dsw-alias-bg-base)",
				color: "var(--dsw-alias-label-primary)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 8,
				padding: "6px 10px",
				fontSize: 13,
				fontFamily: "inherit",
				boxSizing: "border-box"
			},
			layerRow: {
				display: "flex",
				alignItems: "center",
				gap: 10,
				flexWrap: "wrap"
			},
			layerLabel: {
				display: "inline-flex",
				alignItems: "center",
				gap: 4,
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)",
				cursor: "pointer"
			},
			check: {
				width: 14,
				height: 14,
				accentColor: "var(--dsw-alias-brand-primary)",
				cursor: "pointer"
			},
			hits: {
				display: "flex",
				flexDirection: "column",
				gap: 8
			},
			hit: {
				border: "1px solid var(--dsw-alias-border-l1)",
				borderRadius: 8,
				background: "var(--dsw-alias-bg-layer-2)",
				padding: "8px 10px",
				minWidth: 0
			},
			hitMeta: {
				fontSize: 11,
				color: "var(--dsw-alias-label-secondary)",
				marginBottom: 3,
				wordBreak: "break-all"
			},
			hitBody: {
				fontSize: 13,
				color: "var(--dsw-alias-label-primary)",
				whiteSpace: "pre-wrap",
				wordBreak: "break-word"
			},
			diagEvent: {
				borderTop: "1px solid var(--dsw-alias-border-l1)",
				paddingTop: 8,
				marginTop: 2,
				display: "flex",
				flexDirection: "column",
				gap: 3
			},
			diagMeta: {
				fontSize: 11,
				color: "var(--dsw-alias-label-secondary)",
				display: "flex",
				alignItems: "center",
				gap: 6,
				flexWrap: "wrap"
			}
		};
		/** 一枚状态徽标：颜色走主题 token，明/暗主题都成立。 */
		function Badge({ tone, label }) {
			const color = tone === "ok" ? "var(--dsw-alias-state-success-primary)" : tone === "warn" ? "var(--dsw-alias-state-warn-primary)" : tone === "error" ? "var(--dsw-alias-state-error-primary)" : "var(--dsw-alias-state-idle-primary)";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: {
					...style$1.badge,
					color
				},
				children: label
			});
		}
		function Cell({ label, children }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: style$1.cellLabel,
				children: label
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: style$1.cellValue,
				children
			})] });
		}
		function MemoryPanel({ t }) {
			const [status, setStatus] = (0, react.useState)(null);
			const [diag, setDiag] = (0, react.useState)(null);
			const [loading, setLoading] = (0, react.useState)(true);
			const [error, setError] = (0, react.useState)(null);
			const [query, setQuery] = (0, react.useState)("");
			const [layers, setLayers] = (0, react.useState)({
				l1: true,
				l2: true,
				l3: true
			});
			const [hits, setHits] = (0, react.useState)(null);
			const [searching, setSearching] = (0, react.useState)(false);
			const [searchError, setSearchError] = (0, react.useState)(null);
			const [searched, setSearched] = (0, react.useState)(false);
			const refresh = (0, react.useCallback)(async () => {
				setLoading(true);
				setError(null);
				try {
					const [nextStatus, nextDiag] = await Promise.all([getJson("/api/status"), getJson("/api/diag")]);
					setStatus(nextStatus);
					setDiag(nextDiag.summary);
				} catch (cause) {
					setError(cause instanceof EndpointError && cause.status === 404 ? t("panelRouteMissing") : messageOf(cause));
				} finally {
					setLoading(false);
				}
			}, [t]);
			(0, react.useEffect)(() => {
				refresh();
			}, [refresh]);
			const runSearch = async () => {
				const trimmed = query.trim();
				if (trimmed === "") {
					setSearched(true);
					setHits(null);
					setSearchError(t("searchEmptyQuery"));
					return;
				}
				const selected = LAYERS.filter((layer) => layers[layer]);
				setSearching(true);
				setSearchError(null);
				try {
					const result = await getJson(`/api/search?q=${encodeURIComponent(trimmed)}&layers=${encodeURIComponent(selected.join(","))}`);
					setHits(result.hits);
					setSearched(true);
				} catch (cause) {
					setHits(null);
					setSearched(true);
					setSearchError(cause instanceof EndpointError && cause.status === 404 ? t("panelRouteMissing") : messageOf(cause));
				} finally {
					setSearching(false);
				}
			};
			const statusBadge = (() => {
				if (status === null) return null;
				if (status.availability === "unavailable") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
					tone: "error",
					label: t("availabilityUnavailable")
				});
				if (status.availability === "empty") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
					tone: "warn",
					label: t("availabilityEmpty")
				});
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
					tone: "ok",
					label: status.ready ? t("ready") : t("notReady")
				});
			})();
			const vcsBadge = (() => {
				if (status === null) return null;
				if (!status.vcs.enabled) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
					tone: "off",
					label: t("vcsDisabled")
				});
				if (status.vcs.ready) {
					const branch = status.vcs.branch ?? "—";
					return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
						tone: "ok",
						label: `${t("vcsOn")} ${branch} · ${status.vcs.commits}`
					});
				}
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
					tone: "warn",
					label: t("vcsDegraded")
				});
			})();
			const searchBadge = (() => {
				if (status === null) return null;
				if (!status.embedding.enabled) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
					tone: "off",
					label: t("embeddingOff")
				});
				return status.embedding.ready ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
					tone: "ok",
					label: t("embeddingFused")
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
					tone: "warn",
					label: t("embeddingDegraded")
				});
			})();
			const hitGroups = (() => {
				if (hits === null) return [];
				return LAYERS.map((layer) => ({
					layer,
					items: hits[layer] ?? []
				})).filter((group) => group.items.length > 0);
			})();
			const breakdown = layerBreakdown(status?.counts ?? {
				l1: 0,
				l2: 0,
				l3: 0
			});
			const layerTotal = breakdown.total;
			const shareOf = (layer) => breakdown.shares.find((share) => share.layer === layer) ?? {
				count: 0,
				percent: 0
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: style$1.panel,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: style$1.head,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: style$1.titleWrap,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
								style: style$1.title,
								children: t("panelTitle")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$1.subtitle,
								children: t("panelSubtitle")
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: style$1.actions,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: style$1.button,
								disabled: loading,
								onClick: () => void refresh(),
								children: loading ? t("loading") : t("refresh")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
								style: style$1.link,
								href: "/dev-memory/",
								target: "_blank",
								rel: "noreferrer",
								children: t("openExternal")
							})]
						})]
					}),
					error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: style$1.error,
						children: `${t("loadFailed")}${error}`
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						style: style$1.card,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: style$1.cardHead,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
								style: style$1.cardTitle,
								children: t("statusTitle")
							}), statusBadge]
						}), status === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: style$1.hint,
							children: error !== null ? t("statusUnavailable") : t("loading")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: style$1.grid,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cell, {
										label: t("labelRoot"),
										children: status.root
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cell, {
										label: t("labelLastDigest"),
										children: formatTime(status.lastDigestAt)
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cell, {
										label: t("labelVcs"),
										children: vcsBadge
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cell, {
										label: t("labelSearchMode"),
										children: searchBadge
									})
								]
							}),
							status.availability === "unavailable" && status.unavailableReason !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$1.error,
								children: status.unavailableReason
							}),
							status.indexStale && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$1.hint,
								children: t("indexStaleHint")
							})
						] })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						style: style$1.card,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: style$1.cardHead,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
								style: style$1.cardTitle,
								children: t("layerTitle")
							}), layerTotal > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: style$1.hint,
								children: `${t("layerTotal")} ${layerTotal}`
							})]
						}), status === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: style$1.hint,
							children: t("loading")
						}) : layerTotal === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: style$1.hint,
							children: t("layerEmpty")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: style$1.layerBar,
							children: LAYERS.map((layer) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: {
								flexGrow: shareOf(layer).count,
								background: LAYER_COLOR[layer],
								height: "100%",
								borderRadius: 999
							} }, layer))
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: style$1.layerList,
							children: LAYERS.map((layer) => {
								const share = shareOf(layer);
								return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: style$1.layerItem,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: {
												...style$1.layerIcon,
												color: LAYER_COLOR[layer]
											},
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LayerIcon, { layer })
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: style$1.layerName,
											children: t(layerLabelKey(layer))
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: style$1.layerCount,
											children: share.count
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: style$1.layerPct,
											children: formatPercent(share.count, share.percent)
										})
									]
								}, layer);
							})
						})] })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						style: style$1.card,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: style$1.cardHead,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
								style: style$1.cardTitle,
								children: t("diagTitle")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
								tone: "off",
								label: t("readonlyBadge")
							})]
						}), diag === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: style$1.hint,
							children: t("loading")
						}) : diag.enabled === false ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: style$1.hint,
							children: t("diagDisabled")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: style$1.grid,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cell, {
									label: t("diagTotal"),
									children: diag.total
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cell, {
									label: t("diagError"),
									children: diag.error
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cell, {
									label: t("diagUnexpected"),
									children: diag.unexpected
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cell, {
									label: t("diagInfo"),
									children: diag.info
								})
							]
						}), (diag.recent ?? []).length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: style$1.hint,
							children: t("diagEmpty")
						}) : (diag.recent ?? []).slice(0, 5).map((event, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: style$1.diagEvent,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: style$1.diagMeta,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
										tone: event.level === "error" ? "error" : event.level === "info" ? "off" : "warn",
										label: event.level
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: event.origin }),
									event.tool !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: event.tool }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: formatTime(event.ts) })
								]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$1.hitBody,
								children: event.message
							})]
						}, `${event.ts}-${index}`))] })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						style: style$1.card,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: style$1.cardHead,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
									style: style$1.cardTitle,
									children: t("searchTitle")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
									tone: "off",
									label: t("readonlyBadge")
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: style$1.searchRow,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									style: style$1.input,
									type: "text",
									value: query,
									placeholder: t("searchPlaceholder"),
									onChange: (event) => setQuery(event.target.value),
									onKeyDown: (event) => {
										if (event.key === "Enter") runSearch();
									}
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: style$1.primaryButton,
									disabled: searching,
									onClick: () => void runSearch(),
									children: searching ? t("searching") : t("searchButton")
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$1.layerRow,
								children: LAYERS.map((layer) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									style: style$1.layerLabel,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										type: "checkbox",
										style: style$1.check,
										checked: layers[layer],
										onChange: (event) => setLayers((prev) => ({
											...prev,
											[layer]: event.target.checked
										}))
									}), t(layer === "l1" ? "layerL1" : layer === "l2" ? "layerL2" : "layerL3")]
								}, layer))
							}),
							searchError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$1.error,
								children: `${t("searchFailed")}${searchError}`
							}),
							hitGroups.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$1.hits,
								children: hitGroups.map((group) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: style$1.hits,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										style: style$1.cellLabel,
										children: `${t(group.layer === "l1" ? "layerL1" : group.layer === "l2" ? "layerL2" : "layerL3")}（${group.items.length}）`
									}), group.items.map((hit) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: style$1.hit,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											style: style$1.hitMeta,
											children: `score ${hit.score.toFixed(3)} · ${hit.id}`
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											style: style$1.hitBody,
											children: hit.summary
										})]
									}, `${group.layer}:${hit.id}`))]
								}, group.layer))
							}),
							searched && searchError === null && hitGroups.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style$1.hint,
								children: t("searchNoHits")
							})
						]
					})
				]
			});
		}
		//#endregion
		//#region src/client/view.tsx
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
		/** 窄屏断点：低于该宽度改为上下堆叠。 */
		const NARROW_QUERY = "(max-width: 900px)";
		/**
		* 视图内局部错误边界（v0.11.0）。
		*
		* 宿主对槽位条目的策略是"组件抛错就整格变空白"（console 里只有一行 `slot entry crashed`），
		* 而本视图一半是不受我们控制的数据面（`/dev-memory/api/*` 的返回形状可能随版本/降级路径变化）。
		* 因此把左栏表单与右栏面板各自包一层边界：一侧塌了另一侧照常可用，
		* 用户也能把错误消息直接贴回来。
		*/
		var RenderBoundary = class extends react.Component {
			state = { message: null };
			static getDerivedStateFromError(error) {
				return { message: error instanceof Error ? error.message : String(error) };
			}
			componentDidCatch(error, info) {
				try {
					console.error("[dev-memory] 会话视图渲染出错", error, info.componentStack);
				} catch {}
			}
			render() {
				if (this.state.message !== null) return this.props.fallback(this.state.message);
				return this.props.children;
			}
		};
		/** 订阅窄屏断点（不依赖宿主注入的 hook，避免槽位 props 契约差异）。 */
		function useNarrow() {
			const read = () => typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(NARROW_QUERY).matches : false;
			const [narrow, setNarrow] = (0, react.useState)(read);
			(0, react.useEffect)(() => {
				if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
				const mql = window.matchMedia(NARROW_QUERY);
				const onChange = () => setNarrow(mql.matches);
				onChange();
				mql.addEventListener("change", onChange);
				return () => mql.removeEventListener("change", onChange);
			}, []);
			return narrow;
		}
		const style = {
			root: {
				display: "flex",
				height: "100%",
				minHeight: 0,
				minWidth: 0,
				overflow: "hidden",
				isolation: "isolate"
			},
			aside: {
				display: "flex",
				flexDirection: "column",
				minWidth: 0,
				minHeight: 0,
				overflowY: "auto",
				padding: "18px 18px 28px"
			},
			asideHead: {
				display: "flex",
				flexDirection: "column",
				gap: 3,
				marginBottom: 12
			},
			title: {
				margin: 0,
				fontSize: 15,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			subtitle: {
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)",
				lineHeight: 1.5
			},
			separator: {
				height: 1,
				background: "var(--dsw-alias-border-l1)",
				margin: "2px 0 10px"
			},
			main: {
				flex: "1 1 auto",
				minWidth: 0,
				minHeight: 0,
				overflowY: "auto"
			},
			crash: {
				fontSize: 12,
				color: "var(--dsw-alias-state-error-primary)",
				lineHeight: 1.6,
				padding: "6px 0",
				wordBreak: "break-word"
			}
		};
		function DevMemoryView({ t, form }) {
			const narrow = useNarrow();
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					...style.root,
					flexDirection: narrow ? "column" : "row"
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
					style: {
						...style.aside,
						...narrow ? {
							flex: "0 0 auto",
							maxHeight: "55%",
							borderBottom: "1px solid var(--dsw-alias-border-l1)"
						} : {
							flex: "0 0 380px",
							maxWidth: "46%",
							borderRight: "1px solid var(--dsw-alias-border-l1)"
						}
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: style.asideHead,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
								style: style.title,
								children: t("settingsTitle")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style.subtitle,
								children: t("settingsSubtitle")
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { style: style.separator }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RenderBoundary, {
							fallback: (message) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: style.crash,
								children: `${t("renderFailed")}${message}`
							}),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DevMemoryForm, {
								form,
								t,
								fields: SECTION_FIELDS,
								advancedFields: ADVANCED_FIELDS,
								presets: SECTION_PRESETS
							})
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("main", {
					style: style.main,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RenderBoundary, {
						fallback: (message) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: {
								...style.crash,
								padding: "18px 20px"
							},
							children: `${t("renderFailed")}${message}`
						}),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemoryPanel, { t })
					})
				})]
			});
		}
		//#endregion
		//#region src/client/locales.ts
		const zh = {
			viewTitle: "记忆",
			settingsTitle: "记忆插件参数",
			settingsSubtitle: "默认只显示 7 个常用开关，数值类参数都收在「高级设置」里；不确定怎么设就点预设「推荐」，再点保存。",
			presetTitle: "快速预设",
			presetNote: "预设只是把推荐值填进表单，点「保存」才写进 profile；预设没列出的参数保持你当前的值。",
			presetRecommended: "推荐（日常）",
			presetRecommendedHint: "项目默认值：面板 + 诊断 + git 回溯开，向量检索关，工具精简，L3 不注入，预算 600/1200/800/2000。",
			presetLean: "省 token",
			presetLeanHint: "工具精简、注入预算收紧（400/800/400/1200）、L3 不注入、digest 更晚触发——上下文紧张时用。",
			presetFull: "功能全开",
			presetFullHint: "12 个独立工具 + L3 按 salience 注入 + 空库自动 seed，预算放宽到 800/1600/1000/3000。",
			advancedShow: "高级设置",
			advancedHide: "收起高级设置",
			recommendOn: "推荐：开启",
			recommendCore: "推荐：精简",
			recommendL3Off: "推荐：不注入",
			recommendEmbeddingOff: "推荐：关闭",
			panelTitle: "记忆库",
			panelSubtitle: "只读视图：库状态、诊断记录与跨层检索（L1 流水 / L2 笔记 / L3 事实）。",
			openExternal: "新标签页打开",
			refresh: "刷新",
			readonlyBadge: "只读",
			loadFailed: "面板加载失败：",
			panelRouteMissing: "面板路由未注册（HTTP 404）：当前宿主没有 webServer 服务（headless 启动时属正常），或插件版本过旧。",
			renderFailed: "这一栏渲染出错（另一栏仍可用）：",
			statusTitle: "库状态",
			statusUnavailable: "库状态不可用：确认宿主确实提供 /dev-memory 路由（重启插件后重试）。",
			labelRoot: "库根",
			labelLastDigest: "最近 digest",
			labelVcs: "版本回溯",
			labelSearchMode: "检索",
			layerTitle: "记忆分层",
			layerTotal: "合计",
			layerEmpty: "库为空：还没有任何记忆条目。",
			ready: "就绪",
			notReady: "未就绪",
			availabilityEmpty: "空库",
			availabilityUnavailable: "不可用",
			indexStaleHint: "索引快照与库内文档数不一致——下一次检索或状态读取会自动重建。",
			vcsDisabled: "未启用",
			vcsDegraded: "降级",
			vcsOn: "VCS on",
			embeddingOff: "BM25",
			embeddingFused: "向量 + BM25",
			embeddingDegraded: "向量降级 BM25",
			diagTitle: "诊断记录",
			diagDisabled: "诊断记录已禁用（diag.enabled=false）。",
			diagTotal: "累计事件",
			diagError: "error（异常）",
			diagUnexpected: "unexpected（不符预期）",
			diagInfo: "info（正常探测）",
			diagEmpty: "暂无异常记录（记录会随使用自动积累）。",
			searchTitle: "检索记忆",
			searchPlaceholder: "检索记忆：跨 L1 流水 / L2 笔记 / L3 事实",
			searchButton: "检索",
			searching: "检索中…",
			searchEmptyQuery: "输入关键词后检索。",
			searchNoHits: "无命中（记忆库中没有相关内容）。",
			searchFailed: "检索失败：",
			layerL1: "L1 流水",
			layerL2: "L2 笔记",
			layerL3: "L3 事实",
			groupDiag: "诊断与异常记录",
			diagEnabled: "启用诊断记录",
			diagEnabledHint: "记录调用异常与不符合预期的行为到 <库>/diag/events.jsonl（实时生效）。",
			diagMaxEvents: "事件保留上限",
			diagMaxEventsHint: "0 = 不限；超过 2 倍上限自动压缩只留最新 N 条（实时生效）。",
			groupNudge: "主动追忆（recall nudge）",
			nudgeEnabled: "启用主动追忆",
			nudgeEnabledHint: "30–240 分钟随机间隔经 agent.followup 温和提醒一次（实时生效）。",
			groupVcs: "版本回溯（git）",
			vcsEnabled: "启用 git 回溯",
			vcsEnabledHint: "关闭后完全跳过 git（实时生效，已有提交历史保留）。",
			vcsAutoCommit: "自动提交",
			vcsAutoCommitHint: "事件驱动自动提交（防抖+计数合并）；关闭则仅边界事件提交。",
			vcsDebounceMs: "防抖窗口（毫秒）",
			vcsBatch: "提交计数阈值（条）",
			groupEmbedding: "向量检索（Ollama，可选）",
			embeddingEnabled: "启用向量检索",
			embeddingEnabledHint: "开启后 L2/L3 写入同步生成向量；检索走向量+BM25 融合（实时生效）。",
			embeddingEndpoint: "Ollama 地址",
			embeddingModel: "嵌入模型",
			embeddingTimeoutMs: "超时（毫秒）",
			groupDigestRecall: "digest / recall 细调",
			digestMaxMessages: "digest 触发消息数",
			recallMinSalience: "注入 top-k 最低 salience",
			l3Inject: "L3 长期事实注入",
			l3InjectHint: "默认「不注入」：L3 的 salience 排序选不出与当前任务相关的事实，会拿老条目占预算；需要时让模型用 devmemory_recall 按需查。下一会话生效。",
			l3InjectOff: "不注入（推荐）",
			l3InjectSalience: "按 salience 取 top-5",
			l3InjectQuery: "按会话首条消息检索",
			groupSeed: "冷启动 seed（项目骨架）",
			seedEnabled: "启用冷启动 seed 能力",
			seedEnabledHint: "库为空时由模型调用，从 git 历史 / package.json / README / 顶层结构生成项目骨架（无 LLM、零成本）。",
			seedAuto: "库为空时自动 seed 一次",
			seedAutoHint: "开启即复刻 Hindsight 的\"零配置开箱\"；默认关——写库是显式动作，由 skill 引导模型按需调用。下一次会话启动生效。",
			seedGitCommits: "读取提交条数",
			seedGitCommitsHint: "seed 读最近多少条 git 提交（0 = 不读 git）。",
			seedMaxEntries: "顶层条目上限",
			groupBudgets: "注入预算（字符）",
			maxBootTokens: "boot 块",
			maxRuntimeTokens: "运行时流水",
			maxSpaceTokens: "L3 空间",
			maxViewTokens: "会话视图总量",
			maxViewTokensHint: "状态块 + L1 回放 + L3 三块合计上限，按序扣减（防止前一块挤光后面）。",
			l1MaxCharsPerLine: "L1 单行摘要字数",
			l1MaxCharsPerLineHint: "流水行是提问原文，超长按此字数截断（0 = 不摘要）。注入只保留\"哪天问过什么\"。",
			subagentInject: "子代理也注入视图",
			subagentInjectHint: "默认关：子代理保留记忆工具但不自动注入状态块/流水/提醒（扇出场景实测零使用）。",
			toolsProfile: "工具暴露面",
			toolsProfileHint: "core = 5 个高频工具 + 1 个 action 式 admin（省约 1.2k tokens/次调用）；full = v0.6 的 12 个独立工具。改动需重启插件生效。",
			toolsProfileCore: "精简（推荐）",
			toolsProfileFull: "完整（12 工具）",
			restartNote: "库位置（storageDir）属启动期绑定，需编辑配置文件后重启；其余参数保存即生效。现在是单库：全部工作区共用一份记忆。",
			save: "保存",
			saving: "保存中…",
			discard: "丢弃",
			reset: "恢复默认",
			unsaved: "有未保存修改",
			saved: "已保存",
			saveFailed: "保存失败，请重试",
			readOnly: "当前设置文档只读（进程内 memory 模式），请重启后再改。",
			loading: "加载中…",
			unavailable: "表单不可用：宿主未挂载本插件条目，或当前 profile 没有设置服务。"
		};
		const en = {
			viewTitle: "Memory",
			settingsTitle: "Memory plugin settings",
			settingsSubtitle: "Only the 7 common switches show by default; numeric knobs live under Advanced. If unsure, pick the “Recommended” preset and save.",
			presetTitle: "Presets",
			presetNote: "A preset only fills the form with recommended values — Save writes them. Parameters it does not list keep your current value.",
			presetRecommended: "Recommended",
			presetRecommendedHint: "Project defaults: panel + diagnostics + git on, vectors off, core tool surface, no L3 injection, budgets 600/1200/800/2000.",
			presetLean: "Lean tokens",
			presetLeanHint: "Core tools, tighter budgets (400/800/400/1200), no L3 injection, digest later — for tight context windows.",
			presetFull: "Everything on",
			presetFullHint: "12 separate tools + L3 by salience + auto-seed on an empty library; budgets raised to 800/1600/1000/3000.",
			advancedShow: "Advanced settings",
			advancedHide: "Hide advanced settings",
			recommendOn: "Recommended: on",
			recommendCore: "Recommended: core",
			recommendL3Off: "Recommended: off",
			recommendEmbeddingOff: "Recommended: off",
			panelTitle: "Memory library",
			panelSubtitle: "Read-only: library status, diagnostics, and cross-layer search (L1 stream / L2 notes / L3 facts).",
			openExternal: "Open in new tab",
			refresh: "Refresh",
			readonlyBadge: "Read-only",
			loadFailed: "Panel failed to load: ",
			panelRouteMissing: "Panel route is not registered (HTTP 404): this Host has no webServer service (normal for a headless launch), or the plugin version is stale.",
			renderFailed: "This column failed to render (the other one still works): ",
			statusTitle: "Library status",
			statusUnavailable: "Library status unavailable: make sure the Host serves the /dev-memory route, then reload the plugin and retry.",
			labelRoot: "Library root",
			labelLastDigest: "Last digest",
			labelVcs: "Versioning",
			labelSearchMode: "Search",
			layerTitle: "Memory layers",
			layerTotal: "Total",
			layerEmpty: "Library is empty: no entries yet.",
			ready: "Ready",
			notReady: "Not ready",
			availabilityEmpty: "Empty",
			availabilityUnavailable: "Unavailable",
			indexStaleHint: "The index snapshot does not match the library — the next status read or search rebuilds it.",
			vcsDisabled: "Disabled",
			vcsDegraded: "Degraded",
			vcsOn: "VCS on",
			embeddingOff: "BM25",
			embeddingFused: "Vector + BM25",
			embeddingDegraded: "Vector degraded to BM25",
			diagTitle: "Diagnostics",
			diagDisabled: "Diagnostics are disabled (diag.enabled=false).",
			diagTotal: "Total events",
			diagError: "error (failures)",
			diagUnexpected: "unexpected",
			diagInfo: "info (probes)",
			diagEmpty: "No abnormal records yet (they accumulate as you use the plugin).",
			searchTitle: "Search memory",
			searchPlaceholder: "Search memory across L1 stream / L2 notes / L3 facts",
			searchButton: "Search",
			searching: "Searching…",
			searchEmptyQuery: "Type a keyword first.",
			searchNoHits: "No hits (nothing relevant in the library).",
			searchFailed: "Search failed: ",
			layerL1: "L1 stream",
			layerL2: "L2 notes",
			layerL3: "L3 facts",
			groupDiag: "Diagnostics",
			diagEnabled: "Enable diagnostics",
			diagEnabledHint: "Record invocation errors and unexpected behavior to <library>/diag/events.jsonl (live).",
			diagMaxEvents: "Event retention cap",
			diagMaxEventsHint: "0 = unlimited; above 2× the cap compaction keeps the newest N (live).",
			groupNudge: "Recall nudge",
			nudgeEnabled: "Enable proactive reminder",
			nudgeEnabledHint: "Gentle followup every 30–240 min via agent.followup (live).",
			groupVcs: "Git versioning",
			vcsEnabled: "Enable git backtrack",
			vcsEnabledHint: "Disabling skips git entirely (live; existing history is kept).",
			vcsAutoCommit: "Auto commit",
			vcsAutoCommitHint: "Event-driven auto commits (debounced+batched); off = boundary commits only.",
			vcsDebounceMs: "Debounce window (ms)",
			vcsBatch: "Commit batch threshold",
			groupEmbedding: "Vector search (Ollama, optional)",
			embeddingEnabled: "Enable vector search",
			embeddingEnabledHint: "Writes generate vectors; search fuses vectors with BM25 (live).",
			embeddingEndpoint: "Ollama endpoint",
			embeddingModel: "Embedding model",
			embeddingTimeoutMs: "Timeout (ms)",
			groupDigestRecall: "Digest / recall tuning",
			digestMaxMessages: "Messages before digest",
			recallMinSalience: "Min salience for boot top-k",
			l3Inject: "L3 fact injection",
			l3InjectHint: "Default “off”: salience ranking cannot tell relevance, so stale facts crowd the budget — let the model call devmemory_recall instead. Takes effect next session.",
			l3InjectOff: "Off (recommended)",
			l3InjectSalience: "Top-5 by salience",
			l3InjectQuery: "Retrieve by first message",
			groupSeed: "Cold-start seed (project skeleton)",
			seedEnabled: "Enable cold-start seeding",
			seedEnabledHint: "Lets the model generate a project skeleton from git history / package.json / README / top-level layout. No LLM, zero cost.",
			seedAuto: "Auto-seed when the library is empty",
			seedAutoHint: "Turn on to mimic Hindsight’s zero-setup behaviour. Off by default — writing is explicit, driven by the skill. Takes effect on the next session start.",
			seedGitCommits: "Commits to read",
			seedGitCommitsHint: "How many recent git commits seed reads (0 = skip git).",
			seedMaxEntries: "Top-level entry cap",
			groupBudgets: "Injection budget (chars)",
			maxBootTokens: "Boot block",
			maxRuntimeTokens: "Runtime stream",
			maxSpaceTokens: "L3 space",
			maxViewTokens: "Session view total",
			maxViewTokensHint: "Combined cap for status + L1 replay + L3, deducted in order (no block can starve the rest).",
			l1MaxCharsPerLine: "L1 line summary length",
			l1MaxCharsPerLineHint: "Stream lines are raw prompts; longer ones are cut at this many chars (0 = no summary).",
			subagentInject: "Inject view into subagents",
			subagentInjectHint: "Off by default: subagents keep the memory tools but get no auto-injected status/stream/reminder.",
			toolsProfile: "Tool surface",
			toolsProfileHint: "core = 5 hot tools + one action-style admin (saves ~1.2k tokens per call); full = the 12 separate tools. Restart the plugin to apply.",
			toolsProfileCore: "Core (recommended)",
			toolsProfileFull: "Full (12 tools)",
			restartNote: "Library location (storageDir) is a boot-time binding — edit the config file and restart. Other settings apply on save. One library is shared by every workspace.",
			save: "Save",
			saving: "Saving…",
			discard: "Discard",
			reset: "Reset",
			unsaved: "Unsaved changes",
			saved: "Saved",
			saveFailed: "Save failed, retry",
			readOnly: "Settings document is read-only (in-process memory mode); restart to edit.",
			loading: "Loading…",
			unavailable: "Form unavailable: the Host does not mount this plugin entry, or this profile has no settings service."
		};
		//#endregion
		//#region src/client/index.tsx
		/** 本客户端插件的完整 id（与包名一致，用于 dsh.client 发现与 __ModuleLoader__ id）。 */
		const PLUGIN_ID = "dsh-plugin-memory-3t";
		/** 会话视图的 entry id（View 标签栏的单元格键；避开宿主自带的 chat/trajectory/context/stats 等）。 */
		const VIEW_ID = "dev-memory";
		/** View 标签栏顺序：排在宿主自带视图（chat 0 / trajectory 10 / context 20 / git-panel 30 / fleet 30 / stats 40）之后。 */
		const VIEW_ORDER = 45;
		const name = PLUGIN_ID;
		/** 依赖的客户端服务（`configForms` 提供宿主条目表单读写）。 */
		const inject = [
			"slots",
			"locale",
			"configForms"
		];
		function apply(ctx) {
			const NS = DEV_MEMORY_SETTINGS_NS;
			const t = ctx.locale.bind(NS);
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), `${PLUGIN_ID}: dictionaries`);
			const form = ctx.configForms.get(DEV_MEMORY_ENTRY_ID);
			ctx.effect(() => ctx.slots.inject("conversation.view", () => ctx.slots.register({
				name: "conversation.view",
				id: VIEW_ID,
				order: VIEW_ORDER,
				label: () => t("viewTitle")
			}, (() => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DevMemoryView, {
				t,
				form
			})))), `${PLUGIN_ID}: conversation view`);
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map