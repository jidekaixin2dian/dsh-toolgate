import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FIXED_LABELS, groupOf, isDisabled, labelOf, matchesDisabled, normalizeDisabled,
} from '../lib/groups.js'
import { buildGroupReport, tokensOf } from '../lib/group-report.js'
import { parseServers } from '../lib/mcp-config.js'

test('MCP tool names group by server, not by a hardcoded REA id', () => {
  assert.equal(groupOf('mcp__rea__decompile'), 'mcp:rea')
  assert.equal(groupOf('mcp__github__create_issue'), 'mcp:github')
  assert.equal(groupOf('mcp__my-server__x'), 'mcp:my-server')
  assert.equal(groupOf('mcp__odd.name__x'), 'mcp:odd_name')
  assert.equal(groupOf('mcp__x'), 'mcp:other')
  assert.equal(labelOf('mcp:github'), 'MCP · github')
})

test('built-in groups and core are stable', () => {
  assert.equal(groupOf('skill'), 'skills')
  assert.equal(groupOf('mnemon_recall'), 'memory')
  assert.equal(groupOf('schedule_create'), 'schedule')
  assert.equal(groupOf('read'), 'core')
  assert.equal(labelOf('skills'), FIXED_LABELS.skills)
  assert.equal(isDisabled('core', ['core']), false)
})

test('legacy REA settings migrate to the generic server id', () => {
  assert.deepEqual(normalizeDisabled(['rea', 'mcp_other']), ['mcp:rea', 'mcp:other'])
  assert.deepEqual(normalizeDisabled(['mcp', 'skills', 'nope']), ['mcp', 'skills'])
  assert.deepEqual(normalizeDisabled(['MCP:GitHub']), ['mcp:github'])
})

test('wildcard mcp disables every MCP server, not other groups', () => {
  assert.equal(matchesDisabled('mcp__rea__x', ['mcp']), true)
  assert.equal(matchesDisabled('mcp__github__x', ['mcp']), true)
  assert.equal(matchesDisabled('skill', ['mcp']), false)
  assert.equal(isDisabled('mcp:rea', ['mcp:rea']), true)
  assert.equal(isDisabled('mcp:github', ['mcp:rea']), false)
})

test('profile patch rows parse MCP config and disabled overrides', () => {
  const sample = [
    '# dsh-toolgate:server:demo',
    '- insert:',
    '    - id: demo',
    "      name: '@deepseek-ai/dsh-mcp-client'",
    '      config:',
    '        serverName: demo',
    '        transport: stdio',
    '        command: npx',
    '        args:',
    '          - -y',
    '          - pkg',
    '        env:',
    '          TOKEN: "x"',
    '- id: demo',
    "  name: '@deepseek-ai/dsh-mcp-client'",
    '  disabled: true',
  ].join('\n')
  const rows = parseServers(sample, 'project')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, 'demo')
  assert.equal(rows[0].config.serverName, 'demo')
  assert.equal(rows[0].config.command, 'npx')
  assert.deepEqual(rows[0].config.args, ['-y', 'pkg'])
  assert.equal(rows[0].disabled, true)
})

test('legacy context-budget markers still count as managed rows', () => {
  const sample = [
    '# dsh-context-budget:server:legacy',
    '- insert:',
    '    - id: legacy',
    "      name: '@deepseek-ai/dsh-mcp-client'",
    '      config:',
    '        serverName: legacy',
    '        transport: stdio',
  ].join('\n')
  const rows = parseServers(sample, 'project')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, 'legacy')
  assert.equal(rows[0].managed, true)
})



test('budget savings count exact switches, skip protected and scope-local tools, and avoid counting overlaps twice', () => {
  const schemas = ['ego_click', 'ego_scoped', 'plugin_manager', 'tool_xyz', 'run_code'].map(name => ({ name, description: name }))
  const report = buildGroupReport({
    schemas, hideableNames: ['ego_click', 'plugin_manager', 'tool_xyz', 'run_code'], catalog: [],
    disabledGroups: ['ego'], disabledToolNames: ['ego_click', 'plugin_manager', 'tool_xyz', 'run_code'],
    userRules: [{ id: 'ego', prefixes: ['ego_'], exact: ['plugin_manager', 'run_code'] }], preset: 'custom',
  })
  assert.equal(report.totals.saved, tokensOf(schemas[0]) + tokensOf(schemas[3]))
  assert.equal(report.scoped, 1)
  assert.equal(report.groups.find(group => group.id === 'ego').tools.find(tool => tool.name === 'plugin_manager').hidden, false)
  assert.equal(report.groups.find(group => group.id === 'ego').tools.find(tool => tool.name === 'run_code').hidden, false)
})

test('a direct-only PTC catalog cannot mark indirect tool rules as invalid', () => {
  const report = buildGroupReport({
    schemas: [{ name: 'run_code' }], hideableNames: [], catalog: [],
    disabledGroups: [], disabledToolNames: ['mcp__sample__query'],
    userRules: [], preset: 'custom', directOnly: true,
  })
  assert.deepEqual(report.disabledTools, ['mcp__sample__query'])
  assert.deepEqual(report.unknownTools, [])
})
