import z from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'dsh-toolgate'
export const inject = ['tools', 'skills', 'webServer']
export const Config = z.object({ allowSessionOverride: z.boolean().default(true) })

import {
  groupFor, isDisabled, isProtectedTool, normalizeDisabled, normalizeRules, shouldApplyGate,
  PRESET_IDS,
} from './groups.js'
import { requestArgs } from './api-payload.js'
import { appendAudit } from './audit.js'
import { createMcpConfig, publicServers } from './mcp-config.js'
import { hostPaths, liveSessionRows, serviceOn } from './host-paths.js'
import { routeAuthentication } from './route-auth.js'
import { createSettingsStore } from './settings-store.js'
import { createGateCommands } from './gate-commands.js'
import { buildGroupReport, tokensOf } from './group-report.js'
import { installSkills } from './skills-runtime.js'

export async function apply(ctx, config = {}) {
  // Prompt-injected traffic reaches the model tool; `false` lets a profile pin
  // the global gate so only the authenticated settings page can change it.
  const allowSessionOverride = config.allowSessionOverride !== false
  const locations = hostPaths(ctx)
  let mcp, mcpError
  try {
    const profile = serviceOn(ctx, 'profileContext')
    const options = { ...locations }
    if (profile) {
      const [{ readBundlePatches, loadOverlayPatches }, { applyEntryPatches }] = await Promise.all([
        import('@deepseek-ai/dsh-app-boot'), import('@deepseek-ai/cordis-plugin-include'),
      ])
      options.basePatches = () => readBundlePatches('dsh', profile)
      options.overlays = Array.isArray(profile.overlayPaths) && typeof loadOverlayPatches === 'function'
        ? () => profile.overlayPaths.flatMap(file => loadOverlayPatches('dsh', file))
        : profile.overlays
      options.compose = applyEntryPatches
    }
    mcp = createMcpConfig(options)
  } catch (error) { mcpError = '无法读取宿主 profile：' + error.message }
  const store = createSettingsStore(locations.home)
  const settings = store.settings
  const runtime = {
    disposed: false,
    timers: new Set(),
    overrides: new Map(),
    applied: new Map(),
    errors: new Map(),
    applying: false,
    // Names the host refused to restrict for an agent. `tools.restrict()` only
    // accepts inherited names (global + ancestor scopes); a tool registered in
    // the agent's own scope throws for the whole call, so it is remembered here
    // and excluded from later deny lists and from the "hideable" estimate.
    unrestrictable: new Set(),
    // Counts/tokens for the full agent-visible tool set. The root tools view
    // only contains global registrations; preset-scoped core tools are only
    // visible through an agent, so the first real request records the full set.
    referenceSchemas: null,
    referenceAgent: undefined,
    references: new WeakMap(),
  }
  const rootCtx = ctx
  let cachedRules, rules, cachedToolNames, exactTools

  function hidden(name, disabledGroups) {
    if (isProtectedTool(name)) return false
    if (cachedToolNames !== settings.disabledToolNames) {
      cachedToolNames = settings.disabledToolNames
      exactTools = new Set(cachedToolNames)
    }
    if (exactTools.has(name)) return true
    if (cachedRules !== settings.userRules) {
      cachedRules = settings.userRules
      rules = normalizeRules(cachedRules)
    }
    return isDisabled(groupFor(name, rules), disabledGroups)
  }

  function fmt(n) {
    const v = Number(n) || 0
    if (v >= 10000) return (v / 10000).toFixed(1) + '万'
    return String(Math.round(v))
  }

  async function skillCatalog(ctx, agent) {
    try {
      const skills = ctx.get?.('skills') ?? ctx.skills
      if (!skills || typeof skills.list !== 'function') return []
      const list = await Promise.resolve(skills.list({ ...(agent ? { cwd: serviceOn(ctx, 'workingDirectory')?.get?.(agent.session), scope: agent } : locations.workspace ? { cwd: locations.workspace } : {}) }))
      return Array.isArray(list) ? list : []
    } catch {
      return []
    }
  }

  const rootRegistry = typeof ctx.tools.getAll === 'function' && typeof ctx.tools.schemas !== 'function'
  function visibleSchemas(agent) {
    const tools = rootCtx.tools
    if (rootRegistry) {
      return tools.getAll(agent).map(({ name, description, parameters, deferLoading }) => ({
        name, description, parameters, ...(deferLoading === true ? { deferLoading } : {}),
      }))
    }
    return tools.schemas(agent)
  }

  function agentVisible(agent) {
    try {
      const visible = visibleSchemas(agent)
      if (Array.isArray(visible) && (rootRegistry || visible.length > 0)) return visible
    } catch { /* tool view not ready yet */ }
    try { return visibleSchemas() } catch { return [] }
  }

  function hideableNames(visible, agent) {
    const visibleDenied = rootRegistry ? runtime.applied.get(agent)?.visibleDenied : undefined
    return visible.map(schema => schema.name).filter(name => !runtime.unrestrictable.has(name) && !visibleDenied?.has(name))
  }

  // `tools.restrict()` validates the whole filter against the host's inherited
  // names and throws on the first scope-local one, which would drop the entire
  // restriction. Keep what the host accepts, remember what it refused (the
  // dispatch guard still blocks those calls) and retry once.
  function restrictHidden(agentTools, deny) {
    const names = deny.filter(name => !runtime.unrestrictable.has(name))
    if (names.length === 0) return undefined
    try {
      return agentTools.restrict({ deny: names })
    } catch (error) {
      const refused = refusedNames(error)
      if (refused.length === 0) throw error
      for (const name of refused) runtime.unrestrictable.add(name)
      const rest = names.filter(name => !runtime.unrestrictable.has(name))
      return rest.length === 0 ? undefined : agentTools.restrict({ deny: rest })
    }
  }

  function refusedNames(error) {
    const message = String(error?.message || '')
    if (!message.includes('unknown global tool')) return []
    return [...message.matchAll(/"([^"]+)"/g)].map(match => match[1])
  }

  async function groupReport(ctx, agent) {
    // The reference set is the agent-visible tool list captured before the gate
    // removed anything; it is what the group table, the savings estimate and the
    // "[已隐藏]" markers describe. The live view is what "当前" reports.
    const current = agentVisible(agent)
    const visible = (agent ? runtime.references.get(agent) : runtime.referenceSchemas) || current
    const directOnly = rootRegistry && visible.length === 1 && visible[0].name === 'run_code'
    return buildGroupReport({
      schemas: visible,
      // Only names the host can actually take out of the next request may be
      // counted as hideable; everything else is reported separately as scoped.
      hideableNames: hideableNames(visible, agent ?? runtime.referenceAgent),
      catalog: await skillCatalog(ctx, agent),
      disabledGroups: agent ? effectiveDisabled(agent) : settings.disabledGroups,
      disabledToolNames: settings.disabledToolNames,
      userRules: settings.userRules,
      preset: agent && runtime.overrides.has(sessionIdOf(agent)) ? 'custom' : settings.preset,
      directOnly,
    })
  }

  function sessionIdOf(agent) {
    return String(agent?.session?.id || agent?.sessionId || agent?.id || 'anonymous')
  }

  function effectiveDisabled(agent) {
    const sid = sessionIdOf(agent)
    return runtime.overrides.has(sid) ? runtime.overrides.get(sid) : settings.disabledGroups
  }

  function setSessionGroups(agent, groups) {
    const sid = sessionIdOf(agent)
    if (groups === null) runtime.overrides.delete(sid)
    else runtime.overrides.set(sid, normalizeDisabled(groups, settings.userRules))
    applyToAgent(agent)
    return effectiveDisabled(agent)
  }

  async function budgetStatus(agent) {
    const sessionId = agent ? sessionIdOf(agent) : ''
    const report = await groupReport(rootCtx, agent)
    return {
      ok: true, ...report, sessionId,
      overridden: sessionId !== '' && runtime.overrides.has(sessionId),
      sessions: allowSessionOverride ? liveSessionRows(rootCtx).map(({ id, label, cwd }) => ({ id, label, cwd })) : [],
      allowSessionOverride,
      applied: [...runtime.applied.keys()].map(sessionIdOf),
      errors: Object.fromEntries(runtime.errors),
    }
  }

  function applyToAgent(agent) {
    const ag = agent?.agent ?? agent
    if (runtime.disposed || !ag || !ag.ctx) return
    const sid = sessionIdOf(ag)
    const disabled = effectiveDisabled(ag)
    const previous = runtime.applied.get(ag)
    if (previous?.disabled === disabled && (!rootRegistry || !agentVisible(ag)
      .some(schema => !previous.visibleDenied.has(schema.name) && hidden(schema.name, disabled)))) return
    if (previous) {
      runtime.applying = true
      try { previous.dispose() } catch { /* stale agent scope */ } finally { runtime.applying = false }
      runtime.applied.delete(ag)
    }
    const visible = agentVisible(ag)
    runtime.references.set(ag, visible)
    if (visible.length > 0 && (!runtime.referenceSchemas || visible.length > runtime.referenceSchemas.length)) {
      runtime.referenceSchemas = visible
      runtime.referenceAgent = ag
    }
    // Both halves of the gate matter: an empty group list with a non-empty
    // exact-tool list must still reach restrict(), otherwise the per-tool
    // buttons update the file and change nothing in the prompt.
    if (!shouldApplyGate(disabled, settings.disabledToolNames)) {
      runtime.errors.delete(sid)
      return
    }
    const agentTools = serviceOn(ag.ctx, 'tools')
    if (!agentTools || typeof agentTools.restrict !== 'function') {
      runtime.errors.set(sid, 'agent ctx has no restrictable tools service')
      return
    }
    const deny = hideableNames(visible)
      .filter(name => hidden(name, disabled))
    // A PTC root exposes only run_code. New registries accept explicitly named
    // bindings even before they appear, while the guard still applies rules.
    if (rootRegistry) {
      for (const name of settings.disabledToolNames) {
        if (!isProtectedTool(name) && !deny.includes(name)) deny.push(name)
      }
    }
    if (deny.length === 0) return
    runtime.applying = true
    try {
      const dispose = restrictHidden(agentTools, deny)
      if (typeof dispose === 'function') {
        const visibleDenied = rootRegistry
          ? new Set(agentVisible(ag).filter(schema => deny.includes(schema.name)).map(schema => schema.name))
          : undefined
        runtime.applied.set(ag, { disabled, dispose, visibleDenied })
        runtime.errors.delete(sid)
      } else {
        runtime.errors.set(sid, deny.length + ' 个工具的注册作用域无法用 restrict 隐藏（会话作用域注册），调用仍由 dispatch guard 拦截：' + deny.join(', '))
      }
    } catch (err) {
      runtime.errors.set(sid, String(err?.message || err))
    } finally {
      runtime.applying = false
    }
  }

  function clearApplied() {
    runtime.applying = true
    try {
      for (const entry of runtime.applied.values()) {
        try { entry.dispose() } catch { /* agent may already be gone */ }
      }
      runtime.applied.clear()
      runtime.errors.clear()
    } finally {
      runtime.applying = false
    }
  }

  async function reportFor(agent) {
    const full = await groupReport(rootCtx, agent)
    let current = full.totals.full
    let currentCount = agentVisible().length
    if (agent?.ctx) {
      try {
        const visible = visibleSchemas(agent)
        currentCount = visible.length
        current = 0
        for (const schema of visible) current += tokensOf(schema)
        // Preserve the full skill-catalog estimate when `skill` is still visible.
        if (visible.some(schema => schema.name === 'skill')) current += full.catalogTokens
      } catch { /* fall back to global estimate */ }
    }
    const overridden = runtime.overrides.has(sessionIdOf(agent))
    const disabled = effectiveDisabled(agent)
    const lines = []
    lines.push('Toolgate' + (overridden ? '（本会话覆盖）' : ''))
    lines.push('完整: ' + fmt(full.totals.full) + ' tokens / ' + fullCount(full) + ' 个工具')
    lines.push('当前: ' + fmt(current) + ' tokens / ' + currentCount + ' 个工具')
    lines.push('节省: ' + fmt(Math.max(0, full.totals.full - current)) + ' tokens')
    lines.push('隐藏组: ' + (disabled.length ? disabled.join(', ') : '无') + (full.preset && full.preset !== 'custom' ? '（预设: ' + full.preset + '）' : ''))
    if (settings.disabledToolNames.length) lines.push('隐藏工具: ' + settings.disabledToolNames.join(', '))
    if (full.directOnly) lines.push('当前为 PTC：统计只包含直接工具。分组规则仍在调用时生效。')
    lines.push('')
    for (const g of full.groups) {
      lines.push('- ' + g.id + ' (' + g.label + '): ' + g.count + ' 个，约 ' + fmt(g.tokens) + ' tokens' + (isDisabled(g.id, disabled) ? ' [已隐藏]' : ''))
    }
    lines.push('')
    lines.push(allowSessionOverride
      ? '用 action=session + disabled=[...] 只改本会话；action=reset 恢复默认。'
      : '会话级覆盖已被宿主设置禁用，请在 设置 → 工具闸门 修改全局闸门。')
    return lines.join('\n')
  }

  function fullCount(report) {
    return report.groups.reduce((sum, g) => sum + g.count, 0)
  }

  function readBody(req, limit = 64 * 1024) {
    return new Promise((resolve, reject) => {
      const chunks = []
      let size = 0, exceeded = false
      req.on('data', chunk => {
        if (exceeded) return
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        size += buffer.length
        if (size > limit) { exceeded = true; chunks.length = 0; reject(Object.assign(new Error('body too large'), { status: 413 })); return }
        chunks.push(buffer)
      })
      req.on('end', () => { if (!exceeded) resolve(Buffer.concat(chunks).toString('utf8')) })
      req.on('error', reject)
      req.on('aborted', () => reject(new Error('request aborted')))
    })
  }

  ctx.effect(() => () => {
    runtime.disposed = true
    for (const timer of runtime.timers) clearTimeout(timer)
    runtime.timers.clear()
    clearApplied()
    runtime.overrides.clear()
    runtime.referenceSchemas = null
  })
  const skillManager = installSkills(ctx, settings, locations, store.save)
  const audit = entry => {
    if (!appendAudit(locations.home, entry)) ctx.logger?.warn?.('Toolgate audit log write failed for %s', entry.op)
  }
  function refreshRestrictions() {
    const active = serviceOn(rootCtx, 'agents')?.list?.() ?? runtime.applied.keys()
    const agents = [...active]
    clearApplied()
    for (const agent of agents) {
      try { applyToAgent(agent) } catch { /* scope can be between registry configurations */ }
    }
  }

  const commands = createGateCommands(store, { audit, invalidate: refreshRestrictions })
  const auditTarget = (op, args) => op === 'mcp-add' || op === 'mcp-edit'
    ? String(args.row?.id || args.row?.serverName || '')
    : String(args.id || args.name || '')

  const tool = defineTool({
    name: 'toolgate',
    description: [
      'Inspect or shrink this session context by hiding tool groups or single tools.',
      'Groups are discovered from the tools that actually registered (ego, remote, watch, team, schedule, memory, skills, mcp:<server>, …),',
      'plus any custom rule in toolgate.json; anything ungrouped stays in core and cannot be hidden.',
      'This changes the very next request, is reversible, and does not restart MCP processes.',
      'Use action=status first. action=session/disabled applies a session-only override, action=reset drops it,',
      'action=preset with lite|standard|full switches the global gate, and action=tools with exact names hides individual tools.',
      'Global settings live in Settings > Toolgate.',
      ...(allowSessionOverride ? [] : ['Session overrides are disabled by the host; only action=status is available.']),
    ].join(' '),
    parameters: {
      action: {
        type: 'string',
        required: true,
        description: 'status | session | reset | preset | tools',
      },
      disabled: {
        type: 'array',
        items: { type: 'string' },
        description: 'Groups to hide: ego, memory, remote, watch, schedule, team, skills, mcp:<server>, mcp (all MCP), or a custom rule id. Empty means show all.',
      },
      preset: {
        type: 'string',
        description: 'With action=preset: lite | standard | full.',
      },
      tools: {
        type: 'array',
        items: { type: 'string' },
        description: 'With action=tools: exact tool names to hide globally. Protected tools (read/write/pwsh/toolgate/…) are ignored.',
      },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent) return 'No active agent context; toolgate only works inside a session.'
      const action = String(args.action || 'status').trim().toLowerCase()
      if (action === 'status') return reportFor(agent)
      if (!allowSessionOverride) {
        return '会话级覆盖已被宿主设置禁用（allowSessionOverride=false）；全局工具闸门只能在 设置 → 工具闸门 中修改。\n\n' + await reportFor(agent)
      }
      if (action === 'reset') {
        setSessionGroups(agent, null)
        return '已恢复全局工具闸门。\n\n' + await reportFor(agent)
      }
      if (action === 'session') {
        const disabled = setSessionGroups(agent, args.disabled ?? [])
        return '已应用本会话覆盖：' + (disabled.length ? disabled.join(', ') : '全部显示') +
          '\n\n' + await reportFor(agent)
      }
      if (action === 'preset') {
        const name = String(args.preset || '').trim().toLowerCase()
        if (!PRESET_IDS.includes(name)) {
          return '未知预设 "' + name + '"。可选：' + PRESET_IDS.join(' / ') +
            '\n\n' + await reportFor(agent)
        }
        try { commands.selectPreset(name) } catch (error) { return '保存失败：' + (error?.message || error) }
        applyToAgent(agent)
        return '已切换到 ' + name + ' 档（全局）：' + (settings.disabledGroups.length ? settings.disabledGroups.join(', ') : '全部显示') +
          '\n\n' + await reportFor(agent)
      }
      if (action === 'tools') {
        try { commands.setHiddenTools(args.tools) } catch (error) { return '保存失败：' + (error?.message || error) }
        applyToAgent(agent)
        return '已隐藏 ' + settings.disabledToolNames.length + ' 个具体工具：' +
          (settings.disabledToolNames.length ? settings.disabledToolNames.join(', ') : '无') +
          '\n\n' + await reportFor(agent)
      }
      return 'Unknown action "' + action + '". Use status, session, reset, preset or tools.'
    },
  })
  ctx.tools.register(tool)

  // `restrict()` only removes a schema from the model-facing list; a model that
  // replays a name from history still reaches dispatch. The guard makes the
  // switch a gate instead of a hint, and it is evaluated per calling agent so a
  // session override stays session-scoped.
  try {
    if (typeof ctx.tools.guard === 'function') {
      const disposeGuard = ctx.tools.guard((execution) => {
        const name = execution?.name
        if (typeof name !== 'string' || name === '') return undefined
        const agent = execution?.agent
        const disabled = effectiveDisabled(agent)
        if (!hidden(name, disabled)) return undefined
        const scope = runtime.overrides.has(sessionIdOf(agent)) ? '本会话' : '全局'
        return `"${name}" 已被 Toolgate 的${scope}闸门隐藏。用 toolgate action=status 查看分组与当前闸门，或在 设置 → 工具闸门 里打开它。`
      })
      ctx.effect(() => () => { try { disposeGuard?.() } catch { /* agent scope gone */ } })
    }
  } catch (error) {
    ctx.logger?.warn?.('dsh-toolgate: dispatch guard unavailable (%s)', String(error?.message || error))
  }

  // Every request passes here before prompt assembly. Applying the restriction
  // in this hook means the schemas disappear without touching any config or
  // restarting the MCP client process.
  ctx.on('agent/pre-step', (agent, next) => {
    try { applyToAgent(agent) } catch (err) {
      console.warn('[dsh-toolgate] apply failed:', err?.message || err)
    }
    return typeof next === 'function' ? next() : undefined
  })

  // The inbox claims work before either host snapshots its tool schemas.
  ctx.on('agent/inbox/claimed', ({ agent }) => {
    try { applyToAgent(agent) } catch { /* the dispatch guard remains active */ }
  })
  if (rootRegistry) {
    ctx.on('tools/result', execution => {
      try { applyToAgent(execution.agent) } catch { /* the dispatch guard remains active */ }
    })
  }

  // Workflow/subagent creation can begin its first step before a pre-step
  // listener attached at the root has run. Apply once at creation too, then
  // re-check on the next tick when the child's tool scope is fully installed.
  ctx.on('agent/created', (agent) => {
    try { applyToAgent(agent) } catch { /* tools not installed yet */ }
    const timer = setTimeout(() => {
      runtime.timers.delete(timer)
      try { applyToAgent(agent) } catch (err) {
        console.warn('[dsh-toolgate] child apply failed:', err?.message || err)
      }
    }, 0)
    runtime.timers.add(timer)
    if (typeof timer?.unref === 'function') timer.unref()
  })

  // Last-resort catch for workflow children whose first step is already in
  // flight when creation handlers run. `applyToAgent` is idempotent per key.
  ctx.on('agent/status', (agent) => {
    try { applyToAgent(agent) } catch { /* not a scoped agent event */ }
  })

  // Dynamic MCP managers (community dsh-mcp-manager, lazy-mcp) add/remove
  // agent-scoped tools at runtime. Rebuild the baseline and re-apply the
  // restriction before any agent assembles a request; ignore events caused by our own
  // restrict()/dispose() calls to avoid a churn loop.
  ctx.on('tools/change', () => {
    if (runtime.applying) return
    runtime.referenceSchemas = null
    runtime.referenceAgent = undefined
    runtime.references = new WeakMap()
    // A registration change may also move a name between scopes, so give the
    // names the host refused another chance instead of excluding them forever.
    runtime.unrestrictable.clear()
    refreshRestrictions()
  })

  ctx.on('agent/disposed', ({ agent }) => {
    const applied = runtime.applied.get(agent)
    if (applied) { runtime.applying = true; try { applied.dispose() } finally { runtime.applying = false } }
    runtime.applied.delete(agent)
    if (runtime.referenceAgent === agent) {
      runtime.referenceAgent = undefined
      runtime.referenceSchemas = null
    }
    runtime.errors.delete(sessionIdOf(agent))
    runtime.overrides.delete(sessionIdOf(agent))
  })

  const webServer = ctx.webServer ?? (() => { try { return ctx.get('webServer') } catch { return undefined } })()
  if (webServer) {
    ctx.effect(() => webServer.register({
      kind: 'exact',
      path: '/dsh-toolgate/api',
      // Ask the host to admit the caller itself (0.2.3+ reads this policy);
      // the handler still re-checks whatever the host exposes, so an older
      // host that ignores the policy stays authenticated too.
      auth: 'required',
      handler: async (req, res, peer) => {
        const send = (code, value) => {
          res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          res.end(JSON.stringify(value))
        }
        const header = (name) => {
          const value = req.headers?.[name]
          return Array.isArray(value) ? value[0] ?? '' : value ?? ''
        }
        // `op` lives outside the try so the failure audit below can name it.
        let op = ''
        try {
          const rejected = routeAuthentication({ connection: serviceOn(ctx, 'connection'), req, peer })
          if (rejected) return send(rejected.status, { ok: false, error: rejected.error })
          if (String(req.method || '').toUpperCase() !== 'POST') return send(405, { ok: false, error: 'method not allowed' })
          if (header('x-dsh-plugin') !== 'dsh-toolgate') return send(403, { ok: false, error: 'missing plugin gate header' })
          if (!/^application\/json(?:\s*;|$)/i.test(header('content-type'))) return send(415, { ok: false, error: 'expected application/json' })
          let payload
          try { payload = JSON.parse(await readBody(req)) } catch (error) { return send(error.status || 400, { ok: false, error: error.status === 413 ? 'request body too large' : 'invalid JSON body' }) }
          if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return send(400, { ok: false, error: 'expected JSON object' })
          op = String(payload.op || '')
          const args = requestArgs(payload)
          if (op === 'status' && !args.sessionId) return send(200, await budgetStatus())
          if (['status', 'session-set', 'session-reset'].includes(op)) {
            if (!allowSessionOverride) return send(403, { ok: false, error: '当前 profile 已关闭会话预算设置' })
            const row = liveSessionRows(ctx).find(row => row.id === args.sessionId)
            if (!row) return send(404, { ok: false, error: '该会话已关闭，请重新选择' })
            if (op === 'session-set' && !Array.isArray(args.disabled)) {
              return send(400, { ok: false, error: 'expected disabled groups array' })
            }
            if (op === 'session-set' && args.expectedDisabled !== undefined) {
              const current = effectiveDisabled(row.agent)
              const expected = args.expectedDisabled
              if (!Array.isArray(expected)) return send(400, { ok: false, error: 'expected snapshot of disabled groups' })
              if (current.length !== expected.length || current.some(group => !expected.includes(group))) {
                return send(409, { ...(await budgetStatus(row.agent)), ok: false, conflict: true,
                  error: '此会话的分组已更新。请确认当前设置后重试。' })
              }
            }
            if (op === 'status') applyToAgent(row.agent)
            else {
              const disabled = setSessionGroups(row.agent, op === 'session-reset' ? null : args.disabled)
              audit({ op, sessionId: row.id, ...(op === 'session-set' ? { disabled } : {}) })
            }
            return send(200, await budgetStatus(row.agent))
          }
          if (op === 'set') commands.setHiddenGroups(args.disabled)
          else if (op === 'preset') {
            const preset = String(args.preset || '').trim().toLowerCase()
            if (!PRESET_IDS.includes(preset)) return send(400, { ok: false, error: 'unknown preset: ' + preset })
            commands.selectPreset(preset)
          } else if (op === 'tools-set') commands.setHiddenTools(args.tools)
          else if (op === 'rules-set') commands.replaceGroupingRules(args.rules)
          if (['set', 'preset', 'tools-set', 'rules-set'].includes(op)) {
            return send(200, await budgetStatus())
          }
          if (op.startsWith('mcp-')) {
            if (!mcp) return send(503, { ok: false, error: mcpError || 'current profile unavailable' })
            const operations = {
              'mcp-list': () => mcp.listServers(),
              'mcp-add': () => mcp.addServer(args.row),
              'mcp-edit': () => mcp.editServer(args.row),
              'mcp-remove': () => mcp.removeServer(args.id),
              'mcp-enabled': () => mcp.setServerEnabled(args.id, args.enabled !== false),
            }
            if (!operations[op]) return send(400, { ok: false, error: 'unknown operation' })
            try {
              const result = operations[op]()
              if (op !== 'mcp-list') audit({ op, id: auditTarget(op, args) })
              return send(200, { ok: true, ...publicServers(result) })
            } catch (error) {
              audit({ op, id: auditTarget(op, args), error: String(error?.message || error) })
              return send(400, { ok: false, error: error.message })
            }
          }
          const skillsOps = { 'skills-list': 'list', 'skill-toggle': 'toggle', 'skill-create': 'create', 'skill-delete': 'delete' }
          if (skillsOps[op]) {
            try {
              const result = await skillManager[skillsOps[op]](args)
              if (op !== 'skills-list') audit({ op, name: String(args.name || ''), ...(op === 'skill-toggle' ? { enabled: args.enabled !== false } : {}) })
              return send(200, { ok: true, ...result })
            } catch (error) {
              audit({ op, name: String(args.name || ''), error: String(error?.message || error) })
              return send(400, { ok: false, error: error.message })
            }
          }
          return send(400, { ok: false, error: 'unknown operation: ' + op })
        } catch (err) {
          audit({ op: String(op || ''), error: String(err?.message || err) })
          send(500, { ok: false, error: String(err?.message || err) })
        }
      },
    }), 'dsh-toolgate: api route')
  }
}

