import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createComponentLoader, createComponentRenderer, walk } from './helpers/componentRuntime.mjs'

const Shell = createComponentLoader()('components/CardBox/CardShell.vue').default

function mount(props = {}) {
  const events = [], view = createComponentRenderer()
  const app = view.renderer.createApp({ render: () => vue.h(Shell, { ...props, onClick: event => events.push(event) }, {
    default: () => [vue.h('button', { class: 'nested-button' }), vue.h('section', { class: 'nested-summary' })],
  }) })
  app.mount(view.root)
  const shell = walk(view.root, node => node.props.class?.includes('card-shell'))[0]
  return { app, shell, events }
}

function keyEvent(key, target, currentTarget) {
  let prevented = false
  return { key, target, currentTarget, preventDefault() { prevented = true }, get prevented() { return prevented } }
}

test('CardShell triggers and prevents only its own Enter and Space keys', t => {
  const view = mount()
  t.after(() => view.app.unmount())
  for (const key of ['Enter', ' ']) {
    const event = keyEvent(key, view.shell, view.shell)
    view.shell.props.onKeydown(event)
    assert.equal(event.prevented, true)
  }
  assert.equal(view.events.length, 2)
})

test('nested button and summary keys do not become card interactions', t => {
  const view = mount()
  t.after(() => view.app.unmount())
  for (const className of ['nested-button', 'nested-summary']) {
    const child = walk(view.shell, node => node.props.class === className)[0]
    for (const key of ['Enter', ' ']) {
      const event = keyEvent(key, child, view.shell)
      view.shell.props.onKeydown(event)
      assert.equal(event.prevented, false)
    }
  }
  assert.equal(view.events.length, 0)
})

test('disabled cards remain inert for mouse and root keyboard input', t => {
  const view = mount({ disabled: true })
  t.after(() => view.app.unmount())
  view.shell.props.onClick({})
  const event = keyEvent('Enter', view.shell, view.shell)
  view.shell.props.onKeydown(event)
  assert.equal(event.prevented, true)
  assert.equal(view.events.length, 0)
})
