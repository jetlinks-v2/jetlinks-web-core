import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, nextTick, ref } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

function contentBox(width, conditionsWidth, scrollWidth = conditionsWidth) {
  const content = {
    clientWidth: width, conditionsWidth, scrollWidth, scrollLeft: 0,
    getBoundingClientRect: () => ({ left: 0, right: content.clientWidth }),
    querySelectorAll: () => content.conditionsWidth ? [{ getBoundingClientRect: () => ({ right: content.conditionsWidth }) }] : [],
  }
  return content
}

test('overflow floats only while editing and keeps portaled option editing open', async t => {
  const callbacks = []
  const load = createDashboardLoader({ '@vueuse/core': { useResizeObserver: (_, callback) => callbacks.push(callback) } })
  const { useConditionOverflow } = load('components/ConditionFilter/useConditionOverflow.ts')
  const scope = effectScope(), enabled = ref(false), panelsOpen = ref(false), label = ref('条件')
  const content = ref(contentBox(240, 600)), shell = ref({ contains: () => false, querySelector: () => null })
  const state = scope.run(() => useConditionOverflow({ enabled, content, shell, label, panelsOpen }))
  t.after(() => scope.stop())
  await nextTick()
  assert.equal(state.showSummary.value, false)
  enabled.value = true; await nextTick(); await nextTick()
  assert.equal(state.showSummary.value, true)
  state.focused.value = true; await nextTick()
  assert.equal(state.expanded.value, true)
  content.value.scrollWidth = content.value.conditionsWidth = 240; callbacks[0](); await nextTick()
  assert.equal(state.expanded.value, true)
  panelsOpen.value = true; state.focusOut({ relatedTarget: {} }); await nextTick()
  assert.equal(state.expanded.value, true)
  panelsOpen.value = false; await nextTick(); await nextTick()
  assert.equal(state.expanded.value, false)
  assert.equal(state.showSummary.value, false)
})

test('a visible condition does not get an overflow prompt just because its empty input needs more room', async t => {
  const load = createDashboardLoader({ '@vueuse/core': { useResizeObserver() {} } })
  const { useConditionOverflow } = load('components/ConditionFilter/useConditionOverflow.ts')
  const scope = effectScope(), content = ref(contentBox(240, 180, 304))
  const shell = ref({ contains: () => false, querySelector: () => null })
  const state = scope.run(() => useConditionOverflow({ enabled: true, content, shell, label: 'Temperature > 40', panelsOpen: false }))
  t.after(() => scope.stop())
  await nextTick(); await nextTick()
  assert.equal(state.showSummary.value, false)
  assert.equal(state.expanded.value, false)
  state.focused.value = true; await nextTick()
  assert.equal(state.expanded.value, true, 'adding a condition still gets enough editing space')
  state.finish(); await nextTick(); await nextTick()
  assert.equal(state.showSummary.value, false)
  assert.equal(state.expanded.value, false)
})

test('the expand control does not cause its own overflow and disappears when the conditions fit', async t => {
  const load = createDashboardLoader({ '@vueuse/core': { useResizeObserver() {} } })
  const { useConditionOverflow } = load('components/ConditionFilter/useConditionOverflow.ts')
  const scope = effectScope(), content = ref(contentBox(160, 260, 384))
  const more = ref({ getBoundingClientRect: () => ({ right: 240 }) })
  const state = scope.run(() => useConditionOverflow({ enabled: true, content, more, shell: ref(), label: 'Two conditions', panelsOpen: false }))
  t.after(() => scope.stop())
  await nextTick(); await nextTick()
  assert.equal(state.showSummary.value, true)
  content.value.conditionsWidth = 230
  state.measure(); await nextTick()
  assert.equal(state.showSummary.value, false, 'the prompt reserves no space when checking whether conditions fit')
  more.value = undefined; content.value.clientWidth = 240
  state.measure(); await nextTick()
  assert.equal(state.showSummary.value, false)
  content.value.conditionsWidth = 0
  state.measure(); await nextTick()
  assert.equal(state.showSummary.value, false, 'empty editors are not hidden conditions')
})
