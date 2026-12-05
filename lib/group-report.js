import { deriveSuggestions, groupFor, isDisabled, isProtectedTool, labelOf, normalizeRules, PRESET_IDS, PROTECTED_TOOLS } from './groups.js'

const CHARS_PER_TOKEN = 3.4

export function tokensOf(value) {
  try {
    return Math.max(1, Math.ceil(JSON.stringify(value).length / CHARS_PER_TOKEN))
  } catch {
    return 0
  }
}

export function buildGroupReport({ schemas, hideableNames, catalog, disabledGroups, disabledToolNames, userRules, preset, directOnly = false }) {
  const hideable = new Set(hideableNames)
  const exact = new Set(disabledToolNames)
  const rules = normalizeRules(userRules)
  let saved = 0
  let scoped = 0
  // A session-scoped report must describe that session's gate, not the global
  // one: `hidden` flags, `saved` tokens and the returned `disabled` list all
  // follow the effective gate of the agent that asked.
  const viewDisabled = disabledGroups
  const groups = new Map()
  const ensure = (id, toggle = true) => {
    if (!groups.has(id)) {
      groups.set(id, {
        id, label: labelOf(id, userRules), count: 0, tokens: 0, hideableTokens: 0, toggle, tools: [],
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
    // Per-tool rows feed the "one button per tool" list; cap keeps the status
    // payload small when a plugin registers dozens of tools.
    const hidden = !isProtectedTool(schema.name) && (exact.has(schema.name) || isDisabled(group, viewDisabled))
    const canHide = hideable.has(schema.name)
    if (entry.tools.length < 80) {
      entry.tools.push({ name: schema.name, tokens, hidden })
    }
    if (!canHide) scoped++
    else if (!isProtectedTool(schema.name)) {
      entry.hideableTokens += tokens
      if (hidden) saved += tokens
    }
  }
  let catalogTokens = 0
  if (catalog.length > 0 && !directOnly) {
    const entry = ensure('skills')
    entry.skillCount = catalog.length
    const catalogBytes = catalog.reduce((sum, item) => {
      return sum + String(item?.name || '').length + String(item?.description || '').length
    }, 0)
    catalogTokens = Math.ceil(catalogBytes / CHARS_PER_TOKEN)
    // `skill` schema itself is already counted above; add catalog text.
    entry.tokens += catalogTokens
    if (hideable.has('skill')) {
      entry.hideableTokens += catalogTokens
      if (exact.has('skill') || isDisabled('skills', viewDisabled)) saved += catalogTokens
    }
  }
  const list = [...groups.values()].sort((a, b) => {
    if (a.id === 'core') return 1
    if (b.id === 'core') return -1
    if (a.id.startsWith('mcp:') !== b.id.startsWith('mcp:')) return a.id.startsWith('mcp:') ? -1 : 1
    return b.tokens - a.tokens
  })
  const full = list.reduce((sum, item) => sum + item.tokens, 0)
  const allNames = new Set(schemas.map(schema => schema.name))
  return {
    groups: list,
    totals: { full, current: Math.max(0, full - saved), saved },
    disabled: [...viewDisabled],
    disabledTools: [...disabledToolNames],
    // Names in the exact list that no longer exist: a typo, or a plugin that
    // went away. Surfaced instead of failing silently.
    unknownTools: directOnly ? [] : disabledToolNames.filter(name => !allNames.has(name)),
    preset: preset,
    presets: PRESET_IDS,
    rules: rules.map(rule => ({ id: rule.id, prefixes: rule.prefixes, ...(rule.exact ? { exact: rule.exact } : {}), ...(rule.label ? { label: rule.label } : {}) })),
    suggestions: deriveSuggestions(schemas.map(schema => schema.name), userRules),
    directOnly,
    protectedTools: [...PROTECTED_TOOLS],
    catalogTokens,
    scoped,
    skills: { count: catalog.length },
  }
}
