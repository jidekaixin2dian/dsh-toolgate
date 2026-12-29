import test from 'node:test'
import assert from 'node:assert/strict'
import { createAgentGate } from '../lib/agent-gate.js'
import { buildGroupReport, createReportBuilder, tokensOf } from '../lib/group-report.js'
import { groupOf, deriveSuggestions, normalizeDisabled, PRESETS } from '../lib/groups.js'
import { installSkills } from '../lib/skills-runtime.js'

function input(names) {
  return {
    schemas: names.map(name => ({ name, description: 'Example ' + name })),
    disabledGroups: [], disabledToolNames: [], userRules: [], catalog: [], preset: 'custom',
  }
}

test('a large group keeps the last tool and remaining savings exclude prior exact and local switches', () => {
  const names = Array.from({ length: 201 }, (_, i) => 'mcp__demo__op_' + i)
  const value = input(names)
  value.disabledToolNames = [names[0], names[199]]
  value.blocked = new Set([names[199], names[200]])
  const report = buildGroupReport(value)
  const group = report.groups[0]
  assert.equal(group.tools.at(-1).name, names[200])
  assert.equal(group.tools.at(-1).scoped, true)
  assert.equal(group.hiddenCount, 2)
  assert.equal(group.saved, tokensOf(value.schemas[0]))
  assert.equal(group.availableTokens, value.schemas.slice(1, 199).reduce((sum, schema) => sum + tokensOf(schema), 0))
  const next = buildGroupReport({ ...value, disabledGroups: ['mcp'] })
  assert.equal(next.totals.saved, report.totals.saved + group.availableTokens)
  assert.equal(next.groups[0].availableTokens, 0)
})

test('cached reports track exact switches, catalogs, scope, rules, presets and replacement registries', () => {
  const build = createReportBuilder()
  const value = input(['ego_open', 'skill', 'read'])
  const first = build(value)
  assert.equal(build(value), first)
  for (const [field, next] of [
    ['disabledToolNames', ['ego_open']], ['disabledGroups', ['skills']], ['userRules', [{ id: 'x', prefixes: ['x_'] }]],
    ['preset', 'lite'], ['blocked', new Set(['skill'])], ['schemas', [...value.schemas]], ['catalog', [{ name: 'demo' }]],
  ]) {
    const before = build(value)
    value[field] = next
    assert.notEqual(build(value).reportId, before.reportId, field)
    assert.equal(build(value), build(value))
  }
  value.catalog[0].description = 'a longer catalog text'
  const next = build(value)
  assert.equal(next.catalogTokens, Math.ceil(25 / 3.4))
  value.catalog[0].invocation = { modelInvocable: false }
  assert.equal(build(value).catalogTokens, 0)
  assert.equal(build(value).skills.count, 0)
})

test('a registry without skill never budgets a hidden or unavailable catalog', () => {
  const value = { ...input(['read']), catalog: [{ name: 'demo', description: 'sample' }] }
  const report = buildGroupReport(value)
  assert.equal(report.catalogTokens, 0)
  assert.equal(report.skills.count, 0)
  assert.equal(report.totals.full, tokensOf(value.schemas[0]))
  assert.deepEqual(report.groups.map(g => g.id), ['core'])
})

test('native groups match specific DSH names and preserve custom assignments and presets', () => {
  assert.equal(groupOf('create_goal'), 'goals')
  assert.equal(groupOf('subagent_fork'), 'agents')
  assert.equal(groupOf('web_fetch'), 'web')
  assert.equal(groupOf('cua_run_code'), 'computer')
  assert.equal(groupOf('list_agents', [{ id: 'people', exact: ['list_agents'] }]), 'people')
  assert.equal(groupOf('web_fetch', [{ id: 'web', prefixes: ['internet_'] }]), 'core')
  assert.equal(groupOf('web_unrelated'), 'core')
  for (const id of ['web', 'agents', 'goals', 'computer']) {
    assert.deepEqual(normalizeDisabled([id]), [id])
    assert.ok(!PRESETS.lite.includes(id))
  }
  assert.deepEqual(deriveSuggestions(['core_a', 'core_b', 'core_c', 'mcp_add', 'mcp_two', 'mcp_three']), [])
})

function fixture(registry = false) {
  const runtime = { applied: new Map(), errors: new Map() }
  const settings = { disabledGroups: ['ego'], disabledToolNames: [], userRules: [] }
  const samples = input(['read', 'ego_a', 'ego_b', 'ego_c']).schemas
  const tools = agent => samples.filter(tool => !agent?.denied.has(tool.name))
  const ctx = { tools: registry ? { getAll: tools } : { schemas: tools } }
  const gate = createAgentGate(ctx, settings, runtime, () => settings.disabledGroups)
  function agent(id, local = []) {
    const ag = { session: { id }, denied: new Set() }
    ag.ctx = { tools: { restrict({ deny }) {
      const invalid = deny.find(name => local.includes(name))
      if (invalid) throw new Error('tools.restrict() names unknown global tool "' + invalid + '"; known global tools: read')
      ag.denied = new Set(deny)
      return () => ag.denied.clear()
    } } }
    return ag
  }
  return { runtime, settings, gate, agent, tools, samples }
}

test('several scope-local refusals never disable restrictions in another session', () => {
  const { gate, agent, tools } = fixture()
  const a = agent('a', ['ego_a', 'ego_c']), b = agent('b')
  gate.applyToAgent(a)
  gate.applyToAgent(b)
  assert.deepEqual([...gate.reference(a).blocked], ['ego_a', 'ego_c'])
  assert.deepEqual(tools(a).map(t => t.name), ['read', 'ego_a', 'ego_c'])
  assert.deepEqual(tools(b).map(t => t.name), ['read'])
  assert.equal(gate.reference(b).blocked.size, 0)
  gate.disposeAgent(a)
  gate.applyToAgent(a)
  assert.equal(tools(a).length, 4, 'late creation timer cannot revive a disposed agent')
  assert.equal(tools(b).length, 1)
  gate.clearApplied()
  assert.equal(tools(b).length, 4)
})

test('global exact rules recognise tools loaded only in a smaller session', () => {
  const { gate, agent, samples, settings } = fixture()
  settings.disabledToolNames = ['ego_a', 'missing']
  const a = agent('a'), b = agent('b')
  gate.applyToAgent(a)
  samples.splice(1, 1, { name: 'ego_new' }, { name: 'unique' })
  gate.applyToAgent(b)
  const build = createReportBuilder()
  const current = () => build({ ...settings, ...gate.reference(), registered: gate.registeredNames(), catalog: [] })
  assert.deepEqual(current().unknownTools, ['missing'])
  gate.disposeAgent(a)
  assert.deepEqual(current().unknownTools, ['ego_a', 'missing'])
})

test('materialized copies of unchanged parameters do not rebuild the gate', () => {
  const { gate, agent, samples, tools } = fixture(true)
  const ag = agent('copy')
  Object.defineProperty(samples[0], 'parameters', { get: () => ({ properties: { demo: { type: 'string' } } }) })
  gate.applyToAgent(ag)
  const first = gate.reference(ag)
  gate.applyToAgent(ag)
  assert.equal(gate.reference(ag), first)
  assert.equal(tools(ag).length, 1)
  samples[0] = { name: 'read', description: 'Example read', parameters: { properties: { demo: { type: 'number' } } } }
  gate.applyToAgent(ag)
  assert.notEqual(gate.reference(ag), first)
})

test('modern registries reapply after late additions and do not count surviving definitions', () => {
  const { gate, agent, tools, samples, settings } = fixture(true)
  const ag = agent('modern')
  const original = ag.ctx.tools.restrict
  ag.ctx.tools.restrict = ({ deny }) => original({ deny: deny.filter(name => name !== 'ego_a') })
  gate.applyToAgent(ag)
  assert.deepEqual([...gate.reference(ag).blocked], ['ego_a'])
  samples.push({ name: 'ego_late' })
  gate.applyToAgent(ag)
  assert.deepEqual(tools(ag).map(t => t.name), ['read', 'ego_a'])
  settings.disabledGroups = []
  gate.applyToAgent(ag)
  assert.equal(tools(ag).length, 5)
  assert.deepEqual([...gate.reference(ag).blocked], ['ego_a'], 'restoring a group retains observed scope limitations')
})

test('missing restrict service cannot inflate savings when dispatch is the only fallback', () => {
  const { gate, agent, runtime } = fixture()
  const ag = agent('missing')
  ag.ctx = {}
  gate.applyToAgent(ag)
  assert.ok(runtime.errors.has('missing'))
  const report = buildGroupReport({ ...input([]), ...gate.reference(ag), disabledGroups: ['ego'] })
  assert.equal(report.totals.saved, 0)
  assert.equal(report.scoped, 3)
})

test('a Skill list uses catalog summaries without loading each document', async () => {
  let reads = 0, snapshots = 0
  const skills = Array.from({ length: 500 }, (_, i) => ({ name: 's-' + i, provider: 'demo', source: 'runtime' }))
  const ctx = {
    on() {}, effect() {}, skills: {
      registerProvider: factory => factory({ invalidate() {} }),
      async snapshot() { snapshots++; return { skills, complete: true } },
      async get() { reads++; throw Error('list must not read a Skill body') },
    },
  }
  const api = installSkills(ctx, { skillRules: [], disabledSkills: [] }, {}, () => {})
  assert.equal((await api.list()).skills.filter(row => row.toggleable).length, 500)
  assert.equal(snapshots, 1)
  assert.equal(reads, 0)
})

test('a Web preset applies persisted rules only to the winning local file and releases its registration', async () => {
  const key = {}, agent = { session: { id: 'web' }, ctx: {} }
  const original = { name: 'dual', provider: 'filesystem', source: 'user-dsh', path: 'home/dual/SKILL.md', description: 'fixture' }
  const id = JSON.stringify([original.name, original.provider, original.path, original.source])
  const settings = { skillRules: [{ name: 'dual', key: JSON.stringify([id, null]), identity: id, cwd: null }], disabledSkills: [] }
  let winner = original, mounted
  const events = {}
  agent.ctx.skills = { registerProvider(create) { mounted = create({}); return () => { mounted = undefined } } }
  const ctx = {
    agents: { list: () => [agent] }, on(name, fn) { events[name] = fn }, effect() {},
    skills: {
      registerProvider(factory) { factory({ invalidate() {} }) },
      async get() { return undefined },
      async snapshot({ scope }) {
        assert.equal(scope, key, 'a provider must consult its parent, never its own scope')
        return { skills: [winner], complete: true }
      },
    },
  }
  installSkills(ctx, settings, {}, () => {}, { scopeParentOf: target => target === agent ? key : undefined, scopeOf: () => agent })
  const active = await mounted.list({ scope: agent })
  assert.equal(active.candidates[0].invocation.modelInvocable, false)
  assert.equal(mounted.get(active.candidates[0]).invocation.userInvocable, false)
  assert.deepEqual(await mounted.list({ scope: agent, host: 'remote' }), [])
  assert.deepEqual(await mounted.list({ scope: key }), [])
  winner = { ...original, source: 'project-dsh', path: 'project/dual/SKILL.md' }
  assert.deepEqual((await mounted.list({ scope: agent })).candidates, [])
  events['agent/disposed']({ agent })
  assert.equal(mounted, undefined)
})

test('a failed asynchronous Skill toggle cannot roll back another successful toggle', async () => {
  const defs = ['first', 'second'].map(name => ({ name, source: 'runtime', provider: 'demo' }))
  const settings = { skillRules: [], disabledSkills: [] }
  const entered = Promise.withResolvers(), release = Promise.withResolvers()
  let disk, provider
  const ctx = { on() {}, effect() {}, skills: {
    registerProvider(factory) { provider = factory({ invalidate() {} }) },
    async snapshot() { return { skills: defs, complete: true } },
    async get(name) {
      if (name === 'first') { entered.resolve(); await release.promise }
      return defs.find(item => item.name === name)
    },
  } }
  const api = installSkills(ctx, settings, {}, () => {
    if (settings.skillRules.some(r => r.name === 'first')) throw new Error('write failed')
    disk = settings.skillRules.map(r => r.name)
  })
  const first = api.toggle({ ...defs[0], enabled: false })
  await entered.promise
  const second = api.toggle({ ...defs[1], enabled: false })
  await new Promise(resolve => setImmediate(resolve))
  release.resolve()
  await assert.rejects(first, /write failed/)
  await second
  assert.deepEqual(disk, ['second'])
  assert.deepEqual(settings.skillRules.map(r => r.name), disk)
  assert.deepEqual(provider.list().map(r => r.name), disk)
})
