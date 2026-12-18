import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import test from 'node:test'
import { transformSync } from 'esbuild'
import { compileScript, parse } from 'vue/compiler-sfc'
import { createRenderer, markRaw, nextTick } from 'vue'

const filename = resolve(import.meta.dirname, '../src/components/ConditionFilter/ConditionFieldHelp.vue')
const script = compileScript(parse(readFileSync(filename, 'utf8'), { filename }).descriptor, { id: 'field-help' })
const module = { exports: {} }
new Function('require', 'module', 'exports', transformSync(script.content, { loader: 'ts', format: 'cjs' }).code)(createRequire(import.meta.url), module, module.exports)
const component = module.exports.default
component.render = () => null
const renderer = createRenderer({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null,
})

test('Tab enters help, focused content stays open, and Escape restores the actual trigger', async () => {
  const previousElement = globalThis.HTMLElement
  const previousDocument = globalThis.document
  globalThis.document = { activeElement: null }
  globalThis.HTMLElement = class { focus() { document.activeElement = this } }
  const app = renderer.createApp(component, { field: { dataIndex: 'duration', title: '时长', help: () => null } })
  try {
    app.mount({})
    const state = app._instance.setupState
    const trigger = markRaw(new HTMLElement()); const link = markRaw(new HTMLElement())
    state.setTrigger(trigger)
    state.content = { querySelector: () => link, contains: element => element === link }
    state.open = true
    let prevented = false
    assert.equal(state.onKeydown({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true } }), true)
    await nextTick(); assert.equal(prevented, true); assert.equal(document.activeElement, link)
    state.changeOpen(false); assert.equal(state.open, true)
    await state.close(); assert.equal(document.activeElement, trigger); assert.equal(state.open, false)
    assert.equal(state.onKeydown({ key: 'Tab', shiftKey: false }), false)
  } finally { app.unmount(); globalThis.HTMLElement = previousElement; globalThis.document = previousDocument }
})

test('fields without help keep native keyboard navigation', () => {
  const app = renderer.createApp(component, { field: { dataIndex: 'name', title: '名称' } })
  try {
    app.mount({})
    const state = app._instance.setupState
    state.open = true
    assert.equal(state.onKeydown({ key: 'Tab', shiftKey: false, preventDefault() { assert.fail('Native Tab must remain available') } }), false)
  } finally { app.unmount() }
})
