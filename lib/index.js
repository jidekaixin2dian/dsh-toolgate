import { randomUUID } from 'node:crypto'
import z from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'dsh-toolgate'
export const inject = ['tools', 'skills', 'webServer']
export const Config = z.object({ allowSessionOverride: z.boolean().default(true) })

import {
  isDisabled, normalizeDisabled, normalizeRule,
  PRESET_IDS,
} from './groups.js'
import { requestArgs } from './api-payload.js'
import { appendAudit } from './audit.js'
import { createMcpConfig, publicServers } from './mcp-config.js'
import { hostPaths, liveSessionRows, serviceOn } from './host-paths.js'
import { routeAuthentication } from './route-auth.js'
import { createSettingsStore } from './settings-store.js'
import { createGateCommands } from './gate-commands.js'
import { createAgentGate, sessionIdOf } from './agent-gate.js'
import { createReportBuilder, tokensOf } from './group-report.js'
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
    guardActive: false,
  }
  const rootCtx = ctx
  const { registry: rootRegistry, hidden, reference, registeredNames, visibleSchemas, applyToAgent, clearApplied, refreshRestrictions, disposeAgent }
    = createAgentGate(ctx, settings, runtime, effectiveDisabled)
  const globalReport = createReportBuilder()
  const sessionReport = createReportBuilder()
  let revision = randomUUID()
  const sessionRevisions = new WeakMap()
  function revisionOf(agent) {
    if (!agent) return revision
    if (!sessionRevisions.has(agent)) sessionRevisions.set(agent, randomUUID())
    return revision + '.' + sessionRevisions.get(agent)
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

  function groupReport(agent, catalog) {
    const { schemas, blocked } = reference(agent)
    return (agent ? sessionReport : globalReport)({
      schemas, blocked, catalog, registered: agent ? undefined : registeredNames(),
      disabledGroups: agent ? effectiveDisabled(agent) : settings.disabledGroups,
      disabledToolNames: settings.disabledToolNames,
      userRules: settings.userRules,
      preset: agent && runtime.overrides.has(sessionIdOf(agent)) ? 'custom' : settings.preset,
      directOnly: rootRegistry && schemas.length === 1 && schemas[0].name === 'run_code',
    })
  }

  function effectiveDisabled(agent) {
    const sid = sessionIdOf(agent)
    return runtime.overrides.has(sid) ? runtime.overrides.get(sid) : settings.disabledGroups
  }

  function setSessionGroups(agent, groups) {
    const sid = sessionIdOf(agent)
    if (groups === null) runtime.overrides.delete(sid)
    else runtime.overrides.set(sid, normalizeDisabled(groups, settings.userRules))
    sessionRevisions.set(agent, randomUUID())
    applyToAgent(agent)
    return effectiveDisabled(agent)
  }

  async function budgetStatus(agent, knownReport) {
    const sessionId = agent ? sessionIdOf(agent) : ''
    const report = groupReport(agent, await skillCatalog(rootCtx, agent))
    return {
      ok: true, sessionId, revision: revisionOf(agent), guardActive: runtime.guardActive,
      ...(knownReport === report.reportId ? { unchanged: true, reportId: report.reportId } : report),
      overridden: sessionId !== '' && runtime.overrides.has(sessionId),
      sessions: allowSessionOverride ? liveSessionRows(rootCtx).map(({ id, label, cwd }) => ({ id, label, cwd })) : [],
      allowSessionOverride,
      applied: [...runtime.applied.keys()].map(sessionIdOf),
      errors: Object.fromEntries(runtime.errors),
    }
  }

  async function reportFor(agent) {
    const full = groupReport(agent, await skillCatalog(rootCtx, agent))
    let current = full.totals.full
    let currentCount = fullCount(full)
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
  })
  // Web presets mount their filesystem provider in a parent scope. Legacy
  // hosts have a global filesystem and require no additional registration.
  const scopes = rootRegistry ? await import('@deepseek-ai/dsh-scope').catch(() => undefined) : undefined
  const skillManager = installSkills(ctx, settings, locations, store.save, scopes)
  const audit = entry => {
    if (!appendAudit(locations.home, entry)) ctx.logger?.warn?.('Toolgate audit log write failed for %s', entry.op)
  }
  function invalidate(registryChanged = false) {
    revision = randomUUID()
    refreshRestrictions(registryChanged)
  }

  const commands = createGateCommands(store, { audit, invalidate })
  const auditTarget = (op, args) => op === 'mcp-add' || op === 'mcp-edit'
    ? String(args.row?.id || args.row?.serverName || '')
    : String(args.id || args.name || '')

  const tool = defineTool({
    name: 'toolgate',
    description: [
      'Inspect or shrink this session context by hiding tool groups or single tools.',
      'Groups are discovered from the tools that actually registered (ego, remote, watch, team, schedule, memory, skills, mcp:<server>, …),',
      'plus custom rules. Core tools cannot be hidden as a group. Protected tools always stay visible.',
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
        description: 'Group ids from status, e.g. agents, goals, web, computer, ego, memory, remote, watch, schedule, team, skills, mcp:<server>, mcp (all MCP). Empty clears group restrictions only.',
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
        if (!Array.isArray(args.disabled)) return '请明确提供 disabled 分组列表，传 [] 可清除本会话分组限制。'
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
        if (!Array.isArray(args.tools)) return '请明确提供 tools 工具列表，传 [] 可清除逐工具限制。'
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
      runtime.guardActive = true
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
    invalidate(true)
  })

  ctx.on('agent/disposed', ({ agent }) => {
    disposeAgent(agent)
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
          const stale = agent => args.expectedRevision !== undefined && args.expectedRevision !== revisionOf(agent)
          const conflict = async agent => send(409, { ...await budgetStatus(agent), ok: false, conflict: true,
            error: '预算已在别处更新。已加载最新设置，请核对后重试。' })
          // The Skill catalog is asynchronous. Never hand an undo button the
          // revision of a different write that completed during that await.
          const committed = async agent => {
            const written = revisionOf(agent)
            const result = await budgetStatus(agent)
            if (result.revision !== written) return send(409, { ...result, ok: false, conflict: true,
              error: '保存后预算又有更新。已加载最新设置，本次无法撤销。' })
            return send(200, result)
          }
          if (op === 'status' && !args.sessionId) return send(200, await budgetStatus(undefined, args.knownReport))
          if (['status', 'session-set', 'session-reset'].includes(op)) {
            if (!allowSessionOverride) return send(403, { ok: false, error: '当前 profile 已关闭会话预算设置' })
            const row = liveSessionRows(ctx).find(row => row.id === args.sessionId)
            if (!row) return send(404, { ok: false, error: '该会话已关闭，请重新选择' })
            if (op !== 'status' && stale(row.agent)) return conflict(row.agent)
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
            if (op === 'status') {
              applyToAgent(row.agent)
              return send(200, await budgetStatus(row.agent, args.knownReport))
            }
            const disabled = setSessionGroups(row.agent, op === 'session-reset' ? null : args.disabled)
            audit({ op, sessionId: row.id, ...(op === 'session-set' ? { disabled } : {}) })
            return committed(row.agent)
          }
          if (['set', 'preset', 'tools-set', 'rules-set'].includes(op)) {
            if (args.sessionId) return send(400, { ok: false, error: '全局操作不能指定会话' })
            if (stale()) return conflict()
            const key = { set: 'disabled', 'tools-set': 'tools', 'rules-set': 'rules' }[op]
            if (key && !Array.isArray(args[key])) return send(400, { ok: false, error: 'expected ' + key + ' array' })
          }
          if (op === 'set') commands.setHiddenGroups(args.disabled)
          else if (op === 'preset') {
            const preset = String(args.preset || '').trim().toLowerCase()
            if (!PRESET_IDS.includes(preset)) return send(400, { ok: false, error: 'unknown preset: ' + preset })
            commands.selectPreset(preset)
          } else if (op === 'tools-set') commands.setHiddenTools(args.tools, args.restorePreset)
          else if (op === 'rules-set') {
            const normalized = args.rules.map(normalizeRule)
            if (normalized.some(rule => !rule)) return send(400, { ok: false, error: '包含无效的分组规则，请核对后重试' })
            const removed = settings.userRules.filter(rule => !normalized.some(next => next.id === rule.id))
            if (removed.some(rule => [...runtime.overrides.values()].some(groups => isDisabled(rule.id, groups)))) {
              return send(409, { ok: false, error: '有会话仍在隐藏此分组。请先在该会话中恢复，再移除规则。' })
            }
            commands.replaceGroupingRules(normalized)
          }
          if (['set', 'preset', 'tools-set', 'rules-set'].includes(op)) {
            return committed()
          }
          if (op.startsWith('mcp-')) {
            if (!mcp) return send(503, { ok: false, error: mcpError || 'current profile unavailable' })
            const operations = {
              'mcp-list': () => mcp.listServers(),
              'mcp-add': () => mcp.addServer(args.row, args.version),
              'mcp-edit': () => mcp.editServer(args.row, args.version),
              'mcp-remove': () => mcp.removeServer(args.id, args.version),
              'mcp-enabled': () => mcp.setServerEnabled(args.id, args.enabled !== false, args.version),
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

