import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const readmes = new Set(['README.md', 'README.en.md', 'README.zh.md'])
const sha = /^[0-9a-f]{40}$/i

export function docsOnly(event, before, after, cwd = process.cwd()) {
  if (!['pull_request', 'push'].includes(event) || !sha.test(before ?? '') || !sha.test(after ?? '')) return false
  try {
    const range = before + (event === 'pull_request' ? '...' : '..') + after
    const paths = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', range, '--'], {
      cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    }).split('\0').filter(Boolean)
    return paths.length > 0 && paths.every(file => readmes.has(file)
      || (file.startsWith('docs/') && file.endsWith('.md')))
  } catch {
    return false
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { AFTER, BEFORE, GITHUB_EVENT_NAME, GITHUB_OUTPUT } = process.env
  appendFileSync(GITHUB_OUTPUT, `docs_only=${docsOnly(GITHUB_EVENT_NAME, BEFORE, AFTER)}\n`)
}
