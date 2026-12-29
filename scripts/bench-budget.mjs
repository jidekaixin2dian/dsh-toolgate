// Drive the authenticated route with a fixed, synthetic registry. No model calls.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import assert from 'node:assert/strict'
import { apply } from '../lib/index.js'

const size = Number(process.argv[2] || 2000)
assert.ok(Number.isSafeInteger(size) && size > 0, 'Expected a positive integer tool count')
const schemas = Array.from({ length: size }, (_, i) => ({
  name: i === size - 1 ? 'skill' : 'mcp__demo' + (i % 20) + '__action_' + i,
  description: 'Example MCP operation '.repeat(32),
  parameters: { type: 'object', properties: { text: { type: 'string', description: 'Example '.repeat(40) } } },
}))
const skills = Array.from({ length: 100 }, (_, i) => ({ name: 'sample-' + i, description: 'A short skill description' }))
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'toolgate-bench-'))
let route
const events = {}
const ctx = {
  dshHomePath: () => home, connection: { requestRejection() {} },
  skills: { list: () => skills, registerProvider: fn => fn({ invalidate() {} }) },
  tools: { register() {}, schemas: () => structuredClone(schemas) },
  webServer: { register(r) { route = r } },
  effect: fn => fn(), on(name, fn) { events[name] = fn },
}
const agent = { session: { id: 'demo' }, ctx }
function status(knownReport) {
  const req = Readable.from([JSON.stringify({ op: 'status', args: { knownReport } })])
  req.method = 'POST'
  req.headers = { 'content-type': 'application/json', 'x-dsh-plugin': 'dsh-toolgate' }
  let response
  return route.handler(req, { writeHead(code) { assert.equal(code, 200) }, end(s) { response = s } })
    .then(() => response)
}
try {
  await apply(ctx)
  events['agent/pre-step']({ agent })
  const initial = await status()
  const result = JSON.parse(initial)
  assert.equal(result.groups.reduce((sum, group) => sum + group.count, 0), size)
  assert.ok(result.catalogTokens > 0)
  if (result.reportId) assert.equal(JSON.parse(await status(result.reportId)).unchanged, true)
  const run = async (knownReport) => {
    const timings = []
    let bytes
    for (let i = 0; i < 55; i++) {
      const start = performance.now()
      const body = await status(knownReport)
      const elapsed = performance.now() - start
      if (i >= 5) timings.push(elapsed)
      bytes = Buffer.byteLength(body)
    }
    timings.sort((a, b) => a - b)
    return { medianMs: +((timings[24] + timings[25]) / 2).toFixed(3), p95Ms: +timings[47].toFixed(3), bytes }
  }
  console.log(JSON.stringify({ tools: size, skills: skills.length, rounds: 50,
    full: await run(), poll: await run(result.reportId) }))
} finally {
  fs.rmSync(home, { recursive: true, force: true })
}
