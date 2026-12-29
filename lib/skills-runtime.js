import { canDeleteSkill, createSkill, deleteSkill } from './skills-config.js'
import { liveSessionRows, projectRoot, serviceOn, skillView } from './host-paths.js'

const OVERRIDE = 'dsh-toolgate-override'
const PRESET_OVERRIDE = 'dsh-toolgate-preset-override'
const identity = skill => JSON.stringify([skill.name, skill.provider, skill.path || '', skill.source])
const overrideKey = skill => JSON.stringify([skill.name, skill.source, skill.path || ''])
// Place an override immediately before its own source. A disabled home Skill
// must not outrank a project Skill with the same name in a different workspace.
const sourceRanks = new Map([
  ['project-dsh', 100], ['project-agents', 200], ['runtime', 250], ['custom', 300],
  ['user-dsh', 400], ['user-agents', 500], ['bundled', 600],
])

// Web mounts its filesystem in the preset, above the Agent and below global
// providers. Match the winner from the parent only. Reading the agent itself
// here would recurse. Never mask an unrelated provider or a remote file.
function presetSkills(ctx, settings, scopes) {
  const mounted = new Map()
  const local = row => row.provider === 'filesystem' && row.path && /^(project|user)-(dsh|agents)$/.test(row.source)
  const parentOf = agent => agent && scopes?.scopeParentOf?.(agent)
  const supported = agent => !!agent?.ctx && !!parentOf(agent) && scopes.scopeOf?.(agent.ctx) === agent
  const mount = agent => {
    if (mounted.has(agent)) return true
    if (!supported(agent)) return false
    const service = serviceOn(agent.ctx, 'skills')
    if (!service?.registerProvider) return false
    try {
      const dispose = service.registerProvider(() => ({
        name: PRESET_OVERRIDE,
        async list(options) {
          if (options.scope !== agent || options.host !== undefined || !settings.skillRules.length) return []
          const parent = parentOf(agent)
          if (!parent) return []
          const root = projectRoot(options.cwd)
          const off = new Set(settings.skillRules.filter(r => !r.cwd || r.cwd === root).map(r => r.identity))
          if (!off.size) return []
          const source = await ctx.skills.snapshot({ ...options, scope: parent })
          const candidates = source.skills.filter(row => local(row) && off.has(identity(row))).map(row => ({
            ...row, rank: sourceRanks.get(row.source) - 1, provider: PRESET_OVERRIDE,
            invocation: { modelInvocable: false, userInvocable: false },
          }))
          return { candidates, complete: source.complete }
        },
        get: candidate => ({ ...candidate, content: '' }),
      }))
      mounted.set(agent, dispose)
      return true
    } catch { return false }
  }
  const release = agent => {
    const dispose = mounted.get(agent)
    mounted.delete(agent)
    try { dispose?.() } catch { /* host already removed this layer */ }
  }
  const sync = () => {
    if (!settings.skillRules.length) {
      for (const agent of mounted.keys()) release(agent)
    } else for (const { agent } of liveSessionRows(ctx)) mount(agent)
  }
  if (scopes?.scopeParentOf) {
    const attach = value => { if (settings.skillRules.length) mount(value?.agent ?? value) }
    ctx.on('agent/created', attach)
    ctx.on('agent/pre-step', (value, next) => { attach(value); return typeof next === 'function' ? next() : undefined })
    ctx.on('agent/disposed', ({ agent }) => release(agent))
    ctx.effect(() => () => { for (const agent of mounted.keys()) release(agent) })
    sync()
  }
  return { sync, mount, handles: (view, row) => !!local(row) && supported(view.scope) }
}

export function installSkills(ctx, settings, locations, save, scopes) {
  let control, disposed = false
  const definitions = new Map()
  // A separate registry view cannot hit the normal catalog cache. Only this
  // view skips our provider, so the original skill remains off for real users
  // while we verify which provider now owns it.
  const sourceScope = {}
  const optionsFor = view => ({ ...(view.cwd ? { cwd: view.cwd } : {}), ...(view.scope ? { scope: view.scope } : {}) })
  const snapshot = async view => {
    const options = optionsFor(view)
    if (typeof ctx.skills.snapshot === 'function') return ctx.skills.snapshot(options)
    return { skills: await ctx.skills.list(options), complete: true }
  }
  const applies = (rule, view) => !rule.cwd || rule.cwd === view.projectRoot
  const provider = {
    name: OVERRIDE,
    list(options) {
      if (options?.scope === sourceScope) return []
      if (!definitions.size) return []
      const view = { projectRoot: projectRoot(options?.cwd) }
      return [...definitions.values()].filter(({ rule }) => applies(rule, view)).map(({ def, rule }) => ({
        ...def, locator: rule.key,
      }))
    },
    get(candidate) { return definitions.get(candidate.locator)?.def },
  }
  ctx.skills.registerProvider(value => { control = value; return provider })
  const presets = presetSkills(ctx, settings, scopes)
  const resolve = async (rule, view) => {
    const def = await ctx.skills.get(rule.name, optionsFor(view))
    if (disposed || !def || identity(def) !== rule.identity) return false
    const rank = (sourceRanks.get(def.source) ?? 250) - 1
    definitions.set(rule.key, { rule, def: { ...def, provider: OVERRIDE, rank, invocation: { modelInvocable: false, userInvocable: false } } })
    return true
  }
  const ready = (async () => {
    for (const rule of settings.skillRules) {
      try { await resolve(rule, { cwd: rule.cwd, scope: sourceScope }) } catch { /* unavailable provider stays unresolved */ }
    }
    // Resolve legacy global names once; persist concrete identities instead of
    // accidentally suppressing a different same-name project skill forever.
    const migrated = settings.disabledSkills.length > 0
    for (const name of settings.disabledSkills) {
      const def = await ctx.skills.get(name, { cwd: locations.workspace || undefined })
      if (!def || disposed) continue
      const rule = { name, identity: identity(def), cwd: def.source.startsWith('project') ? projectRoot(locations.workspace) : null }
      rule.key = JSON.stringify([rule.identity, rule.cwd])
      if (!settings.skillRules.some(existing => existing.key === rule.key)) settings.skillRules.push(rule)
      await resolve(rule, { cwd: rule.cwd, scope: sourceScope })
    }
    if (!disposed) { control.invalidate(); settings.disabledSkills = []; if (migrated) save() }
  })()
  // Keep initialization failures observable through list/write requests while
  // preventing a provider failure from becoming an unhandled rejection.
  void ready.catch(error => ctx.logger?.warn?.('Toolgate skill initialization failed: %s', error.message))
  // Read, resolve, commit and rollback are a single writer operation. A failed
  // save cannot revert a second window's settings or a concurrent refresh.
  let pending = Promise.resolve()
  const serialize = action => {
    const result = pending.then(async () => {
      await ready
      if (disposed) throw new Error('Skill 管理已关闭')
      return action()
    })
    pending = result.catch(() => {})
    return result
  }
  let refreshing = false
  ctx.on('skills/change', () => {
    if (disposed || refreshing) return
    refreshing = true
    void serialize(async () => {
      let changed = false
      for (const rule of settings.skillRules) {
        if (disposed) break
        const view = { cwd: rule.cwd, scope: sourceScope }
        const current = await snapshot(view)
        const original = current.skills.find(skill => identity(skill) === rule.identity)
        if (original) {
          changed = await resolve(rule, view) || changed
        } else if (current.complete !== false) {
          changed = definitions.delete(rule.key) || changed
        }
      }
      if (changed && !disposed) control.invalidate()
    }).catch(error => ctx.logger?.warn?.('Toolgate skill refresh failed: %s', error.message)).finally(() => { refreshing = false })
  })
  const rowsFor = async view => {
    const snap = await snapshot(view)
    // Summaries already contain the source identity. Loading every Skill body
    // here used to open N files and could fail the whole page on one bad body.
    const globalSnap = view.scope ? await snapshot({ cwd: view.cwd }) : snap
    const globalSkills = new Map(globalSnap.skills.map(skill => [skill.name, skill]))
    const overrides = new Map()
    for (const cached of definitions.values()) {
      if (applies(cached.rule, view)) overrides.set(overrideKey(cached.def), cached)
    }
    const rules = new Set(settings.skillRules.filter(rule => applies(rule, view)).map(rule => rule.identity))
    const rows = []
    for (const summary of snap.skills) {
      const cached = summary.provider === OVERRIDE ? overrides.get(overrideKey(summary)) : undefined
      const source = cached ? JSON.parse(cached.rule.identity) : null
      const row = source ? { ...summary, provider: source[1], path: source[2], source: source[3] } :
        summary.provider === PRESET_OVERRIDE ? { ...summary, provider: 'filesystem' } : summary
      const global = globalSkills.get(row.name)
      const rootMatches = global?.provider === OVERRIDE ? !!cached && overrideKey(global) === overrideKey(summary) : !!global && identity(global) === identity(row)
      const disabled = (!!cached || summary.provider === PRESET_OVERRIDE) && rules.has(identity(row))
      rows.push({ name: row.name, description: row.description || '', provider: row.provider, path: row.path || null, source: row.source,
        scope: row.source.startsWith('project') ? 'project' : 'user', disabled,
        toggleable: rootMatches || presets.handles(view, row), deletable: canDeleteSkill(row, { home: locations.home, cwd: view.projectRoot }),
      })
    }
    return { skills: rows.sort((a, b) => a.name.localeCompare(b.name)), complete: snap.complete !== false && globalSnap.complete !== false,
      workspace: view.projectRoot || null, cwd: view.cwd || null, sessionId: view.sessionId, sessions: view.sessions, userRoot: locations.home }
  }
  const selected = async args => {
    const view = skillView(ctx, args), listing = await rowsFor(view)
    const row = listing.skills.find(row => row.name === args.name)
    if (!row || row.provider !== args.provider || row.path !== (args.path || null) || row.source !== args.source) throw new Error('Skill 来源已变化，请刷新后重试')
    return { view, row }
  }
  ctx.effect(() => async () => { disposed = true; await pending; definitions.clear() })
  const writes = {
    async toggle(args) {
      const { view, row } = await selected(args)
      if (!row.toggleable) throw new Error('该 Skill 属于独立作用域，无法用全局 provider 覆盖')
      const cwd = row.source.startsWith('project') ? view.projectRoot : null
      const rule = { name: row.name, identity: identity(row), cwd }
      rule.key = JSON.stringify([rule.identity, cwd])
      const previousRules = [...settings.skillRules]
      const previousDefinition = definitions.get(rule.key)
      if (args.enabled !== false) {
        settings.skillRules = settings.skillRules.filter(existing => existing.key !== rule.key)
        definitions.delete(rule.key)
      } else if (!settings.skillRules.some(existing => existing.key === rule.key)) {
        if (presets.handles(view, row)) {
          if (!presets.mount(view.scope)) throw new Error('当前会话无法管理预设中的 Skill')
        } else if (!await resolve(rule, view)) throw new Error('Skill 来源已变化，请刷新后重试')
        settings.skillRules.push(rule)
      }
      try { save() } catch (error) {
        settings.skillRules = previousRules
        if (previousDefinition) definitions.set(rule.key, previousDefinition)
        else definitions.delete(rule.key)
        presets.sync()
        control.invalidate()
        throw error
      }
      presets.sync()
      control.invalidate()
      return rowsFor(view)
    },
    async create(args) {
      const view = skillView(ctx, args)
      const created = createSkill(args, { home: locations.home, cwd: view.projectRoot })
      control.invalidate()
      return { created, ...await rowsFor(view) }
    },
    async delete(args) {
      const { view, row } = await selected(args)
      if (!row.deletable) throw new Error('仅可回收所选工作区或 DSH_HOME 下真实的 .dsh/skills 目录')
      const id = identity(row)
      const skillRules = settings.skillRules.filter(rule => rule.identity !== id)
      const removed = deleteSkill(row, { home: locations.home, cwd: view.projectRoot }, () => {
        if (skillRules.length !== settings.skillRules.length) save({ ...settings, skillRules })
      })
      settings.skillRules = skillRules
      for (const [key, cached] of definitions) if (cached.rule.identity === id) definitions.delete(key)
      presets.sync()
      control.invalidate()
      return { removed, ...await rowsFor(view) }
    },
  }
  return {
    async list(args = {}) { await ready; return rowsFor(skillView(ctx, args)) },
    toggle: args => serialize(() => writes.toggle(args)),
    create: args => serialize(() => writes.create(args)),
    delete: args => serialize(() => writes.delete(args)),
  }
}
