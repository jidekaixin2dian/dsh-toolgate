import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { readFile } from './config-files.js'
import { normalizeDisabled, normalizeRule, normalizeToolList, PRESET_IDS } from './groups.js'

function decodeSettings(value) {
  const userRules = Array.isArray(value?.rules) ? value.rules.map(normalizeRule).filter(Boolean) : []
  return {
    disabledGroups: normalizeDisabled(value?.disabled, userRules),
    disabledToolNames: normalizeToolList(value?.disabledTools),
    userRules,
    preset: PRESET_IDS.includes(value?.preset) ? value.preset : 'custom',
    disabledSkills: Array.isArray(value?.disabledSkills)
      ? value.disabledSkills.filter(name => typeof name === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) : [],
    skillRules: Array.isArray(value?.skillRules) ? value.skillRules.filter(rule => rule
      && typeof rule.key === 'string' && typeof rule.identity === 'string'
      && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rule.name)
      && (rule.cwd === null || typeof rule.cwd === 'string')) : [],
  }
}

// Disk keys remain compatible with existing toolgate.json files.
function encodeSettings(settings) {
  return {
    disabled: settings.disabledGroups,
    disabledTools: settings.disabledToolNames,
    rules: settings.userRules,
    preset: settings.preset,
    disabledSkills: settings.disabledSkills,
    skillRules: settings.skillRules,
  }
}

export function createSettingsStore(home) {
  const file = path.join(home, 'toolgate.json')
  const settings = decodeSettings({})
  let lastView = structuredClone(encodeSettings(settings))
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  function save(candidate = settings) {
    const temporary = file + '.' + randomUUID() + '.tmp'
    try {
      const before = readFile(file)
      const disk = before === null ? encodeSettings(decodeSettings({})) : encodeSettings(decodeSettings(JSON.parse(before)))
      const desired = encodeSettings(candidate)
      for (const key of Object.keys(desired)) {
        // Keep independently changed fields. A full-list update from a stale
        // window must not replace a newer version of the same field.
        if (same(desired[key], lastView[key])) continue
        if (!same(disk[key], lastView[key]) && !same(disk[key], desired[key])) {
          throw new Error('同一项设置已在另一处更新，请重开 DSH 后再修改')
        }
        disk[key] = desired[key]
      }
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(temporary, JSON.stringify(disk, null, 2), { encoding: 'utf8', flag: 'wx', mode: 0o600 })
      if (readFile(file) !== before) throw new Error('另一个实例刚保存了设置，请重试')
      fs.renameSync(temporary, file)
      lastView = structuredClone(desired)
    } catch (error) {
      throw new Error('无法保存 Toolgate 设置：' + (error?.message || error))
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary)
    }
  }
  for (const source of [file, path.join(home, 'context-budget.json')]) {
    try {
      const raw = readFile(source)
      if (raw == null) continue
      const loaded = decodeSettings(JSON.parse(raw))
      if (source !== file && readFile(file) === null) save(loaded)
      Object.assign(settings, loaded)
      lastView = structuredClone(encodeSettings(settings))
      break
    } catch { /* unavailable or invalid settings retain defaults or the legacy source */ }
  }
  return {
    settings,
    save,
    commit(candidate) {
      // Readers keep the same object; failed persistence never publishes new settings.
      save(candidate)
      Object.assign(settings, candidate)
    },
  }
}
