// Optional end-to-end check with the packaged DSH CLI, its real browser loader,
// the packed plugin and a loopback model. Never use a pre-existing profile.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, delimiter, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'
import { stringify } from 'yaml'

if (!process.env.TOOLGATE_CLI) throw new Error('Set TOOLGATE_CLI to the installed DSH lib/bin.js')
const cli = resolve(process.env.TOOLGATE_CLI)
const json = async file => JSON.parse(await readFile(file, 'utf8'))
const pkg = await json('package.json')
const audit = await json('work/packages/audit.json')
const archive = resolve('work/packages', audit.filename)
assert.equal(createHash('sha256').update(await readFile(archive)).digest('hex'), audit.sha256)
const root = await mkdtemp(resolve('work/web-'))
const home = join(root, 'home'), profile = join(home, 'profiles', 'web'), workspace = join(root, 'workspace')
await mkdir(workspace)
const env = {
  ...process.env, DSH_HOME: home, DSH_AGENTS_HOME: join(home, 'agents'), DSH_TELEMETRY_DISABLED: '1',
  DEEPSEEK_API_KEY: '', TOOLGATE_DEMO_MODEL: 'loopback-fixture', PATH: dirname(process.execPath) + delimiter + process.env.PATH,
}
const options = { env, cwd: workspace, windowsHide: true }
const installed = join(profile, 'node_modules', pkg.name)
async function install(file) {
  const result = spawnSync(process.execPath, [cli, 'plugin', '--profile', 'web', 'add', file, '--ignore-scripts'], { ...options, timeout: 120000 })
  assert.equal(result.status, 0, 'DSH could not install the local archive')
  return (await json(join(installed, 'package.json'))).version
}
const receipt = { node: process.version, host: (await json(resolve(dirname(cli), '../package.json'))).version, plugin: pkg.version, sha256: audit.sha256 }
if (process.env.TOOLGATE_PREVIOUS) receipt.from = await install(resolve(process.env.TOOLGATE_PREVIOUS))
assert.equal(await install(archive), pkg.version)
for (const file of audit.files.filter(file => file.startsWith('lib/'))) {
  assert.ok((await readFile(join(installed, file))).equals(await readFile(file)), 'Rebuild the archive with npm run pack:check')
}

const calls = []
const mock = createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') return res.writeHead(404).end()
  let body = ''
  for await (const chunk of req) body += chunk
  const input = JSON.parse(body)
  if (input.tools?.length) calls.push({
    names: input.tools.map(t => t.function.name), bytes: Buffer.byteLength(JSON.stringify(input.tools)),
    sampleListed: JSON.stringify(input.messages).includes('toolgate-sample'),
  })
  const message = { role: 'assistant', content: '本地工具检查' }
  const result = { id: 'chatcmpl-demo', model: input.model, created: 1 }
  if (input.stream) {
    const event = (delta, finish_reason) => 'data: ' + JSON.stringify({ ...result, object: 'chat.completion.chunk',
      choices: [{ index: 0, delta, finish_reason }] }) + '\n\n'
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    return res.end(event(message, null) + event({}, 'stop') + 'data: [DONE]\n\n')
  }
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ ...result, object: 'chat.completion', choices: [{ index: 0, message, finish_reason: 'stop' }] }))
})

let server, browser
try {
  mock.listen(0, '127.0.0.1')
  await once(mock, 'listening')
  await writeFile(join(profile, 'cordis.patch.yml'), stringify([
    { id: 'workspace-controller', config: { documentsDirectory: workspace } },
    { insert: [{ id: 'demo-server', name: '@deepseek-ai/dsh-mcp-client', disabled: true, config: {
      serverName: 'demo-server', transport: 'stdio', command: 'node', args: ['--version'],
    } }] },
    { id: 'llm-pi-ai', config: { providers: { 'local-test': {
      apiKeyEnv: 'TOOLGATE_DEMO_MODEL', api: 'openai-completions', baseURL: 'http://127.0.0.1:' + mock.address().port + '/v1',
      models: [{ id: 'fixture', name: '本地测试' }],
    } } } },
    { id: 'agent-default-model', config: { provider: 'local-test', model: 'fixture' } },
  ]))
  server = spawn(process.execPath, [cli, 'web', '--host', '127.0.0.1', '--port', '0', '--no-open'],
    { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  for (const stream of [server.stdout, server.stderr]) stream.on('data', data => { output += data.toString() })
  const address = () => output.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[\w-]+/)?.[0]
  for (let attempt = 0; !address() && attempt < 150 && server.exitCode === null; attempt++) await delay(200)
  assert.ok(address(), 'DSH Web failed to start')
  browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) })
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1200, height: 920 }, deviceScaleFactor: 1.5 })
  page.setDefaultTimeout(15000)
  let errors = 0
  page.on('pageerror', () => errors++)
  await page.goto(address()).catch(() => { throw new Error('Failed to open isolated Web') })
  const button = name => page.getByRole('button', { name, exact: true })
  const notice = button(/^(Continue|继续)$/)
  // The first-run notice may render after the editor on a busy machine.
  await page.addLocatorHandler(notice, () => notice.click(), { times: 1 })
  const status = (sessionId = '', knownReport) => page.evaluate(async ({ sessionId, knownReport }) => {
    const result = await fetch('/dsh-toolgate/api', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-dsh-plugin': 'dsh-toolgate' },
      body: JSON.stringify({ op: 'status', args: { sessionId, knownReport } }),
    })
    if (!result.ok) throw Error('API returned HTTP ' + result.status)
    return result.json()
  }, { sessionId, knownReport })
  let session
  async function turn(text) {
    const before = calls.length
    const editor = page.locator('[contenteditable=true][data-lexical-editor=true]').last()
    const send = button(/^(Send message|发送消息)$/)
    // The composer can remount once while the profile is hydrating.
    await expect(async () => {
      await editor.click()
      await editor.press('ControlOrMeta+a')
      await page.keyboard.insertText(text)
      await expect(send).toBeEnabled({ timeout: 1200 })
    }).toPass({ timeout: 12000 })
    await send.click()
    await expect.poll(() => calls.length).toBeGreaterThan(before)
    await expect(button(/^(Send message|发送消息)$/)).toBeVisible()
    session ??= (await status()).sessions.at(-1)?.id
    assert.ok(session)
    await button(/^(Account menu|账户菜单|账号菜单)$/).click()
    await page.getByRole('menuitem', { name: /^(Settings|设置)$/ }).click()
    await button('工具闸门').click()
    await page.getByLabel('预算范围', { exact: true }).selectOption(session)
    await page.locator('.cb-meter').waitFor()
    return calls[before].names
  }
  const capture = name => page.locator('[data-shortcut-modal="settings"]').screenshot({ path: join(root, name + '.png') })
  const close = async () => {
    await page.keyboard.press('Escape')
    await expect(page.locator('.cb-tabs')).toHaveCount(0)
  }
  const before = await turn('检查本轮的工具列表')
  const initial = await status(session)
  assert.equal(initial.overridden, false)
  assert.equal(initial.counts.current, before.length)
  const poll = await status(session, initial.reportId)
  if (!poll.unchanged) console.log('Unexpected report change', Object.keys(poll).filter(key => JSON.stringify(poll[key]) !== JSON.stringify(initial[key])))
  assert.equal(poll.unchanged, true)
  assert.equal(poll.groups, undefined)
  await button('按目标精简').click()
  const target = page.getByLabel('目标上限', { exact: true })
  await target.fill(String(Math.ceil(initial.totals.full * .7)))
  await capture('plan')
  await button(/^应用 \d+ 组/).click()
  await button('撤销上次修改').click()
  await expect.poll(async () => (await status(session)).overridden).toBe(false)
  await button('按目标精简').click()
  await target.fill('0')
  const projected = await page.locator('.cb-planner [role="status"] strong').textContent()
  await button(/^应用 \d+ 组/).click()
  await button('恢复全局默认').waitFor()
  const applied = await status(session)
  assert.equal(projected, '预计剩余 ' + applied.totals.current.toLocaleString('zh-CN') + ' tokens')
  assert.deepEqual((await status()).disabled, [])
  const expected = applied.groups.flatMap(group => group.tools.filter(t => t.hidden && !t.scoped).map(t => t.name))
  assert.ok(expected.length)
  await capture('applied')
  await close()
  const after = await turn('再次检查')
  assert.equal(applied.counts.current, after.length)
  assert.deepEqual(before.filter(name => !after.includes(name)).sort(), expected.sort())
  assert.ok(after.includes('toolgate'))
  await button('恢复全局默认').click()
  await expect.poll(async () => (await status(session)).overridden).toBe(false)
  await close()
  const restored = await turn('恢复后的工具')
  assert.deepEqual(restored.slice().sort(), before.slice().sort())
  assert.equal(calls.length, 3)
  assert.ok(calls[1].bytes < calls[0].bytes)
  await button('MCP 服务器').click()
  await button('编辑').click()
  const replaceArgs = page.getByRole('checkbox', { name: /替换启动参数/ })
  await expect(replaceArgs).not.toBeChecked()
  await expect(page.getByLabel(/^启动参数/)).toHaveCount(0)
  await replaceArgs.check()
  await expect(page.getByLabel(/^启动参数/)).toHaveValue('')
  await replaceArgs.uncheck()
  await capture('mcp')
  await button('取消').click()
  await button('Skills').click()
  await expect(button('新建 Skill')).toBeEnabled()
  await expect(page.getByLabel('Skill 工作区')).toHaveValue(session)
  const description = page.locator('.cb-list .cb-more').first()
  await description.click()
  await expect(description).toHaveAttribute('aria-expanded', 'true')
  await description.click()
  await capture('skills')
  await button('新建 Skill').click()
  await page.getByLabel('名称（小写字母、数字、短横线）').fill('toolgate-sample')
  await page.getByLabel('用途说明', { exact: true }).fill('临时检查')
  await page.getByLabel('指令正文', { exact: true }).fill('synthetic content')
  await button('创建').click()
  const skill = page.locator('.cb-row').filter({ hasText: 'toolgate-sample' })
  const action = name => skill.getByRole('button', { name, exact: true })
  await expect(action('停用')).toBeEnabled()
  const catalogSize = async () => (await status(session)).skills.count
  const createdCount = await catalogSize()
  assert.equal(createdCount, initial.skills.count + 1)
  await action('停用').click()
  await expect.poll(catalogSize).toBe(createdCount - 1)
  await close()
  await turn('检查停用后的技能目录')
  assert.equal(calls.at(-1).sampleListed, false)
  await button('Skills').click()
  await action('启用').click()
  await expect.poll(catalogSize).toBe(createdCount)
  await close()
  await turn('检查恢复后的技能目录')
  assert.equal(calls.at(-1).sampleListed, true)
  await button('Skills').click()
  page.once('dialog', dialog => dialog.accept())
  await action('删除').click()
  await expect(skill).toHaveCount(0)
  await expect(page.getByText('已移到 .trash', { exact: true })).toBeVisible()
  await expect.poll(catalogSize).toBe(createdCount - 1)
  await button('通用设置').click()
  await button('深色').click()
  await button('工具闸门').click()
  await page.locator('.cb-meter').waitFor()
  await capture('dark')
  assert.equal(errors, 0)
  Object.assign(receipt, { before: before.length, after: after.length, restored: restored.length,
    removed: expected, toolJsonBytes: calls.slice(0, 3).map(call => call.bytes), estimatedTokens: applied.totals,
    unchangedPoll: true, mcpArgsMasked: true, skillRoundTrip: true,
    sampleInMessages: calls.slice(3).map(call => call.sampleListed), pageErrors: errors })
  await writeFile(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2))
  console.log(root, receipt)
} catch (error) {
  await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: join(root, 'failed.png') }).catch(() => {})
  throw error
} finally {
  await browser?.close()
  server?.kill()
  mock.closeAllConnections()
  mock.close()
}
