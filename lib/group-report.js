import { randomUUID } from 'node:crypto'
import { deriveSuggestions, groupFor, isDisabled, isProtectedTool, labelOf, normalizeRules, PRESET_IDS, PROTECTED_TOOLS } from './groups.js'

const CHARS_PER_TOKEN = 3.4

export function tokensOf(value) {
  try {
    return Math.max(1, Math.ceil(JSON.stringify(value).length / CHARS_PER_TOKEN))
  } catch {
    return 0
  }
}

function summarizeCatalog(catalog, directOnly) {
  let count = 0, length = 0
  if (!directOnly) for (const item of catalog) {
    if (item?.invocation?.modelInvocable === false) continue
    count++
    length += String(item?.name || '').length + String(item?.description || '').length
  }
  return { count, tokens: Math.ceil(length / CHARS_PER_TOKEN) }
}

// A host registry change replaces the schema snapshot. The settings store also
// replaces its lists on write. Never retain the agent or cache a mutable catalog.
export function createReportBuilder() {
  const cache = new WeakMap()
  return function report(input) {
    const { schemas, disabledGroups, disabledToolNames, userRules, preset, directOnly, blocked } = input
    const summary = summarizeCatalog(input.catalog, directOnly)
    const key = [disabledGroups, disabledToolNames, userRules, preset, directOnly, blocked, input.hideableNames, input.registered, summary.count, summary.tokens]
    const previous = cache.get(schemas)
    if (previous && key.every((value, i) => value === previous.key[i])) return previous.result
    const result = { ...buildGroupReport(input, summary), reportId: randomUUID() }
    cache.set(schemas, { key, result })
    return result
  }
}

export function buildGroupReport({ schemas, hideableNames, registered, blocked, catalog, disabledGroups, disabledToolNames, userRules, preset, directOnly = false },
  summary = summarizeCatalog(catalog, directOnly)) {
  const hideable = hideableNames ? new Set(hideableNames) : null
  const allowed = name => hideable ? hideable.has(name) : !blocked?.has(name)
  const exact = new Set(disabledToolNames)
  const rules = normalizeRules(userRules)
  let saved = 0
  let scoped = 0
  let removedCount = 0
  // A session-scoped report must describe that session's gate, not the global
  // one: `hidden` flags, `saved` tokens and the returned `disabled` list all
  // follow the effective gate of the agent that asked.
  const viewDisabled = disabledGroups
  const allNames = new Set()
  const groups = new Map()
  const ensure = (id, toggle = true) => {
    if (!groups.has(id)) {
      groups.set(id, {
        id, label: labelOf(id, userRules), count: 0, tokens: 0, hideableTokens: 0, saved: 0, hiddenCount: 0, toggle, tools: [],
      })
    }
    return groups.get(id)
  }
  for (const schema of schemas) {
    const group = groupFor(schema.name, rules)
    const entry = ensure(group, group !== 'core')
    const tokens = tokensOf(schema)
    entry.count += 1
    entry.tokens += tokens
    allNames.add(schema.name)
    const protectedTool = isProtectedTool(schema.name)
    const hidden = !protectedTool && (exact.has(schema.name) || isDisabled(group, viewDisabled))
    const canHide = allowed(schema.name)
    entry.tools.push({ name: schema.name, tokens, hidden, ...(!canHide ? { scoped: true } : {}) })
    if (hidden) entry.hiddenCount++
    if (!canHide) scoped++
    else if (!protectedTool) {
      entry.hideableTokens += tokens
      if (hidden) {
        entry.saved += tokens
        removedCount++
      }
    }
  }
  const catalogTokens = allNames.has('skill') ? summary.tokens : 0
  if (catalogTokens && summary.count) {
    const entry = ensure('skills')
    entry.skillCount = summary.count
    entry.tokens += catalogTokens
    if (allowed('skill')) {
      entry.hideableTokens += catalogTokens
      if (exact.has('skill') || isDisabled('skills', viewDisabled)) entry.saved += catalogTokens
    }
  }
  for (const entry of groups.values()) {
    saved += entry.saved
    // Only count the additional saving, after exact switches and scope limits.
    entry.availableTokens = entry.toggle ? entry.hideableTokens - entry.saved : 0
  }
  const list = [...groups.values()].sort((a, b) => {
    if (a.id === 'core') return 1
    if (b.id === 'core') return -1
    if (a.id.startsWith('mcp:') !== b.id.startsWith('mcp:')) return a.id.startsWith('mcp:') ? -1 : 1
    return b.tokens - a.tokens
  })
  const full = list.reduce((sum, item) => sum + item.tokens, 0)
  return {
    groups: list,
    counts: { full: schemas.length, current: schemas.length - removedCount },
    totals: { full, current: Math.max(0, full - saved), saved },
    disabled: [...viewDisabled],
    disabledTools: [...disabledToolNames],
    // Names in the exact list that no longer exist: a typo, or a plugin that
    // went away. Surfaced instead of failing silently.
    unknownTools: directOnly ? [] : disabledToolNames.filter(name => !allNames.has(name) && !registered?.has(name)),
    preset: preset,
    presets: PRESET_IDS,
    customRules: userRules || [],
    rules: rules.map(rule => ({ id: rule.id, prefixes: rule.prefixes, ...(rule.exact ? { exact: rule.exact } : {}), ...(rule.label ? { label: rule.label } : {}) })),
    suggestions: deriveSuggestions([...allNames], userRules),
    directOnly,
    protectedTools: [...PROTECTED_TOOLS],
    catalogTokens,
    scoped,
    skills: { count: allNames.has('skill') ? summary.count : 0, hidden: allNames.has('skill') && allowed('skill') &&
      (exact.has('skill') || isDisabled('skills', viewDisabled)) },
  }
}
