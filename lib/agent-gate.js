import { isDeepStrictEqual } from 'node:util'
import { groupFor, isDisabled, isProtectedTool, normalizeRules, shouldApplyGate } from './groups.js'
import { serviceOn } from './host-paths.js'

export function sessionIdOf(agent) {
  return String(agent?.session?.id || agent?.sessionId || agent?.id || 'anonymous')
}

// Older registries reject a whole restriction if one name is local. Only skip
// names from this particular deny list and this particular agent.
function restrict(service, names, blocked) {
  let pending = names
  while (pending.length) {
    try { return service.restrict({ deny: pending }) }
    catch (error) {
      const match = /unknown (?:global|inherited) tools? ([^;]+)/.exec(error?.message)
      if (!match) throw error
      const refused = new Set([...match[1].matchAll(/"([^"]+)"/g)].map(m => m[1]))
      const rest = pending.filter(name => !refused.has(name))
      if (rest.length === pending.length) throw error
      for (const name of pending) if (refused.has(name)) blocked.add(name)
      pending = rest
    }
  }
}

export function createAgentGate(ctx, settings, runtime, effectiveDisabled) {
  const registry = typeof ctx.tools.getAll === 'function' && typeof ctx.tools.schemas !== 'function'
  const disposed = new WeakSet()
  let references = new WeakMap(), observedLocal = new WeakMap(), referenceAgent, root, knownNames
  let cachedRules, rules, cachedToolNames, exactTools

  function hidden(name, disabledGroups) {
    if (isProtectedTool(name)) return false
    if (cachedToolNames !== settings.disabledToolNames) {
      cachedToolNames = settings.disabledToolNames
      exactTools = new Set(cachedToolNames)
    }
    if (exactTools.has(name)) return true
    if (!disabledGroups.length) return false
    if (cachedRules !== settings.userRules) {
      cachedRules = settings.userRules
      rules = normalizeRules(cachedRules)
    }
    return isDisabled(groupFor(name, rules), disabledGroups)
  }

  function visibleSchemas(agent) {
    if (!registry) return ctx.tools.schemas(agent)
    return ctx.tools.getAll(agent).map(({ name, description, parameters, deferLoading }) => ({
      name, description, parameters, ...(deferLoading === true ? { deferLoading } : {}),
    }))
  }
  function agentVisible(agent) {
    try {
      const visible = visibleSchemas(agent)
      if (Array.isArray(visible)) return visible
    } catch { /* the agent may not have a tool scope yet */ }
    try { return visibleSchemas() } catch { return [] }
  }

  function reference(agent) {
    if (agent) return references.get(agent) ?? { schemas: agentVisible(agent) }
    return references.get(referenceAgent) ?? (root ??= { schemas: agentVisible() })
  }

  // Only needed for exact global rules. Keep the budget estimate tied to a
  // single session, but recognise loaded tools from every active session.
  function registeredNames() {
    if (!settings.disabledToolNames.length) return
    if (knownNames) return knownNames
    knownNames = new Set()
    for (const ag of serviceOn(ctx, 'agents')?.list?.() ?? runtime.applied.keys()) {
      for (const { name } of references.get(ag)?.schemas ?? []) knownNames.add(name)
    }
    return knownNames
  }

  function release(ag) {
    const previous = runtime.applied.get(ag)
    if (!previous) return
    runtime.applied.delete(ag)
    runtime.applying = true
    try { previous.dispose() } catch { /* already gone */ }
    finally { runtime.applying = false }
  }

  function applyToAgent(input) {
    const ag = input?.agent ?? input
    if (runtime.disposed || !ag?.ctx || disposed.has(ag)) return
    const sid = sessionIdOf(ag)
    const disabled = effectiveDisabled(ag)
    const existing = references.get(ag)
    const active = shouldApplyGate(disabled, settings.disabledToolNames)
    // Legacy schemas() deep-clones every definition. Its change event
    // invalidates the snapshot. Modern roots can gain bindings during a step.
    if (existing?.disabled === disabled && existing.live) {
      if (!registry && existing.live.length) return
      if (registry) {
        const current = ctx.tools.getAll(ag)
        if (current.length === existing.live.length && current.every((tool, index) => {
          const old = existing.live[index]
          // Some execution-host registries materialize fresh schema objects
          // on every getAll(). Equal content must not tear down a live gate.
          return old.name === tool.name && old.description === tool.description &&
            !!old.deferLoading === !!tool.deferLoading &&
            (old.parameters === tool.parameters || isDeepStrictEqual(old.parameters, tool.parameters))
        })) return
      }
    }
    release(ag)
    runtime.errors.delete(sid)
    const schemas = agentVisible(ag)
    const blocked = new Set(observedLocal.get(ag))
    // DSH's standalone computer-use registry is mounted directly in the
    // agent scope. Do not recommend it as savings before seeing it disappear.
    if (registry && schemas.some(tool => tool.name === 'cua_run_code')) blocked.add('cua_run_code')
    const snapshot = { schemas, disabled, live: schemas, blocked }
    references.set(ag, snapshot)
    knownNames = undefined
    if (schemas.length && schemas.length >= (references.get(referenceAgent)?.schemas.length || 0)) referenceAgent = ag
    if (!active) return
    const deny = new Set()
    for (const { name } of schemas) if (hidden(name, disabled)) deny.add(name)
    // PTC may expose only run_code, but the registry can restrict its bindings.
    if (registry) for (const name of settings.disabledToolNames) if (!isProtectedTool(name)) deny.add(name)
    if (!deny.size) return
    const service = serviceOn(ag.ctx, 'tools')
    runtime.applying = true
    try {
      if (!service?.restrict) throw new Error('当前会话不支持移除工具定义')
      const dispose = restrict(service, [...deny], blocked)
      if (typeof dispose === 'function') {
        runtime.applied.set(ag, { disabled, dispose })
        // Some hosts accept a restriction but keep local registrations visible.
        const visible = agentVisible(ag)
        if (registry) snapshot.live = visible
        for (const name of deny) blocked.delete(name)
        for (const { name } of visible) if (deny.has(name)) blocked.add(name)
        observedLocal.set(ag, blocked)
      } else {
        for (const name of deny) blocked.add(name)
        runtime.errors.set(sid, '宿主保留了工具定义，无法计入节省量。')
      }
    } catch (error) {
      snapshot.live = null
      for (const name of deny) blocked.add(name)
      runtime.errors.set(sid, String(error?.message || error))
    } finally {
      runtime.applying = false
    }
  }

  function clearApplied() {
    for (const agent of runtime.applied.keys()) release(agent)
    runtime.errors.clear()
    references = new WeakMap()
    referenceAgent = root = knownNames = undefined
  }
  function refreshRestrictions(registryChanged = false) {
    if (registryChanged) observedLocal = new WeakMap()
    const agents = [...(serviceOn(ctx, 'agents')?.list?.() ?? runtime.applied.keys())]
    clearApplied()
    for (const agent of agents) {
      try { applyToAgent(agent) } catch { /* host is rebuilding this scope */ }
    }
  }
  function disposeAgent(agent) {
    if (!agent) return
    disposed.add(agent)
    release(agent)
    references.delete(agent)
    knownNames = undefined
    observedLocal.delete(agent)
    if (referenceAgent === agent) {
      referenceAgent = undefined
      for (const other of serviceOn(ctx, 'agents')?.list?.() ?? runtime.applied.keys()) {
        if ((references.get(other)?.schemas.length || 0) > (references.get(referenceAgent)?.schemas.length || 0)) referenceAgent = other
      }
    }
    runtime.errors.delete(sessionIdOf(agent))
  }

  return { registry, hidden, reference, registeredNames, visibleSchemas, applyToAgent, clearApplied, refreshRestrictions, disposeAgent }
}
