// dsh-toolgate — settings page (web bundle, ModuleLoader CJS format).
// Talks to the host half over the exact same-origin route; never touches files.
// DSH concatenates classic bundles; every registration needs its own scope.
;(() => {
const factory = (require) => {
  const module = { exports: {} }
  const exports = module.exports
  Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
  const React = require('react')

  const h = React.createElement
  const CSS = `
    .cb-section {
      --tg-line: var(--dsw-alias-border-l2,color-mix(in srgb,currentColor 15%,transparent));
      --tg-soft: color-mix(in srgb,currentColor 4%,transparent);
      --tg-mute: color-mix(in srgb,currentColor 72%,transparent);
      --tg-ink: color-mix(in srgb,#168b86 54%,currentColor);
      --tg-tint: color-mix(in srgb,#249995 10%,transparent);
      --tg-alert: color-mix(in srgb,#dd6e20 60%,currentColor);
      --tg-red: color-mix(in srgb,#d54343 70%,currentColor);
      font:13px/1.55 system-ui,"Microsoft YaHei UI",sans-serif;
      font-variant-numeric:tabular-nums;
      container:toolgate / inline-size;
      width:100%;min-width:0;max-width:940px;margin:0 auto;overflow-wrap:anywhere;
    }
    .cb-section * {box-sizing:border-box}
    .cb-section :is(button,input,select,textarea) {color:inherit;font:inherit;min-width:0;margin:0}
    .cb-section button {cursor:pointer}
    .cb-section button:disabled {cursor:default;opacity:.48}
    .cb-section :is(button,a,input,select,textarea):focus-visible {outline:2px solid var(--tg-ink);outline-offset:2px}
    .cb-section :is(h2,h3,p) {margin:0}
    .cb-section h2 {font-size:16px;font-weight:650;line-height:1.5}
    .cb-section h3 {font-size:14px;font-weight:620}
    .cb-section svg {display:block;flex:none;width:16px;height:16px}
    .cb-section .cb-project,.cb-title,.cb-budget-scope,.cb-row,.cb-tool-row,.cb-heading,.cb-item-head,.cb-metrics,.cb-form-foot {
      display:flex;align-items:center;gap:10px;min-width:0
    }
    .cb-project,.cb-heading,.cb-metrics,.cb-form-foot {justify-content:space-between;flex-wrap:wrap}
    .cb-project {padding:4px 0 14px}
    .cb-project .cb-brand {display:flex;gap:9px;align-items:center;white-space:nowrap}
    .cb-brand svg {width:26px;height:26px;color:var(--tg-ink)}
    .cb-brand b {font-size:17px;font-weight:680;letter-spacing:-.3px}
    .cb-project-links,.cb-presets,.cb-item-actions,.cb-row-actions,.cb-actions,.cb-choice {display:flex;flex-wrap:wrap;align-items:center;gap:6px}
    .cb-section .cb-project-link {display:inline-flex;align-items:center;gap:5px;color:inherit;opacity:.78;text-decoration:none;font-size:12px;padding:4px 5px;border-radius:5px}
    .cb-section .cb-project-link:hover {opacity:1;background:var(--tg-soft)}
    .cb-wrap {display:flex;flex-direction:column;gap:14px;min-width:0}
    .cb-wrap .cb-title {flex-wrap:wrap;gap:5px 10px}
    .cb-tabs {display:flex;gap:22px;border-bottom:1px solid var(--tg-line)}
    .cb-section .cb-tab {background:none;border:0;border-bottom:2px solid transparent;display:flex;align-items:center;gap:7px;padding:5px 2px 10px;color:var(--tg-mute);white-space:nowrap}
    .cb-section .cb-tab.active {border-color:var(--tg-ink);color:var(--tg-ink);font-weight:650}
    .cb-section .cb-tab:hover {color:inherit}
    .cb-section .cb-btn,.cb-section .cb-input,.cb-section .cb-search,.cb-section .cb-filter {
      border:1px solid var(--tg-line);border-radius:7px;background:transparent;font-size:12px;
      padding:5px 10px;line-height:1.55;min-height:31px;transition:background .14s,border-color .14s
    }
    .cb-section .cb-btn {display:inline-flex;gap:5px;justify-content:center;align-items:center;white-space:nowrap}
    .cb-section .cb-btn:not(:disabled):hover {background:var(--tg-soft);border-color:var(--tg-mute)}
    .cb-section .cb-btn.primary {background:#176965;color:white;border-color:#176965;font-weight:560}
    .cb-section .cb-btn.primary:not(:disabled):hover {background:#125650}
    .cb-section .cb-btn.ghost {border-color:transparent;color:var(--tg-ink)}
    .cb-section .cb-btn.danger:not(:disabled) {color:var(--tg-red)}
    .cb-section .cb-btn[aria-pressed=true],.cb-section .cb-btn.selected {background:var(--tg-tint);color:var(--tg-ink);border-color:var(--tg-ink);font-weight:600}
    .cb-section .cb-input,.cb-section .cb-search {width:100%;padding:6px 9px}
    .cb-section select option {color:CanvasText;background:Canvas}
    .cb-section textarea.cb-input {min-height:72px;resize:vertical;font-family:ui-monospace,Consolas,monospace}
    .cb-section input[type=checkbox] {accent-color:#176965;width:15px;height:15px;flex-shrink:0}
    .cb-section input::placeholder,.cb-section textarea::placeholder {color:var(--tg-mute)}
    .cb-section .cb-search {padding-left:32px}
    .cb-searchbox {position:relative;min-width:0;flex:1 1 165px}
    .cb-searchbox svg {position:absolute;left:10px;top:50%;transform:translateY(-50%);opacity:.65;pointer-events:none}
    .cb-toolbar {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .cb-section .cb-filter {max-width:100%;padding:6px 8px}
    .cb-sub,.cb-note,.cb-row-meta,.cb-item-meta,.cb-tool-meta,.cb-empty,.cb-caption {color:var(--tg-mute);font-size:12px}
    .cb-row-meta,.cb-item-meta {overflow-wrap:anywhere;margin-top:2px}
    .cb-item-meta code,.cb-row-meta code {font:11px/1.6 ui-monospace,Consolas,monospace}
    .cb-section .cb-warn {color:var(--tg-alert)}
    .cb-section .cb-ink {color:var(--tg-ink)}
    .cb-section .cb-more {border:none;background:none;padding:0 4px;color:var(--tg-ink)}
    .cb-section .cb-more:hover {text-decoration:underline}
    .cb-budget-scope {flex-wrap:wrap;gap:8px}
    .cb-budget-scope label {flex:1;display:flex;min-width:160px;align-items:center;gap:10px;white-space:nowrap;font-weight:550}
    .cb-budget-scope select {flex:1;font-weight:400}
    .cb-scope-wrap {display:grid;gap:6px}
    .cb-section .cb-meter {
      border:1px solid var(--tg-line);border-radius:12px;padding:15px 17px;
      background:linear-gradient(115deg,var(--tg-tint),transparent 80%);display:grid;gap:11px
    }
    .cb-metrics {align-items:flex-end}
    .cb-number {font-size:30px;letter-spacing:-.8px;font-weight:660;line-height:1.25}
    .cb-units {font-size:12px;margin-left:5px;color:var(--tg-mute);white-space:nowrap}
    .cb-saved {text-align:right}
    .cb-saved strong {display:block;font-size:18px;line-height:1.5;color:var(--tg-ink)}
    .cb-section .cb-track {display:flex;border-radius:4px;height:7px;background:var(--tg-soft);overflow:hidden}
    .cb-track i {display:block;flex-shrink:0;background:var(--tg-ink)}
    .cb-track .cb-gain {background:repeating-linear-gradient(120deg,transparent 0px 3px,#55a49b 3px 5px)}
    .cb-summary {font-size:12px;display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;color:var(--tg-mute)}
    .cb-quick {display:flex;justify-content:space-between;align-items:center;gap:7px;flex-wrap:wrap}
    .cb-planner,.cb-form {border:1px solid var(--tg-line);border-radius:10px;padding:14px;display:grid;gap:10px}
    .cb-plan-list {max-height:244px;overflow:auto;overscroll-behavior:contain}
    .cb-plan-list label {display:flex;align-items:center;gap:9px;padding:7px 3px;cursor:pointer}
    .cb-plan-list label:hover {background:var(--tg-soft)}
    .cb-plan-list span:first-of-type {flex:1}
    .cb-plan-target {display:flex;align-items:center;gap:7px;font-size:12px}
    .cb-plan-target input.cb-input {width:105px}
    .cb-msg {padding:9px 12px;border-radius:8px;font-size:12px;background:var(--tg-tint);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .cb-msg.err {background:color-mix(in srgb,#d54343 9%,transparent);color:var(--tg-red)}
    .cb-suggestions {display:grid;gap:7px;padding:9px 12px;background:var(--tg-soft);border-radius:8px}
    .cb-groups {display:grid;min-width:0}
    .cb-group,.cb-list>.cb-row,.cb-item {border-bottom:1px solid var(--tg-line)}
    .cb-row {padding:12px 1px}
    .cb-row-main {flex:1;min-width:0}
    .cb-row-name,.cb-item-name {font-weight:600;overflow-wrap:anywhere}
    .cb-row-actions,.cb-item-actions {justify-content:flex-end}
    .cb-group .cb-row {gap:12px}
    .cb-group .cb-row .cb-row-name {display:flex;align-items:center;flex-wrap:wrap;gap:6px}
    .cb-row-mark {width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:var(--tg-soft);color:var(--tg-mute);flex:none}
    .cb-group[data-off=false] .cb-row-mark {color:var(--tg-ink);background:var(--tg-tint)}
    .cb-pill,.cb-chip {display:inline-flex;align-items:center;font-size:11px;color:var(--tg-mute);background:var(--tg-soft);border-radius:5px;padding:2px 6px;white-space:nowrap;font-weight:500}
    .cb-pill.on,.cb-chip.on {background:var(--tg-tint);color:var(--tg-ink)}
    .cb-tools {margin:0 0 9px 44px;padding:2px 10px;background:var(--tg-soft);border-radius:8px}
    .cb-tool-row {font-size:12px;padding:7px 0;gap:8px}
    .cb-tool-row+.cb-tool-row {border-top:1px solid var(--tg-line)}
    .cb-tool-name {flex:1;min-width:0;font:12px/1.55 ui-monospace,Consolas,monospace;overflow-wrap:anywhere}
    .cb-tool-meta {white-space:nowrap}
    .cb-tools .cb-btn {padding:4px 8px;min-height:28px}
    .cb-empty {padding:24px 8px;text-align:center}
    .cb-form {grid-template-columns:repeat(2,minmax(0,1fr));background:var(--tg-soft)}
    .cb-form h3,.cb-form .full {grid-column:1/-1}
    .cb-form label {display:grid;gap:4px;font-size:12px;min-width:0}
    .cb-form label input[type=checkbox] {vertical-align:middle}
    .cb-section .cb-custom>summary {font-size:13px;font-weight:600;color:inherit}
    .cb-custom>.cb-wrap {margin-top:10px}
    .cb-section details summary {font-size:12px;cursor:pointer;color:var(--tg-mute)}
    .cb-item {padding:12px 1px;display:grid;gap:5px}
    .cb-item-head {flex-wrap:wrap;gap:8px}
    .cb-item-name {font:600 13px/1.6 ui-monospace,Consolas,monospace}
    .cb-list {display:grid;min-width:0}
    .cb-list .cb-row {align-items:flex-start}
    .cb-list .cb-row-actions {align-self:center}
    @container toolgate (max-width:540px) {
      .cb-group .cb-row {gap:7px}
      .cb-budget-scope label {flex-basis:100%}
      .cb-budget-scope {justify-content:space-between}
      .cb-scope-wrap:has(.cb-budget-scope label+button:last-child) .cb-budget-scope label {flex-basis:180px}
      .cb-row-mark {display:none}
      .cb-tools {margin-left:0}
      .cb-section .cb-meter {padding:12px}
      .cb-number {font-size:25px}
      .cb-saved strong {font-size:16px}
      .cb-project-links {gap:2px}
      .cb-section .cb-project-link {font-size:11px;padding:4px}
      .cb-group .cb-row-actions {gap:4px}
      .cb-section .cb-btn {padding:6px 8px}
      .cb-tabs {gap:16px}
      .cb-toolbar .cb-searchbox {flex-basis:100%}
      .cb-form {grid-template-columns:1fr}
      .cb-list .cb-row {display:grid;gap:6px}
      .cb-list .cb-row-actions {justify-content:flex-start}
      .cb-tool-row {flex-wrap:wrap;gap:5px}
      .cb-tool-name {flex-basis:50%}
      .cb-quick {gap:9px}
      .cb-plan-target {flex-wrap:wrap}
    }
    @container toolgate (max-width:350px) {
      .cb-tabs {gap:10px}
      .cb-section .cb-tab svg {display:none}
      .cb-section .cb-brand b {font-size:15px}
      .cb-project-links svg {display:none}
      .cb-metrics {align-items:flex-start}
      .cb-saved {text-align:left}
      .cb-budget-scope label {flex-basis:100%}
      .cb-row-actions {max-width:47%}
      .cb-list .cb-row-actions {max-width:none}
    }
    @media (prefers-reduced-motion:reduce) { .cb-section * {transition:none!important} }
  `

  const paths = {
    gate: 'M3 4h7v16H3zM14 4h7v16h-7zM7 9v6m10-6v6',
    budget: 'M3 18h18M5 14V8m5 6V4m5 10v-4m5 4V6',
    mcp: 'M4 3h16v7H4zM4 14h16v7H4zM7 6.5h1M7 17.5h1',
    skills: 'M3 5q4-2 9 1 5-3 9-1v14q-4-2-9 1-5-3-9-1zM12 6v14',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6',
    core: 'M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6zM9 12l2 2 4-4',
    group: 'M3 4h7v6H3zm11 0h7v6h-7zM3 14h7v6H3zm11 0h7v6h-7z',
    computer: 'M3 4h18v13H3zM8 21h8m-4-4v4',
    web: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3c-5 4-5 14 0 18 5-4 5-14 0-18',
    goals: 'M20 12a8 8 0 1 1-8-8M16 12a4 4 0 1 1-4-4m0 4 9-9m-4 0v4h4',
    agents: 'M9 4h6v5H9zm3 5v4m-7 3v-3h14v3M2 16h6v5H2zm14 0h6v5h-6z',
    schedule: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 15h2m4 0h2',
    plan: 'M4 6h9m4 0h3M4 12h3m4 0h9M4 18h9m4 0h3M13 4v4M7 10v4m6 2v4',
    undo: 'M8 5l-5 5 5 5M3 10h11a6 6 0 0 1 6 6v3',
    refresh: 'M20 10A8 8 0 1 0 19 16M20 4v6h-6',
  }
  const icon = id => h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: paths[id] || id }))
  const button = (label, onClick, props = {}, symbol) => h('button', {
    type: 'button', className: 'cb-btn', onClick, ...props,
  }, symbol ? icon(symbol) : null, label)
  const search = (label, value, update) => h('div', { className: 'cb-searchbox' }, icon('search'),
    h('input', { type: 'search', className: 'cb-search', placeholder: label, 'aria-label': label, value, onChange: e => update(e.target.value) }))
  function filter(label, value, update, options) {
    return h('select', { className: 'cb-filter', 'aria-label': label, value, onChange: e => update(e.target.value) },
      options.map(([id, text]) => h('option', { key: id, value: id }, text)))
  }
  const matches = (value, query) => query.toLowerCase().trim().split(/\s+/).every(part => value.toLowerCase().includes(part))
  function sessionOption(row, titles) {
    const name = titles?.[row.id]?.title || titles?.[row.id]?.displayTitle || row.label
    const folder = row.cwd?.split(/[\\/]/).filter(Boolean).at(-1)
    const suffix = row.label !== name ? ' · ' + row.id.slice(-6) : ''
    return h('option', { key: row.id, value: row.id, title: [name, row.cwd, row.id].filter(Boolean).join(' · ') },
      name + (folder ? ' · ' + folder : '') + suffix)
  }

  function ensureCss() {
    if (typeof document === 'undefined') return
    const existing = document.querySelector('style[data-plugin-css="dsh-toolgate"]')
    if (existing) { existing.textContent = CSS; return }
    const tag = document.createElement('style')
    tag.dataset.plugin = 'dsh-toolgate'
    tag.dataset.pluginCss = 'dsh-toolgate'
    tag.textContent = CSS
    document.head.appendChild(tag)
  }

  function api(op, args) {
    return fetch('/dsh-toolgate/api', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-dsh-plugin': 'dsh-toolgate' },
      body: JSON.stringify({ op, args: args || {} }),
    }).then(r => r.json()).catch(e => ({ ok: false, error: String((e && e.message) || e) }))
  }

  const numbers = new Intl.NumberFormat('zh-CN')
  const fmt = n => numbers.format(Math.round(Number(n) || 0))

  // `Page` is defined before `apply(ctx)` runs; the plugin context is only
  // available there, so keep a module-local handle instead of closing over
  // the apply parameter (which is undefined at render time).
  let pageCtx = null

  // DSH 0.4 no longer provides a browser timer service. React owns cleanup.
  function safeInterval(fn, ms) {
    const id = setInterval(fn, ms)
    return () => clearInterval(id)
  }
  function safeTimeout(fn, ms) {
    const id = setTimeout(fn, ms)
    return () => clearTimeout(id)
  }

  class PageBoundary extends React.Component {
    constructor(props) {
      super(props)
      this.state = { error: null }
    }
    static getDerivedStateFromError(error) {
      return { error }
    }
    componentDidCatch(error, info) {
      console.error('[dsh-toolgate] settings page crashed', error, info)
    }
    render() {
      if (this.state.error) {
        return React.createElement('div', { className: 'cb-wrap' },
          React.createElement('div', { className: 'cb-title' }, React.createElement('h2', null, '工具闸门')),
          React.createElement('div', { className: 'cb-msg err' },
            '页面加载失败：' + String((this.state.error && this.state.error.message) || this.state.error)))
      }
      return this.props.children
    }
  }

  function emptyMcpForm() {
    return {
      serverName: '', transport: 'stdio', level: 'project', url: '', command: '', args: '',
      env: '', headers: '', toolCallTimeoutMs: '',
    }
  }

  function rowToForm(row) {
    const c = row.config || {}
    return {
      serverName: c.serverName || row.id || '',
      transport: c.transport || 'stdio',
      level: row.level || 'project',
      originalTransport: c.transport || 'stdio', masked: row.masked || [],
      url: c.url || '',
      command: c.command || '',
      args: Array.isArray(c.args) ? c.args.join('\n') : '',
      env: '', headers: '', replaceEnv: false, replaceHeaders: false,
      envKeys: row.envKeys || [], headerKeys: row.headerKeys || [],
      toolCallTimeoutMs: c.toolCallTimeoutMs ? String(c.toolCallTimeoutMs) : '',
    }
  }

  function McpPanel() {
    const [state, setState] = React.useState({ loading: true, rows: [], paths: null, error: null })
    const [form, setForm] = React.useState(null)
    const [editing, setEditing] = React.useState(null)
    const [busy, setBusy] = React.useState(false)
    const [msg, setMsg] = React.useState(null)

    const [q, setQ] = React.useState('')
    const [view, setView] = React.useState('all')
    const refresh = () => {
      setBusy(true)
      setMsg(null)
      api('mcp-list').then(res => {
        setBusy(false)
        if (res && res.ok) setState({ loading: false, version: res.version, rows: res.rows || [], paths: res.paths || null, error: null })
        else setState({ loading: false, rows: [], paths: null, error: (res && res.error) || '加载失败' })
      })
    }
    React.useEffect(() => { refresh() }, [])
    React.useEffect(() => {
      if (msg?.kind !== 'ok') return
      return safeTimeout(() => setMsg(null), 3500)
    }, [msg])

    const run = (op, args, okText) => {
      setBusy(true)
      setMsg(null)
      return api(op, { ...args, version: state.version }).then(res => {
        if (res && res.ok) {
          setState({ loading: false, version: res.version, rows: res.rows || [], paths: res.paths || state.paths, error: null })
          setMsg({ kind: 'ok', text: okText })
          return res
        }
        setMsg({ kind: 'err', text: (res && res.error) || '操作失败' })
        return res
      }).then(res => { setBusy(false); return res })
    }

    const save = () => {
      if (!form) return
      if (!form.serverName.trim()) return setMsg({ kind: 'err', text: '请填写服务器名称' })
      const row = Object.assign({}, form, {
        toolCallTimeoutMs: form.toolCallTimeoutMs.trim(),
        ...(editing ? { id: editing } : {}),
      })
      if (editing && form.transport === form.originalTransport) {
        if (!form.replaceEnv) delete row.env
        if (!form.replaceHeaders) delete row.headers
        if (form.masked.includes('args') && !form.replaceArgs) delete row.args
        if (form.masked.includes('url') && !form.replaceUrl) delete row.url
      }
      if (editing && form.transport !== form.originalTransport &&
          !confirm('更换传输方式会移除原类型的参数和认证配置。确认保存？')) return
      const op = editing ? 'mcp-edit' : 'mcp-add'
      run(op, { row }, editing ? '配置已保存' : '已添加服务器').then(res => {
        if (res && res.ok) { setQ(''); setView('all'); setForm(null); setEditing(null) }
      })
    }

    const toggle = (row) => run('mcp-enabled', { id: row.id, enabled: !!row.disabled }, row.disabled ? '已启用' : '已停用')
    const remove = (row) => {
      if (!confirm('删除 MCP 服务器 ' + row.id + ' 及其覆盖项？其他配置会保留，原文件会备份。')) return
      run('mcp-remove', { id: row.id }, '已删除').then(res => { if (res && res.ok) { setForm(null); setEditing(null) } })
    }

    const set = (key) => (e) => setForm(Object.assign({}, form, { [key]: e.target.value }))
    const field = (label, key, full) => React.createElement('label', { className: full ? 'full' : '' },
      label,
      React.createElement('input', { className: 'cb-input', value: form[key] || '', onChange: set(key) }))

    const rows = state.rows.filter(row =>
      (view === 'all' || (view === 'off' ? row.disabled : view === 'readonly' ? !row.editable : !row.disabled)) &&
      matches([row.id, row.config?.serverName, row.config?.transport, row.level].join(' '), q))
    function privateField(key, flag, label, hint, keys) {
      const locked = editing && form.originalTransport === form.transport && (keys || form.masked.includes(key))
      return h(React.Fragment, { key },
        locked ? h('label', { className: 'full' }, h('span', null,
          h('input', { type: 'checkbox', checked: !!form[flag], onChange: e => setForm({ ...form, [flag]: e.target.checked }) }),
          (keys && !keys.length ? ' 设置' : ' 替换') + label,
          keys?.length ? h('span', { className: 'cb-sub' }, ' · ' + keys.join(', ')) : null)) : null,
        locked && !form[flag] ? null : h('label', { className: 'full' }, label + '（' + hint + '）',
          h(key === 'url' ? 'input' : 'textarea', { className: 'cb-input', value: form[key], onChange: set(key), autoComplete: 'off', spellCheck: false })))
    }
    return h('div', { className: 'cb-wrap' },
      h('div', { className: 'cb-heading' },
        h('h2', null, 'MCP 服务器'),
        h('div', { className: 'cb-actions' },
          button('刷新', refresh, { disabled: busy || !!form, className: 'cb-btn ghost' }, 'refresh'),
          button('新增服务器', () => { setEditing(null); setForm(emptyMcpForm()) },
            { className: 'cb-btn primary', disabled: busy || !!form || !!state.error }))),
      msg ? h('div', { className: 'cb-msg ' + msg.kind, role: 'status' }, msg.text) : null,
      state.error ? h('div', { className: 'cb-msg err', role: 'alert' }, state.error) : null,
      state.paths ? h('details', null, h('summary', null, '配置位置与备份'),
        h('p', { className: 'cb-row-meta' }, '当前配置 · ' + state.paths.project),
        h('p', { className: 'cb-row-meta' }, '全局配置 · ' + state.paths.global),
        h('p', { className: 'cb-note' }, '修改前自动备份。服务是否热重载由宿主决定。')) : null,
      form ? h('div', { className: 'cb-form' },
        h('h3', null, editing ? '编辑 ' + editing : '新增服务器'),
        field('服务器名称', 'serverName'),
        h('label', null, '传输方式', h('select', { className: 'cb-input', value: form.transport, onChange: set('transport') },
          h('option', { value: 'stdio' }, '本地命令 · stdio'),
          h('option', { value: 'streamable-http' }, '远程服务 · streamable-http'))),
        h('label', null, '写入位置', h('select', { className: 'cb-input', disabled: !!editing, value: form.level, onChange: set('level') },
          h('option', { value: 'project' }, '当前配置'),
          h('option', { value: 'global' }, '全局配置'))),
        field('调用超时（毫秒，留空使用默认值）', 'toolCallTimeoutMs'),
        form.transport === 'stdio' ? field('启动命令', 'command', true) : null,
        editing ? h('p', { className: 'full cb-note' }, form.transport === form.originalTransport
          ? '未勾选的项目保留原值。勾选后留空会清除对应的可选配置。'
          : '更换传输方式会移除旧参数和认证配置。') : null,
        form.transport === 'streamable-http' ? h(React.Fragment, null,
          privateField('url', 'replaceUrl', '服务地址', 'HTTP 或 HTTPS'),
          privateField('headers', 'replaceHeaders', '请求头', '每行 KEY=VALUE', form.headerKeys))
          : h(React.Fragment, null,
            privateField('args', 'replaceArgs', '启动参数', '每行一个'),
            privateField('env', 'replaceEnv', '环境变量', '每行 KEY=VALUE', form.envKeys)),
        h('div', { className: 'full cb-item-actions' },
          button('取消', () => { setForm(null); setEditing(null) }, { disabled: busy }),
          button('保存', save, { className: 'cb-btn primary', disabled: busy }))) : null,
      h('div', { className: 'cb-toolbar' },
        search('搜索服务器名、传输方式或配置来源', q, setQ),
        filter('服务器状态', view, setView, [['all', '全部服务器'], ['on', '已启用'], ['off', '已停用'], ['readonly', '只读来源']])),
      h('div', { className: 'cb-list' },
        state.loading ? h('div', { className: 'cb-sub' }, '加载中…') : null,
        !rows.length && !state.loading && !state.error ? h('p', { className: 'cb-empty' }, state.rows.length
          ? '没有符合条件的服务器' : '还没有 MCP 服务器。可添加本地命令或 HTTP 服务。') : null,
        rows.map((row, i) => {
          const c = row.config || {}
          const locked = busy || !row.editable || !!form
          return h('div', { className: 'cb-item', key: row.id + ':' + i },
            h('div', { className: 'cb-heading' },
              h('div', { className: 'cb-item-head' },
                h('span', { className: 'cb-item-name' }, c.serverName || row.id),
                h('span', { className: 'cb-chip ' + (row.disabled ? 'off' : 'on') }, row.disabled ? '已停用' : '启用中')),
              h('div', { className: 'cb-item-actions' },
                button('编辑', () => { setEditing(row.id); setForm(rowToForm(row)) }, { disabled: locked }),
                button(row.disabled ? '启用' : '停用', () => toggle(row), { disabled: locked }),
                button('删除', () => remove(row), { className: 'cb-btn danger', disabled: locked }))),
            h('p', { className: 'cb-item-meta' }, [c.transport || '未知传输方式',
              ({ project: '当前配置', global: '全局配置', bundle: '宿主内置' })[row.level],
              row.id !== c.serverName ? row.id : '', (row.masked || []).length ? '部分参数已隐藏' : ''].filter(Boolean).join(' · ')),
            row.reason ? h('p', { className: 'cb-note' }, row.reason) : null)
        })))
  }

  function SkillDescription({ text }) {
    const [open, setOpen] = React.useState(false)
    const long = text.length > 110
    const summary = long && !open ? text.slice(0, 105).replace(/\s+\S{0,16}$/, '') + '…' : text
    return h('div', { className: 'cb-row-meta' }, summary,
      long ? h('button', { className: 'cb-more', type: 'button', 'aria-expanded': open, onClick: () => setOpen(!open) }, open ? '收起' : '展开') : null)
  }

  function SkillPanel({ initialSession, sessionTitles }) {
    const [state, setState] = React.useState({ loading: true, skills: [], sessions: [], complete: true, error: null })
    const [sessionId, setSessionId] = React.useState(initialSession || '')
    const [q, setQ] = React.useState('')
    const [busy, setBusy] = React.useState(null)
    const [view, setView] = React.useState('all')
    const [reload, setReload] = React.useState(0)
    const [limit, setLimit] = React.useState(40)
    const [msg, setMsg] = React.useState(null)
    const [form, setForm] = React.useState(null)
    const ingest = res => setState(Object.assign({}, res, { loading: false, error: null }))
    React.useEffect(() => {
      let cancelled = false
      setForm(null)
      setLimit(40)
      setMsg(null)
      setState(previous => ({ ...previous, loading: true, skills: [], error: null }))
      api('skills-list', { sessionId }).then(res => {
        if (cancelled) return
        if (res && res.ok) ingest(res)
        else setState(previous => Object.assign({}, previous, { loading: false, skills: [], complete: false, error: (res && res.error) || '加载失败' }))
      })
      return () => { cancelled = true }
    }, [sessionId, reload])
    React.useEffect(() => {
      if (msg?.kind !== 'ok') return
      return safeTimeout(() => setMsg(null), 3500)
    }, [msg])
    const toggle = (skill) => {
      setBusy(skill.name)
      api('skill-toggle', { sessionId, name: skill.name, provider: skill.provider, path: skill.path, source: skill.source, enabled: skill.disabled }).then(res => {
        if (res && res.ok) {
          ingest(res)
          setMsg({ kind: 'ok', text: skill.disabled ? '已启用' : '已停用' })
        } else setMsg({ kind: 'err', text: (res && res.error) || '操作失败' })
      }).then(() => setBusy(null))
    }
    const create = () => {
      if (!form) return
      setBusy('__create__')
      api('skill-create', Object.assign({}, form, { sessionId })).then(res => {
        if (res && res.ok) {
          ingest(res)
          setQ(''); setView('all')
          setMsg({ kind: 'ok', text: res.skills.some(s => s.path === res.created.path) ? '已创建 Skill' :
            '文件已创建，当前目录未载入它。请选择对应会话并刷新，或检查同名 Skill。' })
          setForm(null)
        } else setMsg({ kind: 'err', text: (res && res.error) || '创建失败' })
      }).then(() => setBusy(null))
    }
    const remove = (skill) => {
      if (!confirm('删除 Skill ' + skill.name + '？会移动到 .trash，不会硬删除。')) return
      setBusy(skill.name)
      api('skill-delete', { sessionId, name: skill.name, provider: skill.provider, path: skill.path, source: skill.source }).then(res => {
        if (res && res.ok) {
          ingest(res)
          setMsg({ kind: 'ok', text: '已移到 .trash' })
        } else setMsg({ kind: 'err', text: (res && res.error) || '删除失败' })
      }).then(() => setBusy(null))
    }
    const rows = state.skills.filter(s =>
      (view === 'all' || (view === 'off' ? s.disabled : view === 'project' ? s.scope === 'project' : !s.disabled)) &&
      matches([s.name, s.description, s.source, s.provider, s.path].join(' '), q))
    const waiting = !!busy || state.loading
    const update = setter => value => { setter(value); setLimit(40) }
    return h('div', { className: 'cb-wrap' },
      h('div', { className: 'cb-heading' },
        h('h2', null, 'Skills'),
        h('div', { className: 'cb-actions' },
          button('刷新', () => setReload(reload + 1), { disabled: waiting || !!form, className: 'cb-btn ghost' }, 'refresh'),
          button('新建 Skill', () => setForm({ name: '', description: '', body: '', scope: 'user' }),
            { className: 'cb-btn primary', disabled: waiting || !!form || !!state.error }))),
      msg ? h('div', { className: 'cb-msg ' + msg.kind, role: 'status' }, msg.text) : null,
      state.error ? h('div', { className: 'cb-msg err', role: 'alert' }, state.error) : null,
      h('div', { className: 'cb-scope-wrap' },
        h('div', { className: 'cb-budget-scope' },
          h('label', null, 'Skill 工作区 ', h('select', { className: 'cb-input', disabled: waiting || !!form, value: sessionId,
            onChange: e => { setSessionId(e.target.value); setView('all'); setQ('') } },
            h('option', { value: '' }, '启动工作区 / 用户 Skill'),
            state.sessions.map(row => sessionOption(row, sessionTitles))))),
        !sessionId && !state.loading ? h('p', { className: 'cb-note' }, '本地 Skill 可能仅在会话内加载。选择对应会话可查看它的完整目录。') : null,
        !state.loading ? h('details', null, h('summary', null, '工作区与用户目录'),
          h('p', { className: 'cb-row-meta' }, state.workspace || '未选择项目'),
          h('p', { className: 'cb-row-meta' }, state.userRoot)) : null),
      form ? React.createElement('div', { className: 'cb-form' },
        React.createElement('h3', null, '新建 Skill'),
        React.createElement('label', null, '名称（小写字母、数字、短横线）', React.createElement('input', { className: 'cb-input', value: form.name, onChange: e => setForm(Object.assign({}, form, { name: e.target.value })) })),
        React.createElement('label', null, '保存位置', React.createElement('select', { className: 'cb-input', value: form.scope, onChange: e => setForm(Object.assign({}, form, { scope: e.target.value })) },
          React.createElement('option', { value: 'user' }, '用户 DSH_HOME/skills'),
          React.createElement('option', { value: 'project', disabled: !state.workspace }, '所选项目 .dsh/skills'))),
        React.createElement('label', { className: 'full' }, '用途说明', React.createElement('input', { className: 'cb-input', value: form.description, onChange: e => setForm(Object.assign({}, form, { description: e.target.value })) })),
        React.createElement('label', { className: 'full' }, '指令正文', React.createElement('textarea', { className: 'cb-input', value: form.body, onChange: e => setForm(Object.assign({}, form, { body: e.target.value })) })),
        React.createElement('div', { className: 'full cb-item-actions' },
          React.createElement('button', { className: 'cb-btn primary', disabled: busy, onClick: create }, '创建'),
          React.createElement('button', { className: 'cb-btn', disabled: busy, onClick: () => setForm(null) }, '取消'))) : null,
      h('div', { className: 'cb-toolbar' },
        search('搜索名称、描述或来源', q, update(setQ)),
        filter('Skill 状态', view, update(setView), [['all', '全部 Skill'], ['on', '已启用'], ['off', '已停用'], ['project', '仅项目']])),
      h('div', { className: 'cb-list' },
        h('p', { className: 'cb-caption', role: 'status' }, state.loading ? '加载中…' :
          rows.length + ' / ' + state.skills.length + ' 个 Skill' + (state.complete ? '' : ' · 部分来源未加载')),
        !state.loading && !state.error && !rows.length ? h('p', { className: 'cb-empty' },
          state.skills.length ? '没有符合条件的 Skill' : '当前工作区还没有 Skill') : null,
        rows.slice(0, limit).map(s => h('div', { className: 'cb-row', key: s.name },
          h('div', { className: 'cb-row-main' },
            h('div', { className: 'cb-item-head' }, h('b', null, s.name),
              h('span', { className: 'cb-pill ' + (s.disabled ? 'off' : 'on') }, s.disabled ? '已停用' : '启用中')),
            h(SkillDescription, { text: s.description || '暂无描述' }),
            s.path ? h('details', null, h('summary', null, s.source + ' · ' + s.provider),
              h('p', { className: 'cb-row-meta' }, h('code', null, s.path)))
              : h('p', { className: 'cb-row-meta' }, s.source + ' · ' + s.provider)),
          h('div', { className: 'cb-row-actions' },
            button(s.disabled ? '启用' : '停用', () => toggle(s), { title: s.toggleable ? '' : '独立作用域，不能在此切换', disabled: waiting || !!form || !s.toggleable }),
            button('删除', () => remove(s), { className: 'cb-btn danger', title: s.deletable ? '' : '该来源只读', disabled: waiting || !!form || !s.deletable })))),
        rows.length > limit ? button('显示更多 Skill', () => setLimit(limit + 40)) : null))
  }

  function ProjectLinks() {
    // A direct read of an undeclared service throws on newer hosts
    // ("cannot get property \"locale\" without inject"), and this component
    // shares the settings section with the main page: one throw blanks both.
    let language
    try { language = pageCtx?.locale?.getSnapshot?.()?.active || pageCtx?.locale?.language?.getSnapshot?.() } catch { language = undefined }
    language = language || (typeof navigator === 'undefined' ? 'zh' : navigator.language)
    const zh = /^zh\b/i.test(language)
    const title = zh ? '项目与反馈' : 'Project and feedback'
    return React.createElement('section', { className: 'cb-project', 'aria-label': title },
      h('div', { className: 'cb-brand' }, icon('gate'), h('b', null, 'ToolGate'), h('span', { className: 'cb-sub' }, zh ? '工具闸门' : '')),
      React.createElement('div', { className: 'cb-project-links' },
        React.createElement('a', { className: 'cb-project-link', href: 'https://github.com/jidekaixin2dian/dsh-toolgate', target: '_blank', rel: 'noopener noreferrer' }, icon('m9 8-4 4 4 4m6-8 4 4-4 4'), zh ? 'GitHub 项目' : 'GitHub project'),
        React.createElement('a', { className: 'cb-project-link', href: 'https://github.com/jidekaixin2dian/dsh-toolgate/issues/new', target: '_blank', rel: 'noopener noreferrer' }, icon('M6 4h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M8 9h8M8 13h5'), zh ? '反馈问题' : 'Report an issue')))
  }

  const off = (id, disabled) => disabled.includes(id) || (id.startsWith('mcp:') && disabled.includes('mcp'))
  const gain = group => group.availableTokens ?? group.hideableTokens ?? 0
  const actionable = (status) => (status.groups || []).filter(group =>
    group.toggle !== false && group.id !== 'core' && !off(group.id, status.disabled) && gain(group) > 0)
    .sort((a, b) => gain(b) - gain(a) || a.id.localeCompare(b.id))

  // Minimize the number of additional groups. When a single group can fill
  // the remaining gap, pick the smallest such group to limit overshoot.
  function recommend(groups, remaining) {
    const ids = []
    for (let i = 0; i < groups.length && remaining > 0; i++) {
      if (gain(groups[i]) >= remaining) {
        let last = i
        while (last + 1 < groups.length && gain(groups[last + 1]) >= remaining) last++
        ids.push(groups[last].id)
        break
      }
      ids.push(groups[i].id)
      remaining -= gain(groups[i])
    }
    return ids
  }

  function Planner({ status, candidates, apply, close, busy }) {
    const current = status.totals.current
    const initial = Math.max(0, current - Math.min(gain(candidates[0] || {}), Math.ceil(current * .25)))
    const [target, setTarget] = React.useState(String(initial))
    const [manual, setManual] = React.useState(null)
    const valid = target !== '' && Number.isSafeInteger(+target) && +target >= 0
    const ids = manual ?? (valid ? recommend(candidates, current - Number(target)) : [])
    const selected = new Set(ids)
    const projected = current - candidates.reduce((sum, group) => sum + (selected.has(group.id) ? gain(group) : 0), 0)
    const difference = projected - Number(target)
    return h('div', { className: 'cb-planner', role: 'region', 'aria-label': '精简方案' },
      h('div', { className: 'cb-heading' },
        h('h3', null, '按目标精简'),
        h('label', { className: 'cb-plan-target' }, '目标上限',
          h('input', { type: 'number', className: 'cb-input', value: target, min: 0, step: 1, 'aria-label': '目标上限',
            onChange: e => { setTarget(e.target.value); setManual(null) } }), 'tokens')),
      h('p', { className: 'cb-sub' }, '只新增隐藏的分组，保留现有设置。可手动调整，点击应用后生效。'),
      h('div', { className: 'cb-plan-list' }, candidates.map(group =>
        h('label', { key: group.id },
          h('input', { type: 'checkbox', checked: selected.has(group.id), disabled: busy,
            onChange: e => setManual(e.target.checked ? ids.concat(group.id) : ids.filter(id => id !== group.id)) }),
          h('span', null, group.label), h('span', { className: 'cb-ink' }, '−' + fmt(gain(group)) + ' tokens')))),
      h('div', { className: 'cb-form-foot' },
        h('div', { role: 'status' },
          h('strong', null, '预计剩余 ' + fmt(projected) + ' tokens'),
          h('div', { className: 'cb-row-meta' + (difference > 0 || !valid ? ' cb-warn' : '') },
            !valid ? '请输入非负整数' : difference > 0 ? '仍超出目标 ' + fmt(difference) + ' tokens' :
              !ids.length ? '已在目标范围内' : '预计再省 ' + fmt(current - projected) + ' tokens')),
        h('div', { className: 'cb-actions' },
          button('取消', close, { disabled: busy }),
          button('应用 ' + ids.length + ' 组', () => apply(status.disabled.concat(ids)), {
            className: 'cb-btn primary', disabled: !valid || !ids.length || busy,
          }))))
  }

  function Meter({ status, onPlan, planning, canPlan, busy }) {
    const { current, full, saved } = status.totals
    const percent = full > 0 ? Math.round(saved * 100 / full) : 0
    const count = status.counts?.full ?? status.groups.reduce((sum, group) => sum + group.count, 0)
    const kept = status.counts?.current ?? count
    return h('div', { className: 'cb-meter' },
      h('div', { className: 'cb-metrics' },
        h('div', null, h('div', { className: 'cb-caption' }, status.directOnly ? '直接工具 · 预计用量' : '下一轮预计用量'),
          h('strong', { className: 'cb-number' }, fmt(current)), h('span', { className: 'cb-units' }, 'tokens')),
        h('div', { className: 'cb-saved' },
          h('span', { className: 'cb-caption' }, '已节省 ' + percent + '%'),
          h('strong', null, fmt(saved) + ' tokens'))),
      h('div', { className: 'cb-track', 'aria-hidden': true },
        h('i', { style: { width: (full > 0 ? current / full * 100 : 0) + '%' } }),
        h('i', { className: 'cb-gain', style: { width: (full ? saved / full * 100 : 0) + '%' } })),
      h('div', { className: 'cb-summary' },
        h('span', null, '保留 ' + fmt(kept) + ' / ' + fmt(count) + ' 个工具' +
          (status.skills?.hidden ? ' · Skill 目录已隐藏' : status.skills?.count ? ' · ' + fmt(status.skills.count) + ' 个 Skill' : '')),
        h('span', null, '完整 ' + fmt(full) + ' tokens')),
      h('div', { className: 'cb-quick' },
        !status.sessionId ? h('div', { className: 'cb-presets' },
          [['full', '完整预设'], ['standard', '标准预设'], ['lite', '精简预设']].map(([id, label]) =>
            button(label, () => onPlan(id), { key: id, disabled: busy, 'aria-pressed': status.preset === id }))) : null,
        canPlan ? button(planning ? '收起方案' : '按目标精简', () => onPlan(), {
          className: 'cb-btn primary', disabled: busy, 'aria-expanded': planning,
        }, 'plan') : null))
  }

  function ToolList({ group, tools, status, toggleTool, busy }) {
    const [limit, setLimit] = React.useState(30)
    const protectedTools = new Set(status.protectedTools || [])
    const exact = new Set(status.disabledTools || [])
    const groupOff = off(group.id, status.disabled)
    return h('div', { className: 'cb-tools' },
      tools.slice(0, limit).map(tool => {
        const locked = protectedTools.has(tool.name)
        const explicit = exact.has(tool.name)
        const valid = /^[A-Za-z0-9_.:-]{1,64}$/.test(tool.name)
        const reason = locked ? '受保护' : groupOff ? '随组隐藏' : explicit && status.sessionId ? '全局隐藏'
          : !valid ? '仅支持按组调整' : status.sessionId ? '沿用全局' : ''
        return h('div', { className: 'cb-tool-row', key: tool.name },
          h('div', { className: 'cb-tool-name' }, tool.name,
            tool.scoped ? h('div', { className: 'cb-warn' }, '宿主保留定义') : null,
            groupOff && explicit ? h('div', { className: 'cb-row-meta' }, '另有单独隐藏设置') : null),
          h('span', { className: 'cb-tool-meta' }, fmt(tool.tokens) + ' tokens'),
          reason ? h('span', { className: 'cb-pill' }, reason)
            : button(explicit ? '恢复工具' : '隐藏工具', () => toggleTool(tool.name), { disabled: busy }))
      }),
      tools.length > limit ? button('再显示 ' + Math.min(tools.length - limit, 30) + ' 个工具', () => setLimit(limit + 30),
        { className: 'cb-btn ghost' }) : null)
  }

  function GroupEditor({ status, busy, save }) {
    const [id, setId] = React.useState('')
    const [label, setLabel] = React.useState('')
    const [query, setQuery] = React.useState('')
    const [checked, setChecked] = React.useState([])
    const [editing, setEditing] = React.useState(false)
    const [limit, setLimit] = React.useState(40)
    const core = status.groups.find(group => group.id === 'core')
    const choices = React.useMemo(() => (core?.tools || []).filter(t => !status.protectedTools?.includes(t.name) && /^[A-Za-z0-9_.:-]{1,64}$/.test(t.name)), [core, status.protectedTools])
    const rules = status.customRules
    if (!rules.length && !choices.length) return null
    const visible = editing && query ? choices.filter(t => matches(t.name, query)) : choices
    const code = id.trim().toLowerCase()
    const valid = /^[a-z0-9][a-z0-9_-]{0,39}$/.test(code) &&
      !['mcp', 'core', 'skills', 'job', 'rea', 'mcp_other'].includes(code) && !status.rules?.some(rule => rule.id === code)
    const add = () => save([...rules, { id: code, label: label.trim(), exact: checked }])
    return h('details', { className: 'cb-custom' },
      h('summary', null, '自定义分组' + (rules.length ? ' · ' + rules.length : '')),
      h('div', { className: 'cb-wrap' },
        rules.map((rule, i) => h('div', { key: rule.id + i, className: 'cb-heading' },
          h('div', { className: 'cb-row-main' },
            h('b', null, rule.label || rule.id),
            h('p', { className: 'cb-row-meta' }, [...rule.prefixes.map(p => p + '*'), ...(rule.exact || [])].join(', '))),
          button('移除规则', () => {
            if (confirm('移除分组规则 ' + rule.id + '？工具会按剩余规则重新分组。')) save(rules.filter((_, index) => index !== i))
          }, { disabled: busy || off(rule.id, status.disabled), title: '隐藏组需先恢复，移除后工具会重新分组' }))),
        !editing && choices.length ? h('div', null, button('新建分组', () => setEditing(true), { disabled: busy })) : null,
        editing ? h('div', { className: 'cb-form' },
          h('h3', null, '从核心工具中选择，最多 8 个'),
          h('label', null, '分组 ID', h('input', { className: 'cb-input', value: id, maxLength: 40, placeholder: '例如 local_jobs', onChange: e => setId(e.target.value) })),
          h('label', null, '显示名称', h('input', { className: 'cb-input', value: label, maxLength: 48, placeholder: '选填', onChange: e => setLabel(e.target.value) })),
          code && !valid ? h('p', { className: 'full cb-note cb-warn' }, '请使用未占用的英文或数字开头的 ID，可包含短横线和下划线。') : null,
          h('div', { className: 'full' }, search('搜索可选工具', query, value => { setQuery(value); setLimit(40) })),
          h('div', { className: 'full cb-plan-list' }, visible.slice(0, limit).map(t => h('label', { key: t.name, style: { display: 'flex' } },
            h('input', { type: 'checkbox', checked: checked.includes(t.name), disabled: !checked.includes(t.name) && checked.length >= 8,
              onChange: e => setChecked(e.target.checked ? checked.concat(t.name) : checked.filter(n => n !== t.name)) }),
            h('span', { className: 'cb-tool-name' }, t.name), h('span', { className: 'cb-caption' }, fmt(t.tokens) + ' tokens'))),
            !visible.length ? h('p', { className: 'cb-note' }, '没有匹配的工具') : null,
            visible.length > limit ? button('更多工具', () => setLimit(limit + 40)) : null),
          h('div', { className: 'full cb-item-actions' }, button('取消', () => setEditing(false)),
            button('保存分组（' + checked.length + '）', add, { className: 'cb-btn primary', disabled: busy || !valid || !checked.length }))) : null))
  }

  function GroupList({ status, apply, setTools, busy }) {
    const [query, setQuery] = React.useState('')
    const [view, setView] = React.useState('all')
    const [sort, setSort] = React.useState('default')
    const [expanded, setExpanded] = React.useState({})
    const [limit, setLimit] = React.useState(40)
    const disabled = status.disabled
    const exact = status.disabledTools || []
    const groups = status.groups
    const toggle = id => {
      if (!off(id, disabled)) return apply(disabled.concat(id))
      if (disabled.includes('mcp') && id.startsWith('mcp:')) return
      return apply(disabled.filter(item => item !== id))
    }
    const toggleTool = name => setTools(exact.includes(name) ? exact.filter(item => item !== name) : exact.concat(name))
    const rows = React.useMemo(() => {
      const result = []
      for (const group of groups) {
        const groupOff = off(group.id, disabled)
        if (view === 'mcp' && !group.id.startsWith('mcp:')) continue
        const hiddenOnly = view === 'hidden'
        if (hiddenOnly && !groupOff && !group.hiddenCount) continue
        const label = group.label + ' ' + group.id
        const findTool = !!query.trim() && !matches(label, query)
        const tools = (group.tools || []).filter(t =>
          (!hiddenOnly || t.hidden) && (!findTool || matches(label + ' ' + t.name, query)))
        if (findTool && !tools.length) continue
        result.push({ group, groupOff, tools, reveal: findTool || (hiddenOnly && !groupOff) })
      }
      if (sort === 'gain') result.sort((a, b) => gain(b.group) - gain(a.group))
      if (sort === 'size') result.sort((a, b) => b.group.tokens - a.group.tokens)
      if (sort === 'name') result.sort((a, b) => a.group.label.localeCompare(b.group.label, 'zh'))
      return result
    }, [groups, disabled, view, sort, query])
    const update = setter => value => { setter(value); setExpanded({}); setLimit(40) }
    return h('div', null,
      h('div', { className: 'cb-toolbar' },
        search('搜索分组、服务器或工具名', query, update(setQuery)),
        filter('筛选分组', view, update(setView), [['all', '全部分组'], ['hidden', '已隐藏'], ['mcp', '仅 MCP']]),
        filter('排序方式', sort, update(setSort), [['default', '默认排序'], ['gain', '可省最多'], ['size', '占用最大'], ['name', '按名称']])),
      h('div', { className: 'cb-groups' },
        rows.slice(0, limit).map(({ group, groupOff, tools, reveal }) => {
          const core = group.toggle === false || group.id === 'core'
          const wildcard = disabled.includes('mcp') && group.id.startsWith('mcp:')
          const open = Object.hasOwn(expanded, group.id) ? expanded[group.id] : reveal
          const partial = !groupOff && group.hiddenCount > 0
          const local = group.count > 0 && group.tools?.every(t => t.scoped)
          const label = core ? '不可整组隐藏' : local ? (groupOff && status.guardActive ? '仅拦截调用' : '宿主保留定义') :
            groupOff ? '已隐藏' : partial ? '部分隐藏' : ''
          const count = group.id === 'skills' && group.skillCount ? group.skillCount + ' 个 Skill' : group.count + ' 个工具'
          const effect = groupOff ? (group.saved ? ' · 已省 ' + fmt(group.saved) : ' · 未减少定义') :
            !core && gain(group) > 0 ? ' · 可省 ' + fmt(gain(group)) : ''
          return h('div', { key: group.id, className: 'cb-group', 'data-off': String(groupOff) },
            h('div', { className: 'cb-row' },
              h('div', { className: 'cb-row-mark' }, icon(group.id.startsWith('mcp:') ? 'mcp' : Object.hasOwn(paths, group.id) ? group.id : 'group')),
              h('div', { className: 'cb-row-main' },
                h('div', { className: 'cb-row-name' }, group.label, label ? h('span', { className: 'cb-pill' }, label) : null),
                h('div', { className: 'cb-row-meta' }, count + ' · ' + fmt(group.tokens) + ' tokens', h('span', { className: 'cb-ink' }, effect))),
              h('div', { className: 'cb-row-actions' },
                tools.length ? button(open ? '收起' : '工具', () => setExpanded(prev => ({ ...prev, [group.id]: !open })),
                  { className: 'cb-btn ghost', 'aria-expanded': !!open }) : null,
                core ? null : button(wildcard ? '统一隐藏' : groupOff ? '恢复' : local ? '拦截' : '隐藏', () => toggle(group.id),
                  { disabled: busy || wildcard || (local && !groupOff && status.guardActive === false) }))),
            open && tools.length ? h(ToolList, { key: query + ':' + view, group, tools, status, toggleTool, busy }) : null)
        }),
        rows.length > limit ? button('显示更多分组', () => setLimit(limit + 40)) : null,
        !rows.length ? h('div', { className: 'cb-empty' }, groups.length ? '没有符合条件的分组或工具' : '会话载入工具后会在这里显示。',
          query || view !== 'all' ? button('清除筛选', () => { update(setQuery)(''); setView('all') }, { className: 'cb-btn ghost' }) : null) : null))
  }

  function Page() {
    const [status, setStatus] = React.useState(null)
    const [error, setError] = React.useState(null)
    const [busy, setBusy] = React.useState(false)
    const [msg, setMsg] = React.useState(null)
    const [tab, setTab] = React.useState('budget')
    const [sessionId, setSessionId] = React.useState('')
    const [planning, setPlanning] = React.useState(false)
    const [undo, setUndo] = React.useState(null)
    const requests = React.useRef({ epoch: 0, reading: -1, writing: false, last: null }).current

    function accept(result) {
      const last = requests.last
      if (result.unchanged && (!last || last.reportId !== result.reportId)) return
      const next = result.unchanged ? { ...last, ...result } : result
      if (last?.revision !== next.revision) { setPlanning(false); setUndo(null) }
      requests.last = next
      setStatus(next)
      setError(null)
    }
    function refresh() {
      const { epoch, last } = requests
      if (requests.writing || requests.reading === epoch || (typeof document !== 'undefined' && document.hidden)) return
      requests.reading = epoch
      const knownReport = last?.sessionId === sessionId ? last.reportId : undefined
      return api('status', { sessionId, knownReport }).then(res => {
        if (requests.epoch !== epoch) return
        if (res?.ok) accept(res)
        else setError(res?.error || '加载失败')
      }).finally(() => { if (requests.reading === epoch) requests.reading = -1 })
    }
    React.useEffect(() => {
      if (tab !== 'budget') return
      refresh()
      const stop = safeInterval(refresh, 5000)
      document.addEventListener('visibilitychange', refresh)
      return () => {
        requests.epoch++
        stop?.()
        document.removeEventListener('visibilitychange', refresh)
      }
    }, [sessionId, tab])
    React.useEffect(() => {
      if (msg?.kind === 'ok') return safeTimeout(() => setMsg(null), 3500)
    }, [msg])

    function submit(op, args, text, reverse) {
      if (requests.writing) return
      requests.writing = true
      requests.epoch++
      setBusy(true)
      setMsg(null)
      return api(op, { ...args, expectedRevision: status.revision }).then(res => {
        if (res?.ok) {
          accept(res)
          setPlanning(false)
          setUndo(reverse || null)
          setMsg({ kind: 'ok', text: text || '已应用，下一轮请求生效' })
        } else {
          if (res?.conflict) { accept(res); setUndo(null); setPlanning(false) }
          setMsg({ kind: 'err', text: res?.error || '应用失败' })
        }
      }).finally(() => {
        requests.writing = false
        setBusy(false)
      })
    }

    const tabs = h('div', { className: 'cb-tabs' },
      [['budget', '预算'], ['mcp', 'MCP 服务器'], ['skills', 'Skills']].map(([id, label]) =>
        button(label, () => setTab(id), { key: id, disabled: busy, 'aria-pressed': tab === id,
          className: 'cb-tab' + (tab === id ? ' active' : '') }, id)))
    let sessionTitles
    try { sessionTitles = pageCtx?.get?.('sessions')?.list?.getSnapshot?.()?.byId } catch { /* use session id */ }
    if (tab !== 'budget') return h('div', { className: 'cb-wrap' }, tabs,
      tab === 'mcp' ? h(McpPanel) : h(SkillPanel, { initialSession: sessionId, sessionTitles }))
    const sessions = status?.sessions || []
    const ready = status && (status.sessionId || '') === sessionId
    function changeScope(id) {
      if (requests.writing) return
      requests.epoch++
      requests.last = null
      setError(null)
      setMsg(null)
      setUndo(null)
      setPlanning(false)
      setSessionId(id)
    }
    const scope = status?.allowSessionOverride || sessionId ? h('div', { className: 'cb-scope-wrap' },
      h('div', { className: 'cb-budget-scope' },
        h('label', null, '预算范围',
          h('select', { className: 'cb-input', 'aria-label': '预算范围', value: sessionId, disabled: busy,
            onChange: e => changeScope(e.target.value) },
          h('option', { value: '' }, '全局默认'),
          sessionId && !sessions.some(row => row.id === sessionId)
            ? h('option', { value: sessionId, disabled: true }, sessionId) : null,
          sessions.map(row => sessionOption(row, sessionTitles)))),
        sessionId && ready && status.overridden ? button('恢复全局默认',
          () => submit('session-reset', { sessionId }, '已恢复全局默认', previousGroups()), { disabled: busy || !!error }) : null,
        button('刷新', refresh, { disabled: busy, className: 'cb-btn ghost' }, 'refresh')),
      sessionId && ready ? h('details', null, h('summary', null,
        (status.overridden ? '已单独设置此会话。' : '此会话沿用全局分组，修改只影响此会话。') + '逐工具开关沿用全局。'),
        h('p', { className: 'cb-row-meta' }, sessionId + ' · ' + (sessions.find(row => row.id === sessionId)?.cwd || '无工作目录'))) :
        !sessions.length ? h('div', { className: 'cb-note' }, '打开会话后，可以单独调整它的分组。') : null) : null
    const loadError = error ? h('div', { className: 'cb-msg err', role: 'alert' }, error, button('重试', refresh),
      sessionId ? button('返回全局', () => changeScope('')) : null) : null
    if (!ready || error) return h('div', { className: 'cb-wrap' }, tabs, scope, loadError || h('div', { className: 'cb-sub', role: 'status' }, '加载中…'))

    const disabled = status.disabled
    const exact = status.disabledTools || []
    const unknown = new Set(status.unknownTools || [])
    function previousGroups() {
      if (sessionId) return status.overridden
        ? ['session-set', { sessionId, disabled: status.disabled }] : ['session-reset', { sessionId }]
      return status.preset && status.preset !== 'custom'
        ? ['preset', { preset: status.preset }] : ['set', { disabled: status.disabled }]
    }
    const apply = next => sessionId
      ? submit('session-set', { sessionId, disabled: next, expectedDisabled: disabled }, '已更新本会话预算', previousGroups())
      : submit('set', { disabled: next }, '', previousGroups())
    const setTools = tools => submit('tools-set', { tools }, '已更新逐工具开关', ['tools-set', { tools: exact, restorePreset: status.preset }])
    const onPlan = preset => preset ? submit('preset', { preset }, '已切换预设', previousGroups()) : setPlanning(!planning)
    const candidates = actionable(status)
    const largest = candidates[0]
    const allMcp = disabled.includes('mcp')
    const warnings = sessionId ? status.errors?.[sessionId] : Object.keys(status.errors || {}).length
      ? '部分会话无法移除工具定义，请选择相应会话查看。' : null
    const dormant = disabled.filter(id => id !== 'mcp' && !status.groups.some(group => group.id === id))
    return h('div', { className: 'cb-wrap' },
      tabs, scope,
      msg ? h('div', { className: 'cb-msg ' + msg.kind, role: msg.kind === 'err' ? 'alert' : 'status' }, msg.text) : null,
      status.directOnly ? h('div', { className: 'cb-note' }, 'PTC 只统计直接工具。间接调用仍按分组规则处理。') : null,
      status.guardActive === false ? h('div', { className: 'cb-msg err', role: 'alert' }, '宿主未启用调用拦截，仍可见的工具可能继续被调用。') : null,
      warnings ? h('div', { className: 'cb-note cb-warn' }, warnings) : null,
      h(Meter, { status, planning, busy, canPlan: !!largest, onPlan }),
      planning && largest ? h(Planner, { key: 'plan-' + status.revision, status, candidates, apply, close: () => setPlanning(false), busy }) : null,
      h('div', { className: 'cb-quick' },
        h('div', { className: 'cb-actions' },
          button(allMcp ? '解除 MCP 统一隐藏' : '关闭全部 MCP',
            () => apply(allMcp ? disabled.filter(id => id !== 'mcp') : disabled.concat('mcp')),
            { disabled: busy, title: '只切换 MCP 通配规则，保留单独设置' }),
          largest ? button('关闭最大组', () => apply(disabled.concat(largest.id)), {
            disabled: busy, title: largest.label + ' · 预计再省 ' + fmt(gain(largest)) + ' tokens',
          }) : null),
        undo ? button('撤销上次修改', () => submit(undo[0], undo[1], '已撤销上次修改'), { disabled: busy, className: 'cb-btn ghost' }, 'undo') : null),
      allMcp ? h('div', { className: 'cb-note' }, '所有 MCP 已统一隐藏，包括之后新增的服务器。先解除统一隐藏，才能单独恢复。') : null,
      dormant.length ? h('div', { className: 'cb-actions' }, h('span', { className: 'cb-sub' }, '未载入的隐藏组'),
        dormant.map(id => button('恢复 ' + id, () => apply(disabled.filter(other => other !== id)), { key: id, disabled: busy }))) : null,
      !sessionId && unknown.size ? h('div', { className: 'cb-actions' },
        h('span', { className: 'cb-note cb-warn' }, '尚未载入的隐藏工具 · ' + [...unknown].join(', ')),
        button('移除这些规则', () => {
          if (confirm('移除后，这些工具在其他会话或以后载入时也会恢复。确认移除？')) setTools(exact.filter(name => !unknown.has(name)))
        }, { disabled: busy })) : null,
      h(GroupList, { status, apply, setTools, busy }),
      !sessionId && status.customRules ? h(GroupEditor, { key: 'rules-' + status.revision, status, busy,
        save: rules => submit('rules-set', { rules }, '已更新分组规则', ['rules-set', { rules: status.customRules }]) }) : null,
      !sessionId && status.suggestions?.length ? h('div', { className: 'cb-suggestions' }, h('h3', null, '建议分组'),
        status.suggestions.map(s => h('div', { className: 'cb-heading', key: s.id },
          h('div', { className: 'cb-row-main' }, h('b', null, s.id), ' · ' + s.count + ' 个工具',
            h('div', { className: 'cb-row-meta' }, s.tools.join(', '))),
          button('建为分组', () => submit('rules-set', { rules: [...(status.customRules || status.rules || []),
            { id: s.id, prefixes: s.prefixes }] }, '已更新分组规则', ['rules-set', { rules: status.customRules || status.rules || [] }]), { disabled: busy })))) : null,
      h('div', { className: 'cb-note' },
        '按工具定义和 Skill 描述估算。下一轮请求生效，MCP 连接保持不变。',
        status.scoped ? h('p', { className: 'cb-warn' }, '宿主保留了 ' + status.scoped + ' 个工具定义，未计入节省量。' +
          (status.guardActive ? '隐藏后仍会拦截调用。' : '')) : null))
  }

  module.exports = {
    name: 'dsh-toolgate-client',
    inject: ['slots', 'locale'],
    apply(ctx) {
      pageCtx = ctx
      ensureCss()
      const slots = ctx.get('slots')
      if (!slots) return
      slots.inject('settings.section', () => slots.register(
        { name: 'settings.section', id: 'toolgate', order: 18, label: '工具闸门' },
        () => React.createElement('div', { className: 'cb-section' },
          React.createElement(ProjectLinks),
          React.createElement(PageBoundary, null, React.createElement(Page)))))
    },
  }
  return module.exports
}

if (typeof window !== 'undefined' && window.__ModuleLoader__) {
  window.__ModuleLoader__.load({ id: '@jidekaixin2dian/dsh-toolgate', factory })
}
})()

