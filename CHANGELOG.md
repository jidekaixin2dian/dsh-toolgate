# Changelog

## 0.4.0 — 2026-12-29

### 中文

- 修复在 DSH 0.4.0-rc.1 中因等待浏览器计时服务而无法打开设置页的问题。预算、MCP 和 Skills 支持深浅主题和窄屏。
- 输入目标 token 数，预览会隐藏的组和预计剩余量，调整勾选后一次应用。全局与已载入的会话都能用，支持撤销最近一次预算修改。预算不足时显示差额。
- 搜索完整工具列表，按占用或还能节省的数量排序。新增子智能体、目标管理、网页检索和电脑操作分组，可从核心工具中另选工具建组。
- 无变化时只传状态摘要，切到其他页或后台时暂停预算轮询。按会话核对仍然可见的定义，已单独隐藏的工具只算一次。列出 Skill 时按目录比对来源。
- 旧窗口提交预算或 MCP 配置时检查版本。保留未勾选替换的敏感参数，回收 Skill 时若保存失败则尝试恢复原目录。
- Skills 页跟随所选会话，支持新版 Web 预设加载的本地 Skill。用户和项目中的同名 Skill 可以分别停用。统一隐藏 MCP 时，单个服务器不会意外解除整条规则。

### English

- Restore the settings entry on DSH 0.4.0-rc.1 by removing the dependency on a browser timer service. All three panels adapt to compact layouts and the host theme.
- Preview a token target, adjust the selected groups, apply once and undo the last budget edit. Global and session budgets both show any remaining gap.
- Search beyond the first 80 tools, sort by cost or additional savings and create custom groups from Core. New groups cover subagents, goals, web tools and computer use.
- Skip unchanged report payloads, pause polling in the background and compare visible definitions per agent. List Skills from summaries without opening every document.
- Check stale budget and MCP edits, preserve masked parameters by default and attempt to undo a Skill move when persistence fails.
- Show Skills for the selected session, including filesystem Skills from Web presets. Keep same-name user and project Skills independent. Restoring individual servers can no longer clear a wildcard MCP rule.

## 0.3.0 — 2026-12-10

### 中文

- 「设置 → 工具闸门 → 预算」可选已载入的会话，查看它的工具预算、隐藏分组或恢复全局默认。设置与 `toolgate action=session` 共享，关闭会话即清除覆盖。逐工具开关沿用全局设置。
- 预算页在切换会话时会等待对应数据，避免旧请求的结果覆盖新选择。项目和反馈入口移到设置页顶部。

### English

- Pick a loaded session under Settings → ToolGate → Budget to inspect its tool budget, hide groups or return to the global defaults. The model's `toolgate action=session` uses the same override. It clears when the session closes. Individual tool switches follow the global settings.
- The budget page waits for the selected session's data when you switch sessions. Project and feedback links are at the top of settings.

## 0.2.8 — 2026-12-05

### 中文

- 删除嵌套组里的最后一个 MCP 时，只删所选服务器，保留旁边的插件配置。
- 两个 DSH 实例分别改不同设置时，保存两次也不会丢掉先前的修改。改到同一项时会提示，不再静默覆盖。
- 预算页的快捷关组按钮保留已隐藏的组。PTC 不会因看不到间接工具，就把它们的逐项开关列为无效。
- 原始来源卸载后，停用的 Skill 不再占住列表，也不会挡住另一个同名 Skill。

### English

- Removing the last MCP server from a nested group now leaves neighboring plugin entries intact.
- When two DSH instances change different settings, both edits persist. Conflicting edits are reported instead of silently overwriting settings.
- Budget shortcuts preserve groups you already hid. PTC no longer treats switches for indirect tools as invalid just because they aren’t listed.
- Disabled skills stop appearing when their original source is removed, and no longer shadow a different skill with the same name.

## 0.2.7 — 2026-12-02

### 中文

- 适配 DSH 0.2.3-alpha.3 的工具注册表。预算页统计单工具开关的节省量，工具和整组同时关闭时只算一次。
- 保护插件管理器和 PTC 的运行入口。新版宿主的 PTC 预算只统计直接工具，分组规则仍在调用时拦截。
- MCP 列表跟随宿主读取启动覆盖。被覆盖的项目在对应配置文件中编辑。

### English

- Support the tool registry in DSH 0.2.3-alpha.3. Budget estimates include per-tool switches and count overlapping group and tool switches once.
- Protect the plugin manager and PTC entry point. On the new host, the PTC budget counts directly callable tools and group rules still apply at dispatch.
- Read command-line MCP overlays in the same order as DSH. Edit overridden entries in their source configuration.

## 0.2.6 — 2026-11-28

**为什么值得更新**：DSH 0.2.3 的宿主 composer（`applyEntryPatches`）起手就返回 `{ data, index }` 而不是条目数组，插件的 MCP 列表仍按数组遍历，于是设置页「工具闸门 → MCP」整块报 `TypeError: rows.flatMap is not a function`，新增 / 编辑 / 删除 / 启停一并不可用。0.2.6 在遍历之前先认形状，认不出的形状退化成「没有服务器」，面板不会再被一条清单拖死。

### 中文

- 新增 `asRows()` 归一化：数组 / `{ data }` / `{ rows }` / `{ servers }` / 其它 → 空表。
- `read()` 里 `basePatches()` 与 `overlays` 一起归一化；`composePatches()` 的入参做同样防御，与宿主 composer 的 oracle 对照语义不变。
- `flatten()` 跳过空洞行，group 展开遇到半结构化数据时不再抛错。
- 回归：`test/mcp-config.test.js` 新增 7 种 composer 返回形状 + 包装后的 base/overlays 用例；`npm test` 78 tests / 67 pass / 0 fail / 11 skipped（skip 为需要真宿主的分支）；CI 的 unit + host（Windows / Linux）四个 job 全绿，含 DSH rc.2 / rc.3 / rc.4 / 0.2.2-rc.1 / 0.2.2-rc.5 五档宿主与浏览器回归。

### English

- Add `asRows()`: array / `{ data }` / `{ rows }` / `{ servers }` / anything else → an empty list.
- Normalize `basePatches()` and `overlays` in `read()`, and defend the `composePatches()` inputs the same way, without changing the oracle comparison against the host composer.
- `flatten()` skips empty rows, so half-structured group contents can no longer throw.
- Regression: `test/mcp-config.test.js` gains 7 composer result shapes plus wrapped base/overlays; `npm test` 78 tests / 67 pass / 0 fail / 11 skipped (host-dependent skips); all four CI jobs (unit + host, Windows / Linux) green, including the rc.2 / rc.3 / rc.4 / 0.2.2-rc.1 / 0.2.2-rc.5 host matrix and browser checks.

## 0.2.5 — 2026-11-26

**为什么值得更新**：DSH 0.2.3 删掉了 `connection.requestRejection()`，改用路由级 `auth` 策略加 `connection.admit()`。插件仍在调那个不存在的函数，于是设置页「工具闸门」直接弹红条 `host authentication unavailable`，整个管理接口（分组、逐工具开关、MCP、Skill）全部 503 不可用——装上去就是个坏面板。0.2.5 把这道缝同时接住新旧两代宿主。

### 中文

- 管理路由声明 `auth: 'required'`：0.2.3+ 由宿主在进入处理器之前就拒绝未认证请求，实测未带凭证直接 `401 unauthorized`。
- 鉴权收敛到新文件 `lib/route-auth.js`，按新到旧尝试：已认证 Peer（宿主已放行）→ `connection.admit()`（0.2.3+，`{peer}` / `{rejection:401|403|503}`）→ `connection.requestRejection()`（0.2.1–0.2.2）。宿主一种都不提供时端点仍然关闭（503），不会退化成匿名可写。
- `admit()` 的入参用 Host 头与 socket 方案补回绝对 URL，Host/Origin 校验与宿主原生路由一致；异常按「未认证」处理，不按「已通过」。
- 回归：`test/route-auth.test.js` 直接覆盖两代接口的放行/拒绝/失败关闭路径与 URL 重建（6 项，无需装 DSH peer 即可跑）。
- 真机验证（DSH 0.2.3-alpha.2，隔离 `DSH_HOME`，挂真实 `WebServer` + `Connection`）：未认证 `401`、认证后 `200` 且返回真实分组、缺插件标头 `403`、非 POST `405`，全程不再出现 `host authentication unavailable`。

### English

- Declare `auth: 'required'` on the management route: on 0.2.3+ the host refuses unauthenticated calls before the handler runs (measured `401 unauthorized`).
- Move the admission decision into `lib/route-auth.js`, newest seam first: an already admitted Peer, then `connection.admit()` (0.2.3+, `{peer}` / `{rejection: 401|403|503}`), then `connection.requestRejection()` (0.2.1–0.2.2). A host exposing none of them still closes the endpoint with 503 instead of degrading to anonymous writes.
- Rebuild the absolute URL for `admit()` from the Host header and the socket scheme, so the host's Host/Origin fences see the same authority as its native routes; a thrown admission counts as unauthenticated, never as admitted.
- Regression: `test/route-auth.test.js` covers admit/reject/fail-closed and URL reconstruction for both seams (6 cases, no DSH peer needed).
- Verified against DSH 0.2.3-alpha.2 with an isolated `DSH_HOME` and the real `WebServer` + `Connection`: unauthenticated `401`, authenticated `200` with live group data, missing plugin header `403`, non-POST `405`, and no `host authentication unavailable` anywhere.

## 0.2.4 — 2026-11-21

### 中文

- 兼容验证扩展到 DSH **0.2.2-rc.5**（`9c2670d3`）并设为默认回归宿主，CI 同步运行 Windows / Linux 单元、宿主与浏览器检查。
- 修复设置页「精简模式」按钮仍走旧版硬编码列表的问题：预算页现直接调用真实三档预设接口（完整预设 / 标准预设 / 精简预设），高亮当前生效预设，且预设不再误隐藏 `skills`。
- 设置页补全逐工具开关与建议分组交互：每个分组支持展开查看工具明细与 token 估算并单独隐藏或恢复（受保护工具保持锁定），发现可聚类前缀时可一键「建为分组」，存在已注销工具名时支持一键清理。
- 保护名单新增 `bash`（与 `pwsh` 同级），避免 Linux / macOS profile 误关 shell 逃生通道；模型 `toolgate action=status` 输出同步列出当前预设与单独隐藏的工具名。

### English

- Extend verified host compatibility to DSH **0.2.2-rc.5** (`9c2670d3`) and make it the default regression host; CI runs Windows/Linux unit, host and browser suites against it.
- Fix the settings page preset button that still sent a legacy hardcoded list: the Budget tab now invokes the real `preset` endpoint (`full` / `standard` / `lite`), highlights the active preset, and no longer hides `skills` via presets.
- Surface per-tool switches and group suggestions in the Budget UI: expand any group to inspect per-tool token estimates and toggle individual tools (protected tools stay locked), adopt suggested prefix groups in one click, and clean up stale `unknownTools` entries.
- Add `bash` to `PROTECTED_TOOLS` alongside `pwsh` so Linux/macOS profiles retain their shell escape hatch, and include the active preset and `disabledTools` in `toolgate action=status`.

## 0.2.3 — 2026-11-19

**为什么值得更新**：0.2.0 起「隐藏分组」一直只改设置、不改请求。DSH 0.2.2 把工具行组合在 **agent preset 作用域**，而闸门是从宿主根的全局视图里算 deny 名单的——根视图里只有工具闸门自己那几个全局工具，于是 deny 恒为空，`tools.restrict()` 一次都没被调用：`applied` 空、每个组的 `hideableTokens` 为 0，只有 `core` 有数字。

- deny 名单改用 **agent 视图**（`tools.schemas(agent)`，含 preset 作用域继承来的工具），这是模型真正收到的那一份；`applied` 与 `hideableTokens` 随之变成真实值。
- `hideableTokens` / `scoped` 只统计宿主 `restrict()` 能接受的名字：被宿主拒绝的会话自身作用域工具（动态注册的 MCP 等）单独上报，不再混进可省 token。
- `restrict()` 遇到会话作用域名字时逐个剔除并重试，而不是整条闸门失败；这些工具的实际调用仍由 dispatch guard 拦截。
- 回归：单测桩改成「全局层 ⊂ agent 层」的真实分层，新用例在旧代码上失败、修复后通过。

隔离装置实测（挂真实 `@deepseek-ai/dsh-tools` 0.2.2-rc.3 注册表，host root → preset → agent 作用域链，闸门设 `disabled: ["ego","watch","remote","schedule"]`）：agent 可见工具 **22 → 13**，**2657 → 1461 tokens**（省 1196），`applied` 由 `[]` 变为 `["sess-1"]`。

**Why update**: since 0.2.0, hiding a group changed settings but not the request. DSH 0.2.2 composes tool rows in the **agent preset scope**, while the gate built its deny list from the host root's global view — which holds only the gate's own global tools. The deny list stayed empty, `tools.restrict()` was never called, `applied` was `[]` and every group reported `hideableTokens: 0` except `core`.

- Build the deny list from the **agent view** (`tools.schemas(agent)`), the definitions the model actually receives.
- Count only names the host accepts as hideable; tools registered in the Agent's own scope are reported separately as `scoped`.
- Drop names the host refuses and retry, instead of failing the whole restriction; the dispatch guard still blocks those calls.
- Regression: the unit stub now models the real global-vs-agent layering; the new case fails on the old code and passes with the fix.

Measured in an isolation harness that mounts the real `@deepseek-ai/dsh-tools` 0.2.2-rc.3 registry over a host root → preset → agent scope chain, with the gate set to `disabled: ["ego","watch","remote","schedule"]`: agent-visible tools **22 → 13**, **2657 → 1461 tokens** (1196 saved), and `applied` went from `[]` to `["sess-1"]`.

## 0.2.2 — 2026-11-17

### 中文

- 设置保存成功后再更新生效状态；写入失败时保留完整旧设置。
- 设置页与模型工具共用分组、逐工具开关、预设和规则的修改流程，保留现有配置字段与核心工具保护。
- 分离设置存储、运行态和分组报表，补充失败路径回归与工程文档；意外入口加载错误直接使测试失败。

### English

- Apply settings only after persistence succeeds; failed writes retain the complete previous settings.
- Use the same commands for settings-page and model-tool changes to groups, per-tool switches, presets and rules, preserving configuration fields and core-tool protection.
- Separate settings storage, runtime state and group reporting, with failure-path regressions and architecture documentation. Unexpected entry-loading errors now fail tests.

## 0.2.1 — 2026-11-14

**为什么值得更新**：DSH 0.2.2 起多了一个 `apply_patch`（一次新增、修改、删除、移动多个文件），它和 `write`/`edit` 是同一类写盘工具，却没被保护名单覆盖。在逐工具开关里点掉它，模型就只剩单文件写入路径，README 里「任何配置都关不掉」这句承诺也就不成立了。

- 保护名单加入 `apply_patch`：与 `write`/`edit` 同级，`disabledTools`、规则、预设、会话覆盖都关不掉它。
- 回归宿主张新增 `0.2.2-rc.3` 并设为默认（`scripts/host.mjs`）；Windows 本地跑通 11 项，浏览器用例按设计跳过（CI 里 `TOOLGATE_BROWSER=1` 会跑）。

**Why update**: DSH 0.2.2 added `apply_patch` (create, edit, delete and move several files in one call). It is a write-path tool like `write`/`edit` but sat outside the protected list, so one per-tool switch could hide it and quietly break the "no configuration can hide these" promise.

- Add `apply_patch` to `PROTECTED_TOOLS`; neither `disabledTools`, rules, presets, nor session overrides can hide it.
- Pin `0.2.2-rc.3` as the default regression host; 11 Windows host tests pass and the browser-only case skips by design.

## 0.2.0 — 2026-11-13

**为什么值得更新**：0.1.x 只能关 MCP / Skill / 记忆 / 定时这四类，ego、remote、watch、
团队这些真正占地方的工具一个都关不掉，只能每轮带着进 prompt。0.2.0 把它们变成可关的组，
`lite` 档在本机实测每轮省下约 1 万个 token 的工具 schema；同时修掉「按工具名隐藏其实
没生效」——那个问题会让新按钮看起来按了没用。

- 分组从写死改成**数据**：`DEFAULT_RULES` 自带 ego / memory / remote / watch /
  schedule / team，`toolgate.json` 的 `rules` 可按 id 覆盖或新增；`core` 仍然不可隐藏。
- 新增 `deriveSuggestions()`：没归组的工具若共享同一前缀（≥3 个，如 `job_*`）会作为
  「建议分组」出现在设置页的 status 里，点一下即可变成规则——插件不再需要为每个新包改代码。
- 新增三档预设 `lite` / `standard` / `full`（`op: preset`），预设永不隐藏 `skills`。
- 新增**逐工具**开关：`disabledTools` + `op: tools-set`，`groupReport().groups[].tools`
  返回每个工具名与 token 估算，供 UI 渲染独立按钮。
- 新增**dispatch guard**：`restrict()` 只从列表里摘掉 schema，模型凭历史记忆仍可点名调用；
  现在 `tools.guard()` 会二次拦截并给出可读理由（按会话/全局分别提示）。
- 保护名单 `PROTECTED_TOOLS`（read/write/edit/glob/grep/pwsh/present/todo_write/
  toolgate/ask_user_question）不会被任何配置隐藏，避免把自己锁死。
- 会话级覆盖（`action=session`）沿用原有语义，参数改为按规则校验。

**Why update**: 0.1.x could only switch MCP / Skill / memory / schedule, so ego,
remote, watch and team tools — the ones that actually cost context — entered every
prompt. They are switchable groups now; the `lite` preset measured roughly 10k
fewer tool-schema tokens per turn here. It also fixes "hide by tool name does
nothing", which made the new switches look broken.

- Groups are data now: shipped `DEFAULT_RULES` plus per-id overrides in
  `toolgate.json`; ungrouped tools stay in the un-hideable `core`.
- `deriveSuggestions()` proposes a group for any ≥3 tools sharing a prefix, so a
  new plugin shows up as a suggestion instead of requiring a code change.
- Presets `lite` / `standard` / `full`; presets never hide `skills`.
- Per-tool switches via `disabledTools` / `op: tools-set`, with per-tool rows and
  token estimates in the status payload.
- A dispatch guard (`tools.guard()`) refuses hidden tools that a model names from
  history, with a scope-aware reason string.
- `PROTECTED_TOOLS` keeps the escape hatches (read/write/pwsh/toolgate/…) visible
  under every configuration.

## 0.1.8 — 2026-11-06

- 默认固定宿主升级到 DSH rc.5，兼容验证扩展到 **0.2.2-rc.1**（2026-11-04 发布；
  其开发者侧变更——统一右键菜单、设置页图标槽、PTC/工具链重构——均不触及本
  插件的绑定面与行为）；保留 rc.2–rc.4 回归。
- The default pinned host moves to DSH rc.5 and verified coverage extends to
  **0.2.2-rc.1** (released 2026-11-04; its developer-facing changes — unified
  context menu, settings icon slot, PTC/tooling restructuring — do not touch
  this plugin's bound surface or behavior). rc.2–rc.4 regressions are retained.
- `scripts/host.mjs` 按条目携带完整 tag（0.2.2 行不再复用 `dsh-v0.2.1-` 前缀拼接），
  宿主目录缺失时给出 setup 提示而非 TypeError。
- `scripts/host.mjs` now carries a full tag per entry (the 0.2.2 line no longer
  fits the `dsh-v0.2.1-<version>` prefix scheme) and reports the setup step when
  the host checkout is missing instead of crashing.

## 0.1.7 — 2026-11-02

- 修复设置页空白：0.1.6 新增的「项目与反馈」直接读取 `ctx.locale`，而插件未声明 `locale` 服务；较新的宿主对该读取直接抛错（`cannot get property "locale" without inject`），整个 `settings.section` 条目被错误边界吞掉，点进「工具闸门」只剩空白。
- 在 `inject` 中声明 `locale`，并将该读取包在 `try/catch` 里回退到 `navigator.language`，与其他可选服务读取保持一致。
- Fix blank settings page: the 0.1.6 project/feedback block read `ctx.locale` without declaring the service. Newer hosts throw on that read, the whole `settings.section` entry is swallowed by the error boundary, and the Toolgate page renders empty. `locale` is now declared and the read falls back to `navigator.language`.
- 新增 3 项客户端渲染回归测试，覆盖「宿主拒绝 locale 服务」时设置页仍渲染，以及中英文文案跟随语言。

## 0.1.6 — 2026-10-31

- 设置页新增「项目与反馈」入口，在预算、MCP、Skills 页面均可打开对应 GitHub 项目或新建反馈；页面加载失败时也保留入口。
- Add project and issue links across settings tabs, including when the main settings panel fails to load.

## 0.1.5 — 2026-10-28

- 发布与更新维护：明确 npm 安装、GitHub 来源迁移、市场检测与重启步骤；保留既有运行时行为。
- 固定并验证 DSH 0.2.1-rc.4，同时保留较旧宿主回归。
- 新增 npm 公开发布配置、tag/main/CI/归档门槛与 Trusted Publishing 工作流；继续复用宿主运行时，不安装第二份 DSH。


## 0.1.4 — 2026-10-26

- 重整中英文 README：安装更新优先，保留兼容与权限边界，开发说明移入独立文档。
- Refresh Chinese/English documentation and installation guidance; runtime behavior is unchanged.
- 使用 GitHub 源安装以支持市场版本检查；包含尚未发包的 rc.2 / rc.3 宿主支持声明。


## Previously unreleased compatibility metadata

- Declare the supported host explicitly: `engines.dsh >=0.2.1-rc.2`, with CI
  continuously verifying both 0.2.1-rc.2 and 0.2.1-rc.3.
- Re-pin the host regression suite to DSH 0.2.1-rc.3 (`1f81c047`): rc.2 → rc.3
  changed no source in the packages this plugin uses, and the authenticated host
  suite passes unchanged (11 passed / 1 browser-gated skip). Shipped plugin
  code and the peer range (`>=0.2.1-rc.1 <0.3.0-0`) are unchanged.

## 0.1.3 — 2026-10-24

- Add an append-only audit log at `DSH_HOME/toolgate-audit.jsonl`: one JSON line
  per management write (op, target id, outcome, timestamp), never containing
  env/header values. It rotates past 1 MiB to `.1` and a failed append never
  blocks the operation it records.
- Tighten the management API: `mcp-add` and `mcp-edit` now accept only the
  documented `{ row }` payload; flattened probe bodies are rejected with the
  normal validation error instead of being silently interpreted.
- Add the `allowSessionOverride` plugin config (default `true`). Set it to `false`
  to make the `toolgate` model tool read-only: `action=session` and `action=reset`
  return a notice without changing tool visibility, so prompt-injected turns
  cannot hide tool groups; the authenticated settings page still owns the gate.
- Cap configuration backups at the 20 most recent copies under
  `DSH_HOME/backups/toolgate/`; pruning runs after a successful write only, so
  failed writes keep their recovery copy. Backup directories are matched by the
  exact `timestamp-uuid` naming pattern and foreign entries are never removed.

## 0.1.2 — 2026-10-23

- Align the release tag and archive, including the scoped client bundle. The
  0.1.1 archive had the fix, but its tag source did not; neither is overwritten.
- Verify published package versions and all archive files against tagged source,
  allowing only Git checkout line endings, and check the GitHub asset digest.
- Correct stale installation/version documentation and remove the stale UI
  version label.

## 0.1.1 — 2026-10-23

- Authenticate management requests using the running host Connection service;
  reject missing auth support and omit secret values from management responses.
- Edit YAML nodes precisely, retain sibling configuration and complex arguments,
  compose profile/global/overlay layers using the host, and back up atomic writes.
- Resolve the current DSH home/profile and selected workspace from host services.
  Keep Skill provider/path identities, scoped restrictions and recoverable trash.
- Own state per plugin instance, release restrictions on unload and clear disposed
  Agent overrides. Roll back Skill toggles if settings cannot be persisted; use
  unique private temporary files and clean failed writes.
- Add Windows/Linux unit, authenticated host/browser and archive-install CI.

See [root-cause evidence](docs/root-cause-fixes.md). Release 0.1.0 lacks these fixes. Its historical assets remain unchanged.

## 0.1.0

Initial Toolgate release after the Context Budget rename. Historical archive;
does not include the authentication, configuration integrity or lifecycle fixes.
