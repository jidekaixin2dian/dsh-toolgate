import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const source = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

// Minimal React stand-in: it renders function components and class components
// once, so a crash inside a section child surfaces here instead of at runtime.
function createReact(status) {
  let first = true
  class Component {
    constructor(props) { this.props = props || {}; this.state = {} }
    setState(next) { this.state = Object.assign({}, this.state, next) }
  }
  const nodes = []
  function createElement(type, props, ...children) {
    if (typeof type === 'function') {
      if (type.prototype && typeof type.prototype.render === 'function') {
        const instance = new type(props || {})
        instance.props = props || {}
        return instance.render()
      }
      return type(props || {})
    }
    const node = { type, props: props || {}, children }
    nodes.push(node)
    return node
  }
  return {
    Component,
    createElement,
    Fragment: Symbol('Fragment'),
    nodes,
    useState(initial) {
      const value = first && status ? status : typeof initial === 'function' ? initial() : initial
      first = false
      return [value, () => {}]
    },
    useEffect: () => {},
    useMemo: (factory) => factory(),
    useRef: (value) => ({ current: value }),
  }
}

function loadPlugin({ status, fetch } = {}) {
  const rows = []
  const context = vm.createContext({
    window: { __ModuleLoader__: { load(row) { rows.push(row) } } },
    console,
    fetch,
    navigator: { language: 'zh-CN' },
  })
  vm.runInContext(source, context)
  assert.equal(rows.length, 1)
  const react = createReact(status)
  const exports = rows[0].factory((specifier) => {
    if (specifier === 'react') return react
    throw new Error(`unexpected require: ${specifier}`)
  })
  return { exports, react }
}

/**
 * Build the client context. `locale` is defined as an accessor: a host that
 * does not grant the service throws on read instead of returning undefined,
 * which is what newer DSH releases do for undeclared services.
 */
function makeContext(localeBehaviour) {
  const registrations = []
  const slots = {
    inject(_key, callback) { callback() },
    register(options, component) {
      registrations.push({ options, component })
      return () => {}
    },
  }
  const ctx = {
    get: (name) => (name === 'slots' ? slots : undefined),
    interval: () => () => {},
    timeout: () => () => {},
  }
  Object.defineProperty(ctx, 'locale', { get: localeBehaviour })
  return { ctx, registrations }
}

function projectLinksOf(rendered) {
  const section = rendered.children.find((child) => child && child.props && child.props['aria-label'])
  assert.ok(section, 'settings section should render the project links')
  return section
}

test('the settings section still renders when the host denies the locale service', () => {
  const { exports } = loadPlugin()
  const { ctx, registrations } = makeContext(() => {
    throw new Error('cannot get property "locale" without inject')
  })

  assert.doesNotThrow(() => exports.apply(ctx))
  assert.equal(registrations.length, 1)
  const { options, component } = registrations[0]
  assert.equal(options.name, 'settings.section')
  assert.equal(options.id, 'toolgate')

  let rendered
  assert.doesNotThrow(() => { rendered = component() })
  assert.equal(rendered.props.className, 'cb-section')
  assert.equal(projectLinksOf(rendered).props['aria-label'], '项目与反馈')
})

test('the plugin declares the locale service it reads', () => {
  const { exports } = loadPlugin()
  assert.ok(exports.inject.includes('locale'), 'inject must declare locale before reading ctx.locale')
  assert.ok(exports.inject.includes('slots'))
  assert.ok(!exports.inject.includes('timer'), 'DSH 0.4 does not provide a client timer service')
})

test('the project links follow the active locale when the service is available', () => {
  const { exports } = loadPlugin()
  const english = makeContext(() => ({ language: { getSnapshot: () => 'en-US' } }))
  exports.apply(english.ctx)
  const englishNode = projectLinksOf(english.registrations[0].component())
  assert.equal(englishNode.props['aria-label'], 'Project and feedback')

  const chinese = makeContext(() => ({ language: { getSnapshot: () => 'zh-CN' } }))
  exports.apply(chinese.ctx)
  const chineseNode = projectLinksOf(chinese.registrations[0].component())
  assert.equal(chineseNode.props['aria-label'], '项目与反馈')
})

test('budget shortcuts keep hidden groups and choose only a visible, hideable group', async () => {
  const writes = []
  const { exports, react } = loadPlugin({
    status: {
      disabled: ['watch'], totals: { full: 100, current: 80, saved: 20 },
      groups: [
        { id: 'watch', label: 'watch', count: 1, tokens: 35, hideableTokens: 35 },
        { id: 'ego', label: 'ego', count: 1, tokens: 45, hideableTokens: 0 },
        { id: 'remote', label: 'remote', count: 1, tokens: 20, hideableTokens: 20 },
      ],
    },
    fetch: (_url, request) => {
      writes.push(JSON.parse(request.body))
      return Promise.resolve({ json: () => Promise.resolve({ ok: true }) })
    },
  })
  const { ctx, registrations } = makeContext(() => undefined)
  exports.apply(ctx)
  registrations[0].component()
  for (const label of ['关闭全部 MCP', '关闭最大组']) {
    await react.nodes.find(node => node.type === 'button' && node.children.includes(label)).props.onClick()
  }
  assert.deepEqual(writes, [
    { op: 'set', args: { disabled: ['watch', 'mcp'] } },
    { op: 'set', args: { disabled: ['watch', 'remote'] } },
  ])
})
