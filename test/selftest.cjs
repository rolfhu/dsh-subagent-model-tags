// Self-check for the subagent-models client module (not part of the bundle).
// Exercises factory, apply, slot registrations, component renders, AND the
// effect bodies with a minimal fake DOM, including a structural panel sync
// where an equal-count wrong root must be rejected by label verification.
const fs = require('node:fs')
const base = require('node:path').resolve(__dirname, '..')
const code = fs.readFileSync(base + '/client.js', 'utf8')

// --- minimal fake DOM ---
class FakeNode {
  constructor(tag) {
    this.tagName = String(tag || '').toUpperCase()
    this.nodeType = 1
    this.children = []
    this.parentNode = null
    this.textContent = ''
    this._role = null
    this._panel = false
    this._badge = false
    this._attrs = {}
    this.style = { cssText: '' }
  }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null }
  get firstElementChild() { return this.children.find(child => child.nodeType === 1) || null }
  get firstChild() { return this.children[0] || null }
  get nextElementSibling() {
    if (this.parentNode === null) return null
    const siblings = this.parentNode.children.filter(child => child.nodeType === 1)
    const index = siblings.indexOf(this)
    return index >= 0 && index + 1 < siblings.length ? siblings[index + 1] : null
  }
  getAttribute(name) {
    if (name === 'role') return this._role
    return Object.prototype.hasOwnProperty.call(this._attrs, name) ? this._attrs[name] : null
  }
  setAttribute(name, value) {
    if (name === 'role') this._role = value
    if (name === 'data-subagent-model-badge') this._badge = true
    this._attrs[name] = String(value)
  }
  removeAttribute() {}
  appendChild(child) { child.parentNode = this; this.children.push(child); return child }
  insertBefore(child, ref) {
    child.parentNode = this
    const i = this.children.indexOf(ref)
    this.children.splice(i < 0 ? this.children.length : i, 0, child)
    return child
  }
  remove() {
    if (this.parentNode) {
      const i = this.parentNode.children.indexOf(this)
      if (i >= 0) this.parentNode.children.splice(i, 1)
      this.parentNode = null
    }
  }
  matches(selector, parent) {
    if (selector === ':scope > [role="group"]') return this._role === 'group' && this.parentNode === parent
    if (selector === ':scope > div') return this.tagName === 'DIV' && this.parentNode === parent
    if (selector === ':scope > [data-subagent-model-badge]') return this._badge && this.parentNode === parent
    if (selector === '[role="treeitem"]') return this._role === 'treeitem'
    if (selector === '[role="tree"]') return this._role === 'tree'
    if (selector === '[role="group"]') return this._role === 'group'
    if (selector === '[data-subagent-panel]') return this._panel
    if (selector === '[data-subagent-model-badge]') return this._badge
    if (selector === '[data-session-panel-section="subagents"]') return this._attrs['data-session-panel-section'] === 'subagents'
    if (selector === '[data-session-panel-details]') return this._attrs['data-session-panel-details'] !== undefined
    if (selector === '[data-subagent-model-hover]') return this._attrs['data-subagent-model-hover'] !== undefined
    if (selector === '[data-fact]') return this._attrs['data-fact'] !== undefined
    if (selector === '[data-state]') return this._attrs['data-state'] !== undefined
    return false
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null }
  querySelectorAll(selector) {
    const out = []
    const visit = (node) => {
      for (const child of node.children) {
        if (child.nodeType === 1) {
          if (child.matches(selector, node)) out.push(child)
          visit(child)
        }
      }
    }
    visit(this)
    return out
  }
  closest(selector) {
    let node = this
    while (node !== null) {
      if (node.nodeType === 1 && node.matches(selector, node.parentNode)) return node
      node = node.parentNode
    }
    return null
  }
  contains(node) {
    let current = node
    while (current !== null && current !== undefined) {
      if (current === this) return true
      current = current.parentNode
    }
    return false
  }
}
const textNode = (text) => ({ nodeType: 3, textContent: text })
const element = (tag) => new FakeNode(tag)

let openPanel = null
let legacySections = []
let legacyCards = []
const documentListeners = new Map()
globalThis.document = {
  createElement: (tag) => element(tag),
  querySelector: (selector) => globalThis.document.querySelectorAll(selector)[0] || null,
  querySelectorAll: (selector) => {
    if (selector === '[data-subagent-panel]') return openPanel !== null ? [openPanel] : []
    if (selector === '[data-session-panel-section="subagents"]') return legacySections
    if (selector === '[data-session-panel-details]') return legacyCards
    return []
  },
  addEventListener: (type, fn) => {
    const list = documentListeners.get(type) || []
    list.push(fn)
    documentListeners.set(type, list)
  },
  removeEventListener: (type, fn) => {
    const list = documentListeners.get(type) || []
    documentListeners.set(type, list.filter(one => one !== fn))
  },
  head: { appendChild() {} },
  body: {},
}
const observers = []
globalThis.MutationObserver = class {
  constructor(callback) { this.callback = callback; this.active = false; observers.push(this) }
  observe() { this.active = true }
  disconnect() { this.active = false }
}
const fireMutations = () => { for (const observer of observers) if (observer.active) observer.callback() }
const dispatchPointerOver = (target) => {
  for (const fn of documentListeners.get('pointerover') || []) fn({ target })
}

// --- fake React that records and runs effects ---
const anchorRef = { current: null }
const effectBodies = []
const react = {
  createElement: (tag, props, ...children) => ({ tag, props, children }),
  useRef: () => anchorRef,
  useMemo: (fn) => fn(),
  useEffect: (fn) => { effectBodies.push(fn) },
}
const sandboxRequire = (id) => { if (id === 'react') return react; throw new Error('unexpected require: ' + id) }

let def = null
const sandboxWindow = { __ModuleLoader__: { load(d) { def = d } } }
new Function('window', 'require', code)(sandboxWindow, sandboxRequire)
if (!def || def.id !== '@hukj/dsh-subagent-model-tags') throw new Error('bad id')

const mod = def.factory(sandboxRequire)
if (JSON.stringify(mod.inject) !== JSON.stringify(['slots', 'sessions'])) {
  throw new Error('wrong inject: ' + JSON.stringify(mod.inject))
}

const registered = []
const remoteInjections = []
const injectedSlots = []
let nativeHoverDispose = null
const ctx = {
  sessions: { refreshProjections: async () => {} },
  inject: (names, callback) => { remoteInjections.push({ names, callback }) },
  effect: (fn) => { fn() },
  slots: {
    inject: (owner, cb) => {
      injectedSlots.push(owner)
      if (owner !== 'conversation.session.header.actions.subagent.footer'
        && owner !== 'conversation.session.header.actions'
        && owner !== 'conversation.input.right'
        && owner !== 'conversation.session.panel.activity.item.details') {
        throw new Error('bad owner: ' + owner)
      }
      const dispose = cb()
      if (owner === 'conversation.session.panel.activity.item.details') nativeHoverDispose = dispose
    },
    register: (options, component) => {
      const entry = [options, component]
      registered.push(entry)
      return () => {
        const index = registered.indexOf(entry)
        if (index >= 0) registered.splice(index, 1)
      }
    },
  },
}
mod.apply(ctx)
if (registered.length !== 4) throw new Error('slot registrations missing: ' + registered.length)
const footerEntry = registered.find(([options]) => options.name === 'conversation.session.header.actions.subagent.footer')
const actionsEntry = registered.find(([options]) => options.name === 'conversation.session.header.actions')
const labelEntry = registered.find(([options]) => options.name === 'conversation.input.right')
const hoverEntry = registered.find(([options]) => options.name === 'conversation.session.panel.activity.item.details')
if (!footerEntry || footerEntry[0].id !== 'subagent-models') throw new Error('bad footer slot entry')
if (!actionsEntry || actionsEntry[0].id !== 'subagent-models') throw new Error('bad actions slot entry')
if (!labelEntry || labelEntry[0].id !== 'subagent-model' || labelEntry[0].order !== 0) {
  throw new Error('bad input.right slot entry')
}
if (!hoverEntry || hoverEntry[0].key !== 'subagents') throw new Error('bad session-panel hover slot entry')
if (!injectedSlots.includes('conversation.session.panel.activity.item.details')) {
  throw new Error('session-panel hover entry must honor the slot declaration lifetime')
}
if (typeof sandboxWindow.__subagentModelsDebug !== 'function') throw new Error('debug handle missing')

// --- store state: viewed session s0 (child of p0, grandchild of g0); decoy root p0 ---
const storeState = {
  projectionsBySession: {
    s0: {
      state: 'ready', error: null,
      values: { subagentCatalog: [{ id: 'c1', mode: 'continuable', name: 'a1', label: 'L1' }] },
    },
    p0: {
      state: 'ready', error: null,
      values: { subagentCatalog: [
        { id: 'x1', mode: 'continuable', name: 'decoy1', label: 'OTHER' },
        { id: 'x2', mode: 'continuable', name: 'decoy2', label: 'OTHER2' },
      ] },
    },
    g0: {
      state: 'ready', error: null,
      values: { subagentCatalog: [{ id: 's0', mode: 'continuable', name: 'a0', label: 'L0' }, { id: 'p0', mode: 'continuable', name: 'p', label: 'P0' }] },
    },
  },
  byId: {
    s0: { origin: 'subagent', parentId: 'p0' },
    p0: { origin: 'subagent', parentId: 'g0' },
    g0: { origin: 'root' },
  },
}
const useSessions = (selector) => selector(storeState)
const useSession = (selector) => selector({
  subagent: { address: { parentSessionId: 'p0', childSessionId: 's0', mode: 'continuable' } },
})

const footerComponent = footerEntry[1]
const actionsComponent = actionsEntry[1]
const elementTree = footerComponent({ sessionId: 's0', useSessions })
if (!elementTree || elementTree.tag !== 'span' || elementTree.props.hidden !== true) throw new Error('footer component did not render the anchor span')
const actionsTree = actionsComponent({ sessionId: 's0', useSessions, useSession })
if (actionsTree !== null) throw new Error('actions component must render nothing')

// --- third seat: read-only model label in the composer tool row ---
const labelComponent = labelEntry[1]
const useProjectionWith = (model) => (name) => name === 'modelSelection'
  ? { lastUsed: { provider: 'impl', model, reasoningEffort: 'high' }, next: null }
  : undefined
const labelTree = labelComponent({
  sessionId: 's0',
  useSession,
  useProjection: useProjectionWith('st/glm-5.3'),
})
if (!labelTree || labelTree.tag !== 'span') throw new Error('label must render a span in a subagent session')
if (labelTree.props.title !== 'impl/st/glm-5.3 · high') {
  throw new Error('label tooltip must carry the full route, got: ' + labelTree.props.title)
}
if (labelTree.children[0] !== 'glm-5.3') {
  throw new Error('label must show the short model name, got: ' + String(labelTree.children[0]))
}
const longTree = labelComponent({
  sessionId: 's0',
  useSession,
  useProjection: useProjectionWith('an-extremely-long-model-name'),
})
if (longTree.children[0] !== 'an-extremely-long-model-name') {
  throw new Error('no JS truncation: the full last segment must render, clipping is CSS-only, got: ' + String(longTree.children[0]))
}
const noSelectionTree = labelComponent({
  sessionId: 's0',
  useSession,
  useProjection: () => undefined,
})
if (noSelectionTree !== null) throw new Error('label must hide without a recorded selection')
const rootTree = labelComponent({
  sessionId: 'g0',
  useSession: (selector) => selector({ subagent: null }),
  useProjection: useProjectionWith('st/glm-5.3'),
})
if (rootTree !== null) throw new Error('label must not render in the root session')

// --- fake open panel: a root-ancestor panel showing g0's two children ---
const makeRow = (labelText, metricsWidth) => {
  const rowNode = element('div')
  const row = element('div')
  row._role = 'treeitem'
  const clickarea = element('div')
  const activity = element('span')
  const content = element('span')
  const label = element('span')
  label.appendChild(textNode(labelText))
  content.appendChild(label)
  clickarea.appendChild(activity)
  clickarea.appendChild(content)
  let metrics = null
  if (metricsWidth !== undefined) {
    metrics = element('span')
    metrics.getBoundingClientRect = () => ({ width: metricsWidth })
    metrics.appendChild(element('span'))
    clickarea.appendChild(metrics)
  }
  const trailing = element('span')
  clickarea.appendChild(trailing)
  row.appendChild(clickarea)
  rowNode.appendChild(row)
  return { rowNode, row, label, content, metrics }
}
const first = makeRow('L0')
const second = makeRow('P0', 50)
const panel = element('div')
panel._panel = true
const menuBody = element('div')
const tree = element('div')
tree._role = 'tree'
tree.appendChild(first.rowNode)
tree.appendChild(second.rowNode)
const anchor = element('span')
menuBody.appendChild(tree)
menuBody.appendChild(anchor)
panel.appendChild(menuBody)
openPanel = panel
anchorRef.current = anchor

for (const effect of effectBodies) {
  const cleanup = effect()
  if (typeof cleanup !== 'function') throw new Error('effect must return a cleanup function')
  cleanup()
}

// --- assertions on the structural sync with label verification ---
const debug = sandboxWindow.__subagentModelsDebug()
if (!debug || !debug.home) throw new Error('debug did not record the home sync')
if (debug.home.pairedRows.length !== 1 || debug.home.pairedRows[0].id !== 'c1') {
  throw new Error('home sync must pair only its own root entry: ' + JSON.stringify(debug.home.pairedRows))
}
if (!debug.lineage) throw new Error('debug did not record the header-actions sync')
if (!debug.label || debug.label.sessionId !== 's0'
  || typeof debug.label.model !== 'string' || debug.label.model === ''
  || typeof debug.label.shown !== 'string' || debug.label.shown === '') {
  throw new Error('debug must record the label render: ' + JSON.stringify(debug.label))
}
if (JSON.stringify(debug.lineage.candidateRoots) !== JSON.stringify(['s0', 'p0', 'g0'])) {
  throw new Error('ancestor chain must reach the root, got: ' + JSON.stringify(debug.lineage.candidateRoots))
}
if (debug.lineage.panels !== 1) throw new Error('expected one observed panel')
if (JSON.stringify(debug.lineage.matchedRoots) !== JSON.stringify(['g0'])) {
  throw new Error('ancestor root g0 must win after closer candidates fail, got: ' + JSON.stringify(debug.lineage.matchedRoots))
}
const attempts = debug.lineage.panelReports[0].attempts
if (attempts.length !== 2 || attempts[0].reason !== 'count' || attempts[1].reason !== 'label') {
  throw new Error('expected a count rejection then a label rejection before g0 matched: ' + JSON.stringify(attempts))
}
if (debug.lineage.pairedRows.length !== 2
  || debug.lineage.pairedRows[0].id !== 's0'
  || debug.lineage.pairedRows[1].id !== 'p0') {
  throw new Error('expected s0 and p0 paired in order: ' + JSON.stringify(debug.lineage.pairedRows))
}
for (const [name, built] of [['L0', first], ['P0', second]]) {
  const badge = built.label.querySelector('[data-subagent-model-badge]')
  if (badge === null) throw new Error('badge missing on row ' + name)
  if (badge.textContent !== '—') throw new Error('badge on row ' + name + ' should show the no-model marker, got: ' + badge.textContent)
  if (!String(badge.style.cssText).includes('flex:none')) {
    throw new Error('badge on row ' + name + ' must not shrink in the line: ' + badge.style.cssText)
  }
  if (built.label.style.display !== 'flex' || built.label.style.justifyContent !== 'space-between'
    || built.label.style.alignItems !== 'center') {
    throw new Error('badge line on row ' + name + ' must be a right-aligning flex row: '
      + JSON.stringify(built.label.style))
  }
  if (built.label.children[0] === null || built.label.children[0].textContent !== name) {
    throw new Error('row ' + name + ' label text node must stay intact and first')
  }
}

// --- metrics columns normalized so badges line up across rows ---
// first has no measures (reserves width on its content column); second has a
// 50px metrics column: both right edges must line up behind one width.
if (second.metrics.style.minWidth !== '50px') {
  throw new Error('metrics column must normalize to the widest sub-cap width, got: '
    + second.metrics.style.minWidth)
}
if (first.content.style.paddingRight !== '57px') {
  throw new Error('a row without measures must reserve the metrics width plus the '
    + 'clickarea gap on its content column, got: ' + first.content.style.paddingRight)
}

// An outlier wider than the cap (a long duration) joins no normalization:
// the pass clears the styles and leaves every column at its natural width.
second.metrics.getBoundingClientRect = () => ({ width: 90 })
for (const effect of effectBodies) effect()()
if (second.metrics.style.minWidth !== '' || first.content.style.paddingRight !== '') {
  throw new Error('an over-cap outlier must clear the normalization: '
    + JSON.stringify({ minWidth: second.metrics.style.minWidth, padding: first.content.style.paddingRight }))
}

// --- session-panel hover details: exact itemId mapping and missing-data rules ---
const hoverComponent = hoverEntry[1]
const longModelName = 'this-is-a-very-long-model-name-that-must-stay-whole'
const hoverState = {
  projectionsBySession: {
    root0: {
      values: {
        subagentCatalog: [
          { id: 'hover0', mode: 'continuable' },
          { id: 'hover1', mode: 'one-shot' },
          { id: 'long0', mode: 'continuable' },
          { id: 'missing0', mode: 'continuable' },
          { id: 'external0', mode: 'external' },
        ],
      },
    },
    hover0: {
      values: {
        modelSelection: {
          next: { provider: 'impl', model: 'st/glm-5.3', reasoningEffort: 'high' },
          lastUsed: { provider: 'wrong', model: 'wrong/model', reasoningEffort: 'low' },
        },
      },
    },
    hover1: {
      values: {
        modelSelection: {
          next: null,
          lastUsed: { provider: 'flash', model: 'st/deepseek-flash', reasoningEffort: 'medium' },
        },
      },
    },
    long0: {
      values: {
        modelSelection: {
          next: null,
          lastUsed: { provider: 'impl', model: 'st/' + longModelName },
        },
      },
    },
    missing0: { values: {} },
    external0: { values: {} },
  },
}
const useHoverSessions = (selector) => selector(hoverState)
const hoverEffectStart = effectBodies.length
const hoverTree = hoverComponent({ itemId: 'hover0', useSessions: useHoverSessions })
if (!hoverTree || hoverTree.tag !== 'div'
  || hoverTree.children[0] !== 'impl/st/glm-5.3 · high'
  || hoverTree.props['data-subagent-model-hover'] !== 'true') {
  throw new Error('hover details must show the itemId session next selection in full')
}
if (hoverTree.props.style.color !== 'var(--dsw-alias-label-secondary)'
  || hoverTree.props.style.overflowWrap !== 'anywhere'
  || hoverTree.props.style.fontSize !== '12px'
  || hoverTree.props.style.lineHeight !== '16px') {
  throw new Error('hover details must use the host secondary-line presentation')
}
const otherHoverTree = hoverComponent({ itemId: 'hover1', useSessions: useHoverSessions })
if (!otherHoverTree || otherHoverTree.children[0] !== 'flash/st/deepseek-flash · medium') {
  throw new Error('hover details must not reuse another subagent model')
}
const longHoverTree = hoverComponent({ itemId: 'long0', useSessions: useHoverSessions })
if (!longHoverTree || longHoverTree.children[0] !== 'impl/st/' + longModelName) {
  throw new Error('hover details must preserve the complete long model route')
}
const missingHoverTree = hoverComponent({ itemId: 'missing0', useSessions: useHoverSessions })
const externalHoverTree = hoverComponent({ itemId: 'external0', useSessions: useHoverSessions })
if (missingHoverTree !== null || externalHoverTree !== null) {
  throw new Error('hover details must stay absent without a model and for external subagents')
}
const externalWithModelTree = hoverComponent({
  itemId: 'external0',
  useSessions: (selector) => selector({
    projectionsBySession: {
      root0: { values: { subagentCatalog: [{ id: 'external0', mode: 'external' }] } },
      external0: {
        values: {
          modelSelection: {
            next: { provider: 'impl', model: 'st/glm-5.3', reasoningEffort: 'high' },
            lastUsed: null,
          },
        },
      },
    },
  }),
})
if (externalWithModelTree !== null) {
  throw new Error('hover details must never render for an external subagent even with a model record')
}
const hoverRefreshes = []
ctx.sessions.refreshProjections = async (sessionId) => { hoverRefreshes.push(sessionId) }
for (const effect of effectBodies.slice(hoverEffectStart)) effect()()
if (JSON.stringify(hoverRefreshes) !== JSON.stringify(['missing0'])) {
  throw new Error('hover details must refresh only the missing local projection once: '
    + JSON.stringify(hoverRefreshes))
}

// --- host selector probe: defer to the native selector where it covers ---
// A remote face exposing subagents.selectModelByUser marks hosts from
// 0.2.3-alpha.3, whose own selector covers continuable subagents: the label
// must hide for them there and keep showing for one-shot subagents. Without
// the face (older hosts) the earlier assertions already cover the label.
const injectRemote = (remote) => {
  const disposers = []
  for (const { names, callback } of remoteInjections) {
    if (names.length !== 1 || names[0] !== 'remote') {
      throw new Error('probe must inject only the remote service: ' + JSON.stringify(names))
    }
    callback({ remote, effect: (fn) => { disposers.push(fn()) } })
  }
  return () => { for (const dispose of disposers) dispose() }
}
const disposeNative = injectRemote({
  subagents: { selectModelByUser: async () => ({ ok: true, value: undefined }) },
})
const coveredTree = labelComponent({
  sessionId: 's0',
  useSession,
  useProjection: useProjectionWith('st/glm-5.3'),
})
if (coveredTree !== null) {
  throw new Error('label must hide for a continuable subagent the host selector covers')
}
const oneShotSession = (selector) => selector({
  subagent: { address: { parentSessionId: 'p0', childSessionId: 's1', mode: 'one-shot' } },
})
const oneShotTree = labelComponent({
  sessionId: 's1',
  useSession: oneShotSession,
  useProjection: useProjectionWith('st/glm-5.3'),
})
if (!oneShotTree || oneShotTree.tag !== 'span') {
  throw new Error('label must keep covering a one-shot subagent beside the host selector')
}
disposeNative()

// --- DSH 0.2.3 Session panel: the host has no keyed hover-details slot ---
// There the card is the shared PanelDetails factory, so the plugin pairs the
// hovered tree row with its catalog entry and appends the model line to the
// open [data-session-panel-details] card. Native 0.3/0.4 hosts must never run
// this DOM path.
const legacyState = {
  projectionsBySession: {
    legacyRoot: {
      values: {
        subagentCatalog: [
          { id: 'lc1', mode: 'continuable', name: 'legacy1', label: 'Legacy One' },
          { id: 'lc2', mode: 'one-shot', name: 'legacy2', label: 'Legacy Two' },
          { id: 'lc3', mode: 'external', name: 'ext', label: 'External Task' },
          { id: 'lc4', mode: 'continuable', name: 'legacy4', label: 'Missing Model' },
        ],
      },
    },
    lc1: {
      values: {
        modelSelection: {
          next: { provider: 'impl', model: 'st/glm-5.3', reasoningEffort: 'high' },
          lastUsed: null,
        },
      },
    },
    lc2: {
      values: {
        modelSelection: {
          next: null,
          lastUsed: { provider: 'flash', model: 'st/deepseek-flash', reasoningEffort: 'medium' },
        },
      },
    },
    lc3: { values: {} },
    lc4: { values: {} },
  },
  byId: { legacyRoot: { origin: 'root' } },
}
const useLegacySessions = (selector) => selector(legacyState)
const useLegacySession = (selector) => selector({ subagent: null })
const makeLegacyRow = (labelText, anchorName) => {
  const wrapper = element('span')
  wrapper.style.anchorName = anchorName
  const row = element('div')
  row.setAttribute('role', 'treeitem')
  const clickarea = element('div')
  const activity = element('span')
  const content = element('span')
  const label = element('span')
  label.appendChild(textNode(labelText))
  content.appendChild(label)
  clickarea.appendChild(activity)
  clickarea.appendChild(content)
  row.appendChild(clickarea)
  wrapper.appendChild(row)
  const node = element('div')
  node.appendChild(wrapper)
  return { node, wrapper, row }
}
const makeLegacyCard = (anchorName, titleText, ownerName) => {
  const cardDiv = element('div')
  if (anchorName !== undefined) cardDiv.style.positionAnchor = anchorName
  const details = element('div')
  details.setAttribute('data-session-panel-details', '')
  const title = element('div')
  title.textContent = titleText
  details.appendChild(title)
  if (ownerName !== undefined) {
    const line = element('div')
    line.textContent = '名称: ' + ownerName
    details.appendChild(line)
  }
  const status = element('div')
  const dot = element('span')
  dot.setAttribute('data-state', 'ongoing')
  status.appendChild(dot)
  const statusText = element('span')
  statusText.textContent = '正在运行 · 可继续'
  status.appendChild(statusText)
  details.appendChild(status)
  const facts = element('div')
  const fact = element('span')
  fact.setAttribute('data-fact', 'tokens')
  fact.textContent = '2.5M tok'
  facts.appendChild(fact)
  details.appendChild(facts)
  cardDiv.appendChild(details)
  return { cardDiv, details, title, status, facts }
}
const legacyTree = element('div')
legacyTree.setAttribute('role', 'tree')
const legacyRows = {
  lc1: makeLegacyRow('Legacy One', '--dsh-hover-card-l1'),
  lc2: makeLegacyRow('Legacy Two', '--dsh-hover-card-l2'),
  lc3: makeLegacyRow('External Task', '--dsh-hover-card-l3'),
  lc4: makeLegacyRow('Missing Model', '--dsh-hover-card-l4'),
}
// 0.2.3 renders rows sorted by activity/update time, not in catalog order.
for (const id of ['lc2', 'lc4', 'lc1', 'lc3']) legacyTree.appendChild(legacyRows[id].node)
const legacySection = element('div')
legacySection.setAttribute('data-session-panel-section', 'subagents')
legacySection.appendChild(legacyTree)
legacySections = [legacySection]
openPanel = null
const card1 = makeLegacyCard('--dsh-hover-card-l1', 'Legacy One', 'legacy1')
const card2 = makeLegacyCard('--dsh-hover-card-l2', 'Legacy Two', 'legacy2')
const card3 = makeLegacyCard('--dsh-hover-card-l3', 'External Task', 'ext')
const card4 = makeLegacyCard('--dsh-hover-card-l4', 'Missing Model', 'legacy4')
legacyCards = [card1.details]
const legacyRefreshes = []
ctx.sessions.refreshProjections = async (sessionId) => { legacyRefreshes.push(sessionId) }
let legacyCleanup = null
const runLegacyHeader = () => {
  if (legacyCleanup !== null) legacyCleanup()
  const start = effectBodies.length
  const tree = actionsComponent({
    sessionId: 'legacyRoot',
    useSessions: useLegacySessions,
    useSession: useLegacySession,
  })
  if (tree !== null) throw new Error('actions component must render nothing')
  for (const effect of effectBodies.slice(start)) {
    const cleanup = effect()
    if (typeof cleanup === 'function') legacyCleanup = cleanup
  }
}
// Native slot active (0.3/0.4): the legacy DOM path must stay off.
runLegacyHeader()
if (card1.details.querySelector('[data-subagent-model-hover]') !== null) {
  throw new Error('the legacy DOM path must not run while the native hover slot is active')
}
// Slot unavailable (0.2.3): the open card gets the hovered row's model line.
if (typeof nativeHoverDispose !== 'function') throw new Error('native hover slot disposer missing')
nativeHoverDispose()
runLegacyHeader()
const legacyLine1 = card1.details.querySelector('[data-subagent-model-hover]')
if (legacyLine1 === null || legacyLine1.textContent !== 'impl/st/glm-5.3 · high') {
  throw new Error('0.2.3 hover card must show the hovered row model route, got: '
    + JSON.stringify(legacyLine1 && legacyLine1.textContent))
}
const order = card1.details.children.map(child => child === legacyLine1 ? 'model'
  : child === card1.title ? 'title' : child === card1.status ? 'status' : child === card1.facts ? 'facts' : 'line')
if (JSON.stringify(order) !== JSON.stringify(['title', 'line', 'status', 'model', 'facts'])) {
  throw new Error('0.2.3 hover model line must sit after the description/status and before usage: '
    + JSON.stringify(order))
}
if (!String(legacyLine1.style.cssText).includes('--dsw-alias-hovercard-label-secondary')
  || !String(legacyLine1.style.cssText).includes('font-size:12px')
  || !String(legacyLine1.style.cssText).includes('line-height:16px')
  || !String(legacyLine1.style.cssText).includes('overflow-wrap:anywhere')) {
  throw new Error('0.2.3 hover model line must use the host hover-card secondary line style: '
    + legacyLine1.style.cssText)
}
if (JSON.stringify(legacyRefreshes) !== JSON.stringify(['lc4'])) {
  throw new Error('legacy hover sync must refresh only the local subagent missing a model: '
    + JSON.stringify(legacyRefreshes))
}
// Moving to another row swaps the card; the new card gets its own model.
legacyCards = [card2.details]
fireMutations()
const legacyLine2 = card2.details.querySelector('[data-subagent-model-hover]')
if (legacyLine2 === null || legacyLine2.textContent !== 'flash/st/deepseek-flash · medium') {
  throw new Error('0.2.3 hover card must follow the hovered row to its own model')
}
fireMutations()
if (card2.details.querySelectorAll('[data-subagent-model-hover]').length !== 1) {
  throw new Error('0.2.3 hover sync must not duplicate the injected model line')
}
// External and missing-record rows add no line.
legacyCards = [card3.details]
fireMutations()
if (card3.details.querySelector('[data-subagent-model-hover]') !== null) {
  throw new Error('0.2.3 external subagent must not show a hover model line')
}
legacyCards = [card4.details]
fireMutations()
if (card4.details.querySelector('[data-subagent-model-hover]') !== null) {
  throw new Error('0.2.3 subagent without a recorded model must not show a hover model line')
}
// A card whose title does not match the paired row is left untouched.
const cardWrong = makeLegacyCard('--dsh-hover-card-l1', 'Some Other Card', 'other')
legacyCards = [cardWrong.details]
fireMutations()
if (cardWrong.details.querySelector('[data-subagent-model-hover]') !== null) {
  throw new Error('0.2.3 hover sync must not inject into a card whose title does not match')
}
// Pointer tracking covers cards without CSS-anchor-position metadata.
const cardPointer = makeLegacyCard(undefined, 'Legacy Two', 'legacy2')
legacyCards = [cardPointer.details]
dispatchPointerOver(legacyRows.lc2.row)
const pointerLine = cardPointer.details.querySelector('[data-subagent-model-hover]')
if (pointerLine === null || pointerLine.textContent !== 'flash/st/deepseek-flash · medium') {
  throw new Error('0.2.3 hover sync must map a pointer-hovered row without anchor metadata')
}
if (typeof legacyCleanup === 'function') legacyCleanup()
legacySections = []
legacyCards = []

const manifest = JSON.parse(fs.readFileSync(base + '/package.json', 'utf8'))
if (manifest.name !== def.id) throw new Error('manifest name must equal the client module id')
if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(manifest.version)) {
  throw new Error('manifest version is not semver: ' + manifest.version)
}
if (manifest.engines.dsh !== '>=0.2.2-rc.1 <0.5.0') {
  throw new Error('engines.dsh must cover both the 0.2.x and 0.4.x lines, got: '
    + JSON.stringify(manifest.engines.dsh))
}
for (const locale of ['en', 'zh', 'ja', 'es', 'fr', 'de', 'ru', 'pt']) {
  const json = JSON.parse(fs.readFileSync(`${base}/locale/${locale}.json`, 'utf8'))
  if (!json.meta.title || !json.meta.description) throw new Error('locale check failed: ' + locale)
  if (json.meta.detail !== undefined && !fs.existsSync(`${base}/${json.meta.detail}`)) {
    throw new Error('locale ' + locale + ' names a missing detail file: ' + json.meta.detail)
  }
}
console.log('client.js OK: registrations, renders, effects, ancestor-chain candidates, label verification, model names on both rows, right-aligned badge lines')
console.log('third seat OK: subagent-window model label, last-segment short name without JS truncation, root-session and no-selection hiding')
console.log('session-panel hover OK: exact itemId mapping, full model route, missing-local refresh, external hiding')
console.log('DSH 0.2.3 hover OK: DOM fallback pairs the hovered row, appends the route before usage, hides external/missing, refreshes once, and stays off beside the native slot')
console.log('manifest + 8 locales OK')
