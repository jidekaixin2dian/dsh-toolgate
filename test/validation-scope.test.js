import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { docsOnly } from '../scripts/validation-scope.mjs'

test('documentation-only validation uses the push range and the PR merge base', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'toolgate-validation-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const commit = (files) => {
    for (const [name, value] of Object.entries(files)) {
      const file = join(cwd, name)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, value)
    }
    git('add', '-A')
    git('commit', '-qm', 'test snapshot')
    return git('rev-parse', 'HEAD')
  }
  git('init', '-q')
  git('config', 'user.name', 'ToolGate Test')
  git('config', 'user.email', 'test@example.invalid')
  const base = commit({ 'README.md': 'ToolGate', 'lib/index.js': 'old' })
  const docs = commit({ 'README.en.md': 'ToolGate', 'docs/nested/说明.md': 'guide' })
  const mixed = commit({ 'README.md': 'New docs', 'package-lock.json': '{}' })
  const asset = commit({ 'docs/screenshot.svg': '<svg/>' })
  const otherRoot = commit({ 'CHANGELOG.md': 'notes' })
  assert.equal(docsOnly('push', base, docs, cwd), true)
  assert.equal(docsOnly('push', base, mixed, cwd), false)
  assert.equal(docsOnly('push', mixed, asset, cwd), false)
  assert.equal(docsOnly('push', asset, otherRoot, cwd), false)
  assert.equal(docsOnly('workflow_dispatch', base, docs, cwd), false)
  assert.equal(docsOnly('push', '0'.repeat(40), docs, cwd), false)
  assert.equal(docsOnly('push', docs, docs, cwd), false)
  git('checkout', '-qB', 'base-tip', base)
  const advancedBase = commit({ 'lib/index.js': 'new' })
  assert.equal(docsOnly('pull_request', advancedBase, docs, cwd), true)
  assert.equal(docsOnly('pull_request', advancedBase, mixed, cwd), false)
  mkdirSync(join(cwd, 'docs'), { recursive: true })
  git('mv', 'lib/index.js', 'docs/moved.md')
  git('commit', '-qm', 'move non-doc to docs')
  assert.equal(docsOnly('push', advancedBase, git('rev-parse', 'HEAD'), cwd), false)
})
