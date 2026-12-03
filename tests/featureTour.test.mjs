import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { transformSync } from 'esbuild'
import * as vue from 'vue'

const require = createRequire(import.meta.url)
const code = transformSync(readFileSync(new URL('../src/components/FeatureTour/useFeatureTour.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'cjs' }).code
const renderer = vue.createRenderer({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null })
const flush = async () => { for (let i = 0; i < 6; i++) await vue.nextTick() }

function mount(t) {
  class Element {
    isConnected = true; visible = true; disabled = false; focused = 0
    scrollTop = 70; scrollLeft = 12; parentElement = null
    rect = { left: 20, right: 80, top: 20, bottom: 50 }
    css = { overflowX: 'visible', overflowY: 'visible', visibility: 'visible' }
    getBoundingClientRect() { return this.rect }
    getClientRects() { return this.visible ? [{}] : [] }
    matches() { return this.disabled }
    focus() { this.focused++ }
  }
  const original = { document: globalThis.document, window: globalThis.window, getComputedStyle: globalThis.getComputedStyle, HTMLElement: globalThis.HTMLElement, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame }
  const trigger = new Element(), next = new Element(), content = new Element(), elements = new Map(), events = new Map()
  globalThis.HTMLElement = Element
  globalThis.window = { innerWidth: 390, innerHeight: 844 }
  globalThis.getComputedStyle = element => element.css
  globalThis.requestAnimationFrame = callback => { queueMicrotask(callback); return 1 }
  globalThis.cancelAnimationFrame = () => {}
  globalThis.document = { activeElement: trigger, querySelector: () => next }
  const host = vue.ref({ querySelectorAll: selector => elements.get(selector) || [] })
  const definitions = vue.ref(['one', 'two', 'three', 'four'].map(id => ({ target: id, title: id, description: `${id} description` })))
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => {
    if (name === 'vue-i18n') return { useI18n: () => ({ t: key => key }) }
    if (name === '@vueuse/core') return { useEventListener: (name, handler) => events.set(name, handler) }
    return require(name)
  }, module, module.exports)
  let tour
  const app = renderer.createApp({ setup() { tour = module.exports.useFeatureTour(host, definitions); return () => null } })
  app.mount({})
  t.after(async () => { app.unmount(); await flush(); Object.assign(globalThis, original) })
  return { tour, definitions, content, trigger, next, events, add(id, options = {}) {
    const element = Object.assign(new Element(), { parentElement: content }, options)
    elements.set(id, [...(elements.get(id) || []), element]); return element
  } }
}

test('tour skips missing, hidden and disabled controls and chooses the first available repeated target', async t => {
  const h = mount(t)
  h.add('one', { visible: false }); const one = h.add('one')
  h.add('two', { disabled: true }); h.add('three', { visible: false })
  h.tour.start(); await flush()
  assert.equal(h.tour.open.value, true)
  assert.deepEqual(h.tour.steps.value.map(step => step.title), ['one'])
  assert.equal(h.tour.steps.value[0].target, one)
  assert.equal(h.tour.steps.value[0].nextButtonProps.children(), 'finish')
  assert.equal(h.next.focused, 1)
})

test('Escape restores scroll in both axes and entry focus without changing the definitions', async t => {
  const h = mount(t), before = JSON.stringify(h.definitions.value)
  h.add('one'); h.tour.start(); await flush()
  h.content.scrollTop = 400; h.content.scrollLeft = 80
  let prevented = false, stopped = false
  h.events.get('keydown')({ key: 'Escape', preventDefault() { prevented = true }, stopImmediatePropagation() { stopped = true } })
  await flush()
  assert.equal(h.tour.open.value, false)
  assert.equal(h.content.scrollTop, 70); assert.equal(h.content.scrollLeft, 12)
  assert.equal(h.trigger.focused, 1)
  assert.equal(JSON.stringify(h.definitions.value), before)
  assert.equal(prevented && stopped, true)
})

test('definition changes end a tour, and a restart resolves fresh DOM targets', async t => {
  const h = mount(t)
  h.add('one'); const two = h.add('two')
  h.tour.start(); await flush()
  h.definitions.value = [{ target: 'two', title: 'new context', description: 'new' }]; await flush()
  assert.equal(h.tour.open.value, false)
  h.tour.start(); await flush()
  assert.equal(h.tour.current.value, 0)
  assert.equal(h.tour.steps.value[0].target, two)
})

test('an empty workspace does not open a tour', async t => {
  const h = mount(t)
  h.tour.start(); await flush()
  assert.equal(h.tour.open.value, false)
  assert.equal(h.tour.steps.value.length, 0)
})

test('tour skips offscreen and ancestor-clipped graph targets and enables native overflow correction', async t => {
  const h = mount(t)
  h.add('one', { rect: { left: 401, right: 429, top: 400, bottom: 428 } })
  const visible = h.add('one', { rect: { left: 57, right: 85, top: 550, bottom: 578 } })
  h.content.css.overflowX = 'hidden'
  h.content.rect = { left: 40, right: 350, top: 360, bottom: 800 }
  h.add('two', { rect: { left: 360, right: 388, top: 400, bottom: 428 } })
  h.tour.start(); await flush()
  assert.deepEqual(h.tour.steps.value.map(step => step.title), ['one'])
  assert.equal(h.tour.steps.value[0].target, visible)
  assert.deepEqual(h.tour.popupAlign.overflow, { adjustX: true, adjustY: true })
})
