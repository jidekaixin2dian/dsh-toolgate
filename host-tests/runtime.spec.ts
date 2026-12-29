import fs from 'node:fs'
import { join } from 'node:path'
import { request } from 'node:http'
import { expect, it, onTestFinished } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { SessionId } from '@deepseek-ai/dsh-session'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import { defineTool } from '@deepseek-ai/dsh-tools'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import * as SkillFilesystem from '@deepseek-ai/dsh-skill-filesystem'
import WebServer from '@deepseek-ai/dsh-host-webserver'
import * as Connection from '@deepseek-ai/dsh-client-connection'
import { applyEntryPatches } from '@deepseek-ai/cordis-plugin-include'
import { RecordCredentials } from 'host-source/packages/client/connection/tests/browser-credentials.ts'
import { MockAdapter, textResponse } from 'host-source/packages/core/agent-loop/tests/mock-adapter.ts'
import * as plugin from '../lib/index.js'
import { composePatches } from '../lib/mcp-config.js'
import { buildSync } from 'esbuild'
import { chromium } from '@playwright/test'
import { parse } from 'yaml'

let sequence = 0
function skill(root: string, name: string, body = 'synthetic') {
  const dir = join(root, name)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: synthetic test skill\n---\n${body}\n`)
  return join(dir, 'SKILL.md')
}

type HarnessOptions = { connection?: boolean; pluginConfig?: Record<string, unknown>; prepare?: (home: string, a: string, b: string) => void }

async function harness(options: HarnessOptions = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await startHarness(options)
    if (result) return result
  }
  throw new Error('Could not obtain a loopback port accepted by Fetch')
}

async function startHarness(options: HarnessOptions) {
  if (!process.env.DSH_HOME?.includes('test-home-')) throw new Error('isolated home required')
  const home = fs.mkdtempSync(join(process.env.DSH_HOME, 'case-'))
  const a = join(home, 'workspace-a'), b = join(home, 'workspace-b'), profile = join(home, 'profiles', 'selected')
  for (const dir of [a, b, profile]) fs.mkdirSync(dir, { recursive: true })
  fs.mkdirSync(join(a, '.git')); fs.mkdirSync(join(b, '.git'))
  fs.writeFileSync(join(profile, 'package.json'), JSON.stringify({ private: true, dsh: { profile: { bundles: [] } } }))
  fs.writeFileSync(join(profile, 'cordis.patch.yml'), '[]\n')
  fs.writeFileSync(join(home, 'cordis.patch.yml'), '[]\n')
  options.prepare?.(home, a, b)
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  await mountAgentLoopTestDependencies(ctx, { workingDirectory: true, tools: { mode: 'native' } })
  await ctx.plugin(AgentLoop, { agents: [] })
  ctx.llm.registerAdapter(['mock'], new MockAdapter(Array.from({ length: 8 }, () => textResponse('synthetic'))))
  await ctx.plugin(SkillRegistry)
  await ctx.plugin(SkillFilesystem, { dshHome: home, agentsHome: join(home, 'shared-agents'), watch: false })
  await ctx.plugin(WebServer, { host: '127.0.0.1', port: 0 })
  let loginUrl = (origin: string) => ctx.connection.authenticatedUrl(origin)
  const modern = (process.env.TOOLGATE_HOST_VERSION ?? '').startsWith('0.2.3-alpha.')
  if (options.connection !== false) {
    ctx.provide('credentials', new RecordCredentials())
    await ctx.plugin(Connection)
    if (modern) {
      const [Token, { BrowserAuth }] = await Promise.all([
        import('@deepseek-ai/dsh-host-authentication-token'),
        import('host-source/packages/host/authentication-token/src/browser-auth.ts'),
      ])
      await ctx.plugin(Token, { cookieMaxAgeDays: 30 })
      const auth = await BrowserAuth.create(ctx, ctx.credentials, 30)
      loginUrl = origin => auth.authenticatedUrl(origin)
    }
  }
  ctx.provide('profileContext', { name: 'selected', dir: profile, patchPath: join(profile, 'cordis.patch.yml'), home, cwd: a,
    installAnchor: join(profile, 'package.json'), overlays: [], ...(modern ? { overlayPaths: [] } : {}), startedBundles: [] })
  ctx.provide('dshHomePath', (...parts: string[]) => join(home, ...parts))
  ctx.tools.register(defineTool({ name: 'mcp__test__ping', description: 'synthetic MCP', parameters: {},
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] }, execute: () => 'pong' }))
  let fiber = await ctx.plugin(plugin, options.pluginConfig)
  const origin = ctx.webServer.getOrigin()
  let cookie = ''
  if (options.connection !== false) {
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: '/', ...(modern ? { auth: 'anonymous' as const } : {}), handler(req, res) {
      if (modern || ctx.connection.authorizeIndex(req, res)) { res.writeHead(200); res.end('synthetic') }
    } }))
    // An OS-assigned port can be on Fetch's restricted port list. Give up
    // that listener and let the OS select another port before testing auth.
    let login: Response
    try {
      login = await fetch(loginUrl(origin), { redirect: 'manual' })
    } catch (error) {
      if (!(error instanceof Error) || !(error.cause instanceof Error) || error.cause.message !== 'bad port') throw error
      await ctx.fiber.dispose()
      return
    }
    expect(login.status).toBe(303)
    cookie = login.headers.get('set-cookie')!.split(';')[0]!
  }
  const post = async (op: string, args: object = {}, headers: Record<string, string> = {}, body?: string) => {
    const path = '/dsh-toolgate/api'
    return new Promise<{ status: number; value: any }>((resolve, reject) => {
      const req = request(origin + path, { method: 'POST', headers: {
        'content-type': 'application/json', 'x-dsh-plugin': 'dsh-toolgate', ...(cookie ? { cookie } : {}), ...headers,
      } }, res => {
        const chunks: Buffer[] = []
        res.on('data', chunk => chunks.push(chunk))
        res.on('end', () => {
          const content = Buffer.concat(chunks).toString('utf8')
          const value = res.headers['content-type']?.includes('application/json') ? JSON.parse(content) : content
          resolve({ status: res.statusCode!, value })
        })
        res.on('error', reject)
      })
      req.on('error', reject)
      req.end(body ?? JSON.stringify({ op, args }))
    })
  }
  const create = (id: string, cwd = a) => ctx.agentLoop.create(SessionId(id), { provider: 'mock', model: 'mock' }, { cwd })
  // 0.2.2 moved tools.execute to raw call batches (tools.executable marks the
  // generation); older hosts take one typed call and resolve to its outcome.
  const execute = async (agent: any, args: object, name = 'toolgate') => {
    if ('setRoot' in ctx.tools || typeof ctx.tools.executable === 'function') {
      const batch = await ctx.tools.execute({
        agent,
        signal: new AbortController().signal,
        calls: [{ id: ToolCallId('audit-' + sequence++), name, arguments: JSON.stringify(args) }],
      })
      return batch.results[0]!.result
    }
    return ctx.tools.execute({ agent, callId: ToolCallId('audit-' + sequence++), name, arguments: args, signal: new AbortController().signal })
  }
  return { ctx, origin, home, a, b, profile, post, create, execute, modern, loginUrl: () => loginUrl(origin), get fiber() { return fiber }, reload: async () => { fiber = await ctx.plugin(plugin) } }
}

it('real host authentication rejects absent/forged cookies and cross-origin/Host requests before configuration writes', async () => {
  const h = await harness()
  expect((await h.post('mcp-add', { serverName: 'blocked', command: 'node' }, { cookie: '' })).status).toBe(401)
  expect((await h.post('mcp-list', {}, { cookie: 'forged=1' })).status).toBe(401)
  expect((await h.post('mcp-list', {}, { origin: 'https://untrusted.example' })).status).toBe(403)
  expect((await h.post('mcp-list', {}, { host: 'untrusted.example' })).status).toBe(403)
  expect(fs.readFileSync(join(h.profile, 'cordis.patch.yml'), 'utf8')).toBe('[]\n')
  const added = await h.post('mcp-add', { row: { serverName: 'allowed', command: 'node', env: { TOKEN: 'synthetic-secret' } } })
  expect(added.status).toBe(200)
  expect(added.value.ok).toBe(true)
  expect(JSON.stringify(added.value)).not.toContain('synthetic-secret')
  expect(added.value.rows[0].envKeys).toEqual(['TOKEN'])
})

it('missing host authentication fails closed and malformed or oversized JSON cannot mutate settings', async () => {
  const missing = await harness({ connection: false })
  expect((await missing.post('set', { disabled: ['mcp'] })).status).toBe(503)
  const h = await harness()
  expect((await h.post('set', {}, {}, '{broken')).status).toBe(400)
  expect((await h.post('set', {}, {}, JSON.stringify({ text: '中'.repeat(23000) }))).status).toBe(413)
  expect((await h.post('set', {}, { 'content-type': 'text/plain' })).status).toBe(415)
  expect((await h.post('status')).value.disabled).toEqual([])
})

it('failed Skill persistence leaves the running provider unchanged and cleans its temporary file', async () => {
  const h = await harness({ prepare(home) { skill(join(home, 'skills'), 'save-test') } })
  const row = (await h.post('skills-list')).value.skills.find((item: any) => item.name === 'save-test')
  const statePath = join(h.home, 'toolgate.json')
  fs.mkdirSync(statePath)
  const result = await h.post('skill-toggle', { ...row, enabled: false })
  expect(result.status).toBe(400)
  expect((await h.post('skills-list')).value.skills.find((item: any) => item.name === 'save-test').disabled).toBe(false)
  expect((await h.ctx.skills.get('save-test', { cwd: h.a }))!.invocation.modelInvocable).toBe(true)
  expect(fs.readdirSync(h.home).filter(name => name.endsWith('.tmp'))).toEqual([])
  fs.rmdirSync(statePath)
  expect((await h.post('skill-toggle', { ...row, enabled: false })).value.ok).toBe(true)
})

it('restrictions lift on plugin unload and new instances do not retain session overrides', async () => {
  const h = await harness(), agent = await h.create('lead')
  expect(await h.execute(agent, { action: 'session', disabled: ['mcp'] })).toMatchObject({ isError: false })
  expect(h.ctx.tools.get('mcp__test__ping', agent)).toBeUndefined()
  expect(await h.execute(agent, { action: 'session', disabled: ['mcp'] })).toMatchObject({ isError: false })
  expect(h.ctx.tools.get('mcp__test__ping', agent)).toBeUndefined()
  expect(await h.execute(agent, { action: 'session', disabled: ['mcp', 'ego'] })).toMatchObject({ isError: false })
  expect(h.ctx.tools.get('mcp__test__ping', agent)).toBeUndefined()
  await h.fiber.dispose()
  expect(h.ctx.tools.get('mcp__test__ping', agent)).toBeDefined()
  await h.reload()
  expect(await h.execute(agent, { action: 'status' })).toMatchObject({ isError: false })
  expect(h.ctx.tools.get('mcp__test__ping', agent)).toBeDefined()
})

it('allowSessionOverride=false keeps all model commands read-only', async () => {
  const h = await harness({ pluginConfig: { allowSessionOverride: false } }), agent = await h.create('pinned')
  const blocked = await h.execute(agent, { action: 'session', disabled: ['mcp'] })
  expect(blocked).toMatchObject({ isError: false })
  expect(String((blocked as any).value)).toContain('allowSessionOverride=false')
  expect(h.ctx.tools.get('mcp__test__ping', agent)).toBeDefined()
  const reset = await h.execute(agent, { action: 'reset' })
  expect(String((reset as any).value)).toContain('allowSessionOverride=false')
  for (const args of [{ action: 'preset', preset: 'lite' }, { action: 'tools', tools: ['mcp__test__ping'] }]) {
    const result = await h.execute(agent, args)
    expect(String((result as any).value)).toContain('allowSessionOverride=false')
  }
  expect(h.ctx.tools.get('mcp__test__ping', agent)).toBeDefined()
  expect((await h.post('status')).value.disabledTools).toEqual([])
  expect((await h.post('status')).value).toMatchObject({ allowSessionOverride: false, sessions: [] })
  expect((await h.post('session-set', { sessionId: 'pinned', disabled: ['mcp'] })).status).toBe(403)
  expect(await h.execute(agent, { action: 'status' })).toMatchObject({ isError: false })
})

it('session budget edits are shared with the model tool and leave other sessions and disk alone', async () => {
  const h = await harness(), a = await h.create('budget-a'), b = await h.create('budget-b')
  const configPath = join(h.home, 'toolgate.json')
  expect((await h.post('set', { disabled: ['mcp'] })).value.sessions.map((row: any) => row.id).sort()).toEqual(['budget-a', 'budget-b'])
  const onDisk = fs.readFileSync(configPath, 'utf8')
  expect((await h.post('session-set', { sessionId: 'budget-b', disabled: [] })).value)
    .toMatchObject({ sessionId: 'budget-b', overridden: true, disabled: [] })
  expect((await h.post('status', { sessionId: 'budget-a' })).value.disabled).toEqual(['mcp'])
  expect(h.ctx.tools.get('mcp__test__ping', b)).toBeDefined()
  expect(h.ctx.tools.get('mcp__test__ping', a)).toBeUndefined()
  expect(await h.execute(a, {}, 'mcp__test__ping')).toMatchObject({ isError: true })
  expect(await h.execute(b, {}, 'mcp__test__ping')).toMatchObject({ isError: false, value: 'pong' })
  await h.execute(b, { action: 'session', disabled: ['ego'] })
  const stale = await h.post('session-set', { sessionId: 'budget-b', disabled: ['mcp'], expectedDisabled: [] })
  expect(stale.status).toBe(409)
  expect(stale.value).toMatchObject({ ok: false, conflict: true, disabled: ['ego'] })
  expect((await h.post('status', { sessionId: 'budget-b' })).value)
    .toMatchObject({ sessionId: 'budget-b', overridden: true, disabled: ['ego'] })
  expect((await h.post('session-reset', { sessionId: 'budget-b' })).value)
    .toMatchObject({ sessionId: 'budget-b', overridden: false, disabled: ['mcp'] })
  expect(h.ctx.tools.get('mcp__test__ping', b)).toBeUndefined()
  expect((await h.post('session-set', { sessionId: 'budget-b' })).status).toBe(400)
  expect((await h.post('session-set', { sessionId: 'absent', disabled: [] })).status).toBe(404)
  expect(fs.readFileSync(configPath, 'utf8')).toBe(onDisk)
  await h.post('set', { disabled: [] })
  await h.post('session-set', { sessionId: 'budget-b', disabled: ['mcp'] })
  await h.post('tools-set', { tools: ['ego_click'] })
  expect(h.ctx.tools.get('mcp__test__ping', b)).toBeUndefined()
  h.ctx.tools.register(defineTool({ name: 'mcp__test__late', description: 'new MCP tool', parameters: {},
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] }, execute: () => 'late' }))
  await h.post('status', { sessionId: 'budget-a' })
  expect(h.ctx.tools.get('mcp__test__late', a)).toBeDefined()
  expect(h.ctx.tools.get('mcp__test__late', b)).toBeUndefined()
})

it('unchanged reports are compact but late registrations and exact edits invalidate them', async () => {
  const h = await harness()
  await h.create('cached')
  const first = (await h.post('status')).value
  expect(first.reportId).toBeTruthy()
  const second = (await h.post('status', { knownReport: first.reportId })).value
  expect(second.unchanged).toBe(true)
  expect(second.groups).toBeUndefined()
  const edited = await h.post('tools-set', { tools: ['mcp__test__ping'], expectedRevision: first.revision })
  expect(edited.status).toBe(200)
  expect(edited.value.reportId).not.toBe(first.reportId)
  expect(edited.value.groups.find((g: any) => g.id === 'mcp:test').availableTokens).toBe(0)
  h.ctx.tools.register(defineTool({ name: 'mcp__test__changed', description: 'late', parameters: {},
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] }, execute: () => 'late' }))
  const updated = (await h.post('status', { knownReport: edited.value.reportId })).value
  expect(updated.groups.find((g: any) => g.id === 'mcp:test').availableTokens).toBeGreaterThan(0)
})

it('stale global changes and session resets cannot overwrite other windows or the model', async () => {
  const h = await harness()
  const a = await h.create('revision')
  const global = (await h.post('status')).value
  await h.post('preset', { preset: 'standard', expectedRevision: global.revision })
  for (const op of ['set', 'tools-set', 'rules-set', 'preset']) {
    const stale = await h.post(op, { expectedRevision: global.revision })
    expect(stale.status).toBe(409)
    expect(stale.value).toMatchObject({ ok: false, conflict: true, preset: 'standard' })
  }
  expect((await h.post('set', { sessionId: 'revision', disabled: [] })).status).toBe(400)
  expect((await h.post('set')).status).toBe(400)
  expect((await h.post('tools-set')).status).toBe(400)
  expect((await h.post('rules-set')).status).toBe(400)
  const session = (await h.post('status', { sessionId: 'revision' })).value
  await h.execute(a, { action: 'session', disabled: session.disabled })
  const reset = await h.post('session-reset', { sessionId: 'revision', expectedRevision: session.revision })
  expect(reset.status).toBe(409)
  expect(reset.value.overridden).toBe(true)
  expect((await h.post('session-reset', { sessionId: 'revision', expectedRevision: reset.value.revision })).value.overridden).toBe(false)
})

it('management writes append audit lines without secret values', async () => {
  const h = await harness()
  await h.post('mcp-add', { row: { serverName: 'audited', command: 'node', env: { TOKEN: 'synthetic-secret' } } })
  await h.post('mcp-remove', { id: 'audited' })
  const auditPath = join(h.home, 'toolgate-audit.jsonl')
  const entries = fs.readFileSync(auditPath, 'utf8').trim().split('\n').map(JSON.parse)
  expect(entries.find((row: any) => row.op === 'mcp-add')?.id).toBe('audited')
  expect(entries.find((row: any) => row.op === 'mcp-remove')?.id).toBe('audited')
  expect(JSON.stringify(entries)).not.toContain('synthetic-secret')
})

it('global budget applies to newly created Agents and disposed Agent state cannot hide tools on replacement', async () => {
  const h = await harness()
  await h.post('set', { disabled: ['mcp'] })
  const handle = await h.ctx.agents.create({ sessionId: SessionId('same-session'), agentOptions: { provider: 'mock', model: 'mock' }, meta: { cwd: h.a } })
  const first = handle.agent
  expect(h.ctx.tools.get('mcp__test__ping', first)).toBeUndefined()
  await h.execute(first, { action: 'session', disabled: [] })
  expect(h.ctx.tools.get('mcp__test__ping', first)).toBeDefined()
  await handle.dispose()
  const replacement = await h.create('same-session')
  expect(h.ctx.tools.get('mcp__test__ping', replacement)).toBeUndefined()
  await h.fiber.dispose()
  expect(h.ctx.tools.get('mcp__test__ping', replacement)).toBeDefined()
})

it('two live plugin instances cannot clear each other\'s Agent restrictions', async () => {
  const first = await harness(), second = await harness()
  const a = await first.create('same'), b = await second.create('same')
  await first.execute(a, { action: 'session', disabled: ['mcp'] })
  await second.post('set', { disabled: [] })
  expect(first.ctx.tools.get('mcp__test__ping', a)).toBeUndefined()
  expect(second.ctx.tools.get('mcp__test__ping', b)).toBeDefined()
  await second.execute(b, { action: 'session', disabled: ['mcp'] })
  await first.fiber.dispose()
  expect(first.ctx.tools.get('mcp__test__ping', a)).toBeDefined()
  expect(second.ctx.tools.get('mcp__test__ping', b)).toBeUndefined()
})

it('Skill list, creation, identity-checked deletion and toggles use the selected Session workspace', async () => {
  const h = await harness({ prepare(home, a, b) {
    skill(join(a, '.dsh', 'skills'), 'project-demo', 'workspace A')
    skill(join(b, '.dsh', 'skills'), 'project-demo', 'workspace B')
    skill(join(home, 'shared-agents', 'skills'), 'shared-demo')
  } })
  const a = await h.create('a', h.a), b = await h.create('b', h.b)
  let listed = (await h.post('skills-list', { sessionId: 'a' })).value
  expect(listed.workspace).toBe(h.a)
  const row = listed.skills.find((item: any) => item.name === 'project-demo')
  expect(row.path).toBe(join(h.a, '.dsh', 'skills', 'project-demo', 'SKILL.md'))
  expect(row.deletable).toBe(true)
  const shared = listed.skills.find((item: any) => item.name === 'shared-demo')
  expect(shared.deletable).toBe(false)
  expect((await h.post('skill-delete', { ...shared, sessionId: 'a' })).status).toBe(400)
  const disabled = await h.post('skill-toggle', { ...row, sessionId: 'a', enabled: false })
  expect(disabled.value.ok).toBe(true)
  expect((await h.ctx.skills.get('project-demo', { cwd: h.a, scope: a }))!.invocation.modelInvocable).toBe(false)
  expect((await h.ctx.skills.get('project-demo', { cwd: h.b, scope: b }))!.invocation.modelInvocable).toBe(true)
  expect((await h.post('skill-toggle', { ...row, sessionId: 'a', enabled: true })).value.ok).toBe(true)
  expect((await h.post('skill-create', { sessionId: 'b', name: 'new-skill', scope: 'project', description: 'test', body: 'synthetic' })).value.ok).toBe(true)
  expect(fs.existsSync(join(h.b, '.dsh', 'skills', 'new-skill', 'SKILL.md'))).toBe(true)
  expect(fs.existsSync(join(h.a, '.dsh', 'skills', 'new-skill'))).toBe(false)
  expect((await h.post('skill-delete', { ...row, sessionId: 'b' })).status).toBe(400)
  expect((await h.post('skill-delete', { ...row, sessionId: 'a' })).value.ok).toBe(true)
  expect(fs.existsSync(row.path)).toBe(false)
  expect(fs.existsSync(join(h.b, '.dsh', 'skills', 'project-demo', 'SKILL.md'))).toBe(true)
  listed = (await h.post('skills-list', { sessionId: 'a' })).value
  expect(listed.skills.some((item: any) => item.name === 'project-demo')).toBe(false)
  expect((await h.post('skill-create', { name: 'user-skill', description: 'test', body: '', scope: 'user' })).value.ok).toBe(true)
  expect(fs.existsSync(join(h.home, 'skills', 'user-skill', 'SKILL.md'))).toBe(true)
})

it('user and project Skills of the same name can be disabled independently across reloads', async () => {
  const h = await harness({ prepare(home, a, b) {
    skill(join(home, 'skills'), 'dual', 'user')
    skill(join(b, '.dsh', 'skills'), 'dual', 'project')
  } })
  const a = await h.create('a', h.a), b = await h.create('b', h.b)
  const row = async (sessionId: string) => (await h.post('skills-list', { sessionId })).value.skills.find((s: any) => s.name === 'dual')
  const user = await row('a')
  expect(user.source).toBe('user-dsh')
  expect((await h.post('skill-toggle', { ...user, sessionId: 'a', enabled: false })).status).toBe(200)
  expect((await h.ctx.skills.get('dual', { cwd: h.a, scope: a }))!.invocation.modelInvocable).toBe(false)
  expect((await h.ctx.skills.get('dual', { cwd: h.b, scope: b }))!.invocation.modelInvocable).toBe(true)
  const project = await row('b')
  expect(project).toMatchObject({ source: 'project-dsh', disabled: false, path: join(h.b, '.dsh', 'skills', 'dual', 'SKILL.md') })
  expect((await h.post('skill-toggle', { ...project, sessionId: 'b', enabled: false })).status).toBe(200)
  await h.fiber.dispose()
  await h.reload()
  expect(await row('b')).toMatchObject({ path: project.path, disabled: true })
  expect(await row('a')).toMatchObject({ path: user.path, disabled: true })
  expect((await h.post('skill-toggle', { ...project, sessionId: 'b', enabled: true })).status).toBe(200)
  expect((await h.ctx.skills.get('dual', { cwd: h.b, scope: b }))!.invocation.modelInvocable).toBe(true)
  expect((await h.ctx.skills.get('dual', { cwd: h.a, scope: a }))!.invocation.modelInvocable).toBe(false)
})

it('disabled Skill identities survive reload without affecting a same-name scoped provider', async () => {
  const h = await harness({ prepare(home) { skill(join(home, 'skills'), 'user-demo') } })
  const agent = await h.create('skill-owner')
  const row = (await h.post('skills-list')).value.skills.find((item: any) => item.name === 'user-demo')
  expect((await h.post('skill-toggle', { ...row, enabled: false })).value.ok).toBe(true)
  await h.fiber.dispose()
  expect((await h.ctx.skills.get('user-demo', { cwd: h.a }))!.invocation.modelInvocable).toBe(true)
  await h.reload()
  expect((await h.post('skills-list')).value.skills.find((item: any) => item.name === 'user-demo').disabled).toBe(true)
  expect((await h.ctx.skills.get('user-demo', { cwd: h.a }))!.invocation.modelInvocable).toBe(false)
  await agent.ctx.plugin({ name: 'scoped-skill-fixture', inject: ['skills'], apply(inner) {
    inner.skills.register({ name: 'user-demo', description: 'scoped test', content: 'scoped', source: 'runtime' })
  } })
  const scoped = (await h.post('skills-list', { sessionId: 'skill-owner' })).value.skills.find((item: any) => item.name === 'user-demo')
  expect(scoped.toggleable).toBe(false)
  expect(scoped.deletable).toBe(false)
  expect((await h.post('skill-toggle', { ...scoped, sessionId: 'skill-owner', enabled: false })).status).toBe(400)
})

it('a disabled Skill disappears when its original host registration is removed', async () => {
  const h = await harness()
  const dispose = h.ctx.skills.register({
    name: 'temporary-skill', description: 'synthetic original', source: 'runtime', content: 'temporary',
  })
  const row = (await h.post('skills-list')).value.skills.find((item: any) => item.name === 'temporary-skill')
  expect((await h.post('skill-toggle', { ...row, enabled: false })).value.ok).toBe(true)
  expect((await h.ctx.skills.get('temporary-skill', { cwd: h.a }))!.invocation.modelInvocable).toBe(false)
  dispose()
  await expect.poll(() => h.ctx.skills.get('temporary-skill', { cwd: h.a })).toBeUndefined()
})

it('standalone composition agrees with the official host on nested inserts, name guards and replacement overrides', () => {
  const base = [{ id: 'group', name: 'group-plugin', group: true, config: [{ id: 'nested', name: 'original', config: { keep: true } }] }]
  const patches = [
    { id: 'missing', disabled: true },
    { id: 'group', insert: [{ id: 'inserted', name: 'new', config: { old: true } }] },
    { id: 'inserted', name: 'mismatch', disabled: true },
    { id: 'inserted', name: 'new', disabled: true, config: { replaced: true } },
    { insert: [{ id: 'root', name: 'root' }] },
    { id: 'nested', config: { replaced: true } },
  ]
  const result = applyEntryPatches(base, patches, () => {})
  expect(composePatches(base, patches)).toEqual(Array.isArray(result) ? result : result.data)
})

it.skipIf(process.env.TOOLGATE_BROWSER !== '1')('real browser settings preserve secrets and operate only on the selected Skill workspace', async () => {
  const started = performance.now()
  const stages: Array<{ stage: string; elapsedMs: number }> = []
  const mark = (stage: string) => {
    stages.push({ stage, elapsedMs: Math.round(performance.now() - started) })
    fs.writeFileSync(join(process.env.TOOLGATE_RESULTS!, 'ui-timings.json'), JSON.stringify(stages, null, 2))
  }
  mark('prepare-host')
  const h = await harness({ prepare(home) { skill(join(home, 'shared-agents', 'skills'), 'shared-demo') } })
  for (const name of ['ego_click', 'job_list', 'job_output', 'job_kill',
    ...Array.from({ length: 105 }, (_, i) => 'mcp__library__lookup_' + i)]) {
    h.ctx.tools.register(defineTool({ name, description: 'synthetic ' + name, parameters: {},
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] }, execute: () => 'ok' }))
  }
  await h.create('a', h.a); await h.create('b', h.b)
  mark('build-fixture')
  const boot = buildSync({ stdin: { contents: `
    import React from 'react'; import {createRoot} from 'react-dom/client';
    const slots = {inject(_name, fn) {return fn()}, register(_descriptor, render) {createRoot(document.getElementById('app')).render(render()); return () => {}}};
    const locale = {language: {getSnapshot: () => new URLSearchParams(location.search).get('lang') || 'zh-CN'}};
    window.__ModuleLoader__ = {load({factory}) {factory(name => {if(name === 'react') return React; throw new Error(name)}).apply({locale,get(name) {return name === 'slots' ? slots : undefined}})}};
  `, resolveDir: process.env.TOOLGATE_PROJECT }, bundle: true, write: false, format: 'iife', platform: 'browser', logLevel: 'silent' }).outputFiles[0]!.text
  const client = fs.readFileSync(join(process.env.TOOLGATE_PROJECT!, 'lib/client.js'), 'utf8')
  h.ctx.effect(() => h.ctx.webServer.register({ kind: 'exact', path: '/fixture', ...(h.modern ? { auth: 'required' as const } : {}), handler(req, res) {
    const rejection = h.modern ? undefined : h.ctx.connection.requestRejection(req)
    if (rejection !== undefined) { res.writeHead(rejection); res.end(); return }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<!doctype html><meta name="viewport" content="width=device-width"><div id="app"></div><script>' + boot.replaceAll('</script', '<\\/script') + '</script><script>const factory = "unrelated plugin";</script><script>' + client + '</script>')
  } }))
  mark('launch-browser')
  const browser = await chromium.launch({ headless: true, timeout: 30000, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) })
  onTestFinished(() => browser.close())
  mark('create-page')
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, locale: 'zh-CN' })
  page.setDefaultTimeout(10000)
  page.setDefaultNavigationTimeout(10000)
  const errors: string[] = []
  page.on('console', msg => {
    if (msg.type() === 'error' && /same key|unique "key"|update depth/i.test(msg.text())) errors.push('React list or update error')
  })
  page.on('pageerror', error => { errors.push(error.message); fs.writeFileSync(join(process.env.TOOLGATE_RESULTS!, 'ui-errors.log'), errors.join('\n')) })
  mark('authenticate')
  await page.goto(h.loginUrl())
  mark('open-settings')
  await page.goto(h.origin + '/fixture')
  const checkProjectLinks = async () => {
    const project = page.getByRole('link', { name: 'GitHub 项目', exact: true })
    expect(await project.getAttribute('href')).toBe('https://github.com/jidekaixin2dian/dsh-toolgate')
    expect(await page.getByRole('link', { name: '反馈问题', exact: true }).getAttribute('href')).toBe('https://github.com/jidekaixin2dian/dsh-toolgate/issues/new')
    expect(await page.getByRole('link', { name: '反馈问题', exact: true }).getAttribute('rel')).toBe('noopener noreferrer')
    expect(await page.getByRole('link', { name: '反馈问题', exact: true }).getAttribute('target')).toBe('_blank')
  }
  await checkProjectLinks()
  mark('budget-presets-tools-suggestions')
  await page.getByRole('button', { name: '精简预设', exact: true }).click()
  await expect.poll(() => JSON.parse(fs.readFileSync(join(h.home, 'toolgate.json'), 'utf8')).preset).toBe('lite')
  expect(JSON.parse(fs.readFileSync(join(h.home, 'toolgate.json'), 'utf8')).disabled).not.toContain('skills')
  await page.getByRole('button', { name: '完整预设', exact: true }).click()
  await expect.poll(() => JSON.parse(fs.readFileSync(join(h.home, 'toolgate.json'), 'utf8')).preset).toBe('full')
  mark('large-group-search-plan-and-undo')
  const query = page.getByRole('searchbox', { name: '搜索分组、服务器或工具名' })
  await query.fill('104 library')
  const lastTool = page.locator('.cb-tool-row').filter({ hasText: 'mcp__library__lookup_104' })
  await lastTool.getByRole('button', { name: '隐藏工具' }).click()
  await page.getByRole('button', { name: '撤销上次修改' }).click()
  await lastTool.getByRole('button', { name: '隐藏工具' }).waitFor()
  expect((await h.post('status')).value.preset).toBe('full')
  await query.fill('')
  await page.getByRole('button', { name: '按目标精简' }).click()
  await page.getByLabel('目标上限').fill('0')
  await page.getByText(/仍超出目标/).waitFor()
  expect((await h.post('status')).value.disabled).toEqual([])
  await page.setViewportSize({ width: 320, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.getByRole('button', { name: /^应用 \d+ 组/ }).click()
  await page.getByRole('button', { name: '撤销上次修改' }).waitFor()
  expect((await h.post('status')).value.disabled).toContain('mcp:library')
  await page.getByRole('button', { name: '撤销上次修改' }).click()
  await page.getByRole('button', { name: '按目标精简' }).waitFor()
  expect(await page.getByRole('region', { name: '精简方案' }).count()).toBe(0)
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.getByText('自定义分组', { exact: true }).click()
  await page.getByRole('button', { name: '新建分组' }).click()
  await page.getByLabel('分组 ID').fill('local')
  await page.getByLabel('显示名称').fill('我的工具')
  await page.getByRole('checkbox', { name: /job_list/ }).check()
  await page.getByRole('button', { name: '保存分组（1）' }).click()
  await page.locator('.cb-row').filter({ hasText: '我的工具' }).waitFor()
  expect((await h.post('status')).value.customRules).toHaveLength(1)
  await page.getByRole('button', { name: '撤销上次修改' }).click()
  await page.getByRole('button', { name: '建为分组', exact: true }).click()
  await expect.poll(() => JSON.parse(fs.readFileSync(join(h.home, 'toolgate.json'), 'utf8')).rules.some((r: any) => r.id === 'job')).toBe(true)
  await page.locator('.cb-row').filter({ hasText: 'Ego 浏览器' }).getByRole('button', { name: '工具', exact: true }).click()
  await page.locator('.cb-tool-row').filter({ hasText: 'ego_click' }).getByRole('button', { name: '隐藏工具', exact: true }).click()
  await expect.poll(() => JSON.parse(fs.readFileSync(join(h.home, 'toolgate.json'), 'utf8')).disabledTools).toContain('ego_click')
  await page.locator('.cb-tool-row').filter({ hasText: 'ego_click' }).getByRole('button', { name: '恢复工具', exact: true }).click()
  await expect.poll(() => JSON.parse(fs.readFileSync(join(h.home, 'toolgate.json'), 'utf8')).disabledTools).toEqual([])
  mark('session-budget-switch-and-reset')
  const budget = page.getByLabel('预算范围', { exact: true })
  await budget.selectOption('a')
  await expect.poll(() => page.getByText('此会话沿用全局分组', { exact: false }).count()).toBe(1)
  await page.getByRole('button', { name: '按目标精简' }).click()
  await page.getByRole('button', { name: /^应用 \d+ 组/ }).click()
  await page.getByRole('button', { name: '撤销上次修改' }).click()
  await expect.poll(() => page.getByText('此会话沿用全局分组', { exact: false }).count()).toBe(1)
  expect((await h.post('status', { sessionId: 'a' })).value.overridden).toBe(false)
  await page.getByRole('button', { name: '关闭全部 MCP', exact: true }).click()
  const resetBudget = page.getByRole('button', { name: '恢复全局默认', exact: true })
  await resetBudget.waitFor()
  expect((await h.post('status', { sessionId: 'a' })).value.disabled).toContain('mcp')
  expect((await h.post('status', { sessionId: 'b' })).value.disabled).not.toContain('mcp')
  expect(await page.getByRole('button', { name: '统一隐藏', exact: true }).first().isDisabled()).toBe(true)
  await page.screenshot({ path: join(process.env.TOOLGATE_RESULTS!, 'ui-session-budget.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: join(process.env.TOOLGATE_RESULTS!, 'ui-session-budget-narrow.png'), fullPage: true })
  await page.setViewportSize({ width: 1100, height: 900 })
  await resetBudget.click()
  await expect.poll(() => page.getByText('此会话沿用全局分组', { exact: false }).count()).toBe(1)
  mark('create-mcp')
  await page.getByRole('button', { name: 'MCP 服务器', exact: true }).click()
  await checkProjectLinks()
  await page.getByRole('button', { name: '新增服务器', exact: true }).click()
  await page.getByLabel('服务器名称', { exact: true }).fill('browser-demo')
  await page.getByLabel('启动命令', { exact: true }).fill('node')
  await page.getByLabel(/^启动参数/).fill('https://example.test/mcp\nC:\\tools\\demo.js')
  await page.getByLabel(/^环境变量/).fill('TOKEN=synthetic-browser-secret')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect.poll(() => page.getByRole('button', { name: '编辑', exact: true }).count()).toBe(1)
  mark('edit-mcp-and-check-secret-retention')
  await page.getByRole('button', { name: '编辑', exact: true }).click()
  expect(await page.getByLabel(/^环境变量/).count()).toBe(0)
  expect(await page.getByLabel(/^启动参数/).count()).toBe(0)
  const replaceArgs = page.getByRole('checkbox', { name: /替换启动参数/ })
  await replaceArgs.check()
  expect(await page.getByLabel(/^启动参数/).inputValue()).toBe('')
  await page.getByLabel(/^启动参数/).fill('do-not-save')
  await replaceArgs.uncheck()
  const replaceEnv = page.getByRole('checkbox', { name: /替换环境变量/ })
  await replaceEnv.check()
  expect(await page.getByLabel(/^环境变量/).inputValue()).toBe('')
  await replaceEnv.uncheck()
  await page.getByLabel('启动命令', { exact: true }).fill('node-custom')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect.poll(() => parse(fs.readFileSync(join(h.profile, 'cordis.patch.yml'), 'utf8'))[0].insert[0].config.command).toBe('node-custom')
  const saved = parse(fs.readFileSync(join(h.profile, 'cordis.patch.yml'), 'utf8'))[0].insert[0].config
  expect(saved.env.TOKEN).toBe('synthetic-browser-secret')
  expect(saved.args).toEqual(['https://example.test/mcp', 'C:\\tools\\demo.js'])
  expect(await page.locator('body').innerText()).not.toContain('synthetic-browser-secret')
  mark('select-skill-workspace')
  await page.getByRole('button', { name: 'Skills', exact: true }).click()
  await checkProjectLinks()
  await page.getByLabel('Skill 工作区').selectOption('b')
  await page.getByText('工作区与用户目录', { exact: true }).click()
  await expect.poll(() => page.locator('body').innerText()).toContain(h.b)
  const readOnly = page.locator('.cb-row').filter({ hasText: 'shared-demo' })
  expect(await readOnly.getByRole('button', { name: '删除', exact: true }).isDisabled()).toBe(true)
  await page.getByRole('button', { name: '新建 Skill', exact: true }).click()
  mark('create-skill')
  await page.getByLabel('名称（小写字母、数字、短横线）').fill('browser-skill')
  await page.getByLabel(/^保存位置/).selectOption('project')
  await page.getByLabel('用途说明', { exact: true }).fill('browser regression')
  await page.getByLabel('指令正文', { exact: true }).fill('synthetic instructions')
  await page.getByRole('button', { name: '创建', exact: true }).click()
  await expect.poll(() => fs.existsSync(join(h.b, '.dsh/skills/browser-skill/SKILL.md'))).toBe(true)
  await expect.poll(() => page.locator('.cb-row').filter({ hasText: 'browser-skill' }).count()).toBe(1)
  await expect.poll(() => page.getByLabel('名称（小写字母、数字、短横线）').count()).toBe(0)
  expect(fs.existsSync(join(h.a, '.dsh/skills/browser-skill/SKILL.md'))).toBe(false)
  mark('capture-desktop-and-mobile')
  await page.screenshot({ path: join(process.env.TOOLGATE_RESULTS!, 'ui-desktop.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: join(process.env.TOOLGATE_RESULTS!, 'ui-mobile.png'), fullPage: true })
  page.on('dialog', dialog => dialog.accept())
  mark('delete-skill')
  await page.locator('.cb-row').filter({ hasText: 'browser-skill' }).getByRole('button', { name: '删除', exact: true }).click()
  await expect.poll(() => fs.existsSync(join(h.b, '.dsh/skills/browser-skill/SKILL.md'))).toBe(false)
  expect(fs.readdirSync(join(h.b, '.dsh/skills/.trash')).length).toBe(1)
  expect(errors).toEqual([])
  await page.goto(h.origin + '/fixture?lang=en-US')
  await expect.poll(() => page.getByRole('link', { name: 'GitHub project', exact: true }).getAttribute('href')).toBe('https://github.com/jidekaixin2dian/dsh-toolgate')
  expect(await page.getByRole('link', { name: 'Report an issue', exact: true }).getAttribute('href')).toBe('https://github.com/jidekaixin2dian/dsh-toolgate/issues/new')
  mark('complete')
}, 60000)
