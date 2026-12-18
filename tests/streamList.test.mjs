import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { effectScope, h, nextTick, ref } from 'vue'
import { Subject, of } from 'rxjs'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, walk, textContent } from './helpers/componentRuntime.mjs'

function fixture(t) {
  const previousRaf = globalThis.requestAnimationFrame, previousCancel = globalThis.cancelAnimationFrame
  const frames = new Map(), visibility = ref('visible'), scope = effectScope()
  let sequence = 0
  globalThis.requestAnimationFrame = callback => { frames.set(++sequence, callback); return sequence }
  globalThis.cancelAnimationFrame = id => frames.delete(id)
  const load = createDashboardLoader({ '@vueuse/core': { useDocumentVisibility: () => visibility } })
  t.after(() => { scope.stop(); globalThis.requestAnimationFrame = previousRaf; globalThis.cancelAnimationFrame = previousCancel })
  return { scope, frames, visibility, load, frame: () => {
    const pending = [...frames]; frames.clear()
    for (const [, callback] of pending) callback()
  } }
}
const chunk = (ids, cursor, hasMore = true) => ({ items: ids.map(id => ({ id })), cursor, hasMore })

test('finite streaming batches publish once per frame and retry the last committed cursor after partial failure', async t => {
  const f = fixture(t), calls = []
  const { useStreamList } = f.load('hooks/useStreamList.ts')
  const list = f.scope.run(() => useStreamList({ query: '', key: item => item.id, load(query, cursor, signal) {
    const source = new Subject(); calls.push({ query, cursor, signal, source }); return source
  } }))
  const first = list.refresh()
  calls[0].source.next(chunk(['a'], 1)); await nextTick()
  calls[0].source.next(chunk(['b'], 1)); await nextTick()
  assert.deepEqual(list.items.value, [])
  assert.equal(f.frames.size, 1)
  f.frame(); await nextTick()
  assert.deepEqual(list.items.value.map(item => item.id), ['a', 'b'])
  calls[0].source.complete(); await first
  const append = list.loadMore()
  assert.equal(calls[1].cursor, 1)
  calls[1].source.next(chunk(['c'], 2))
  calls[1].source.error(new Error('disconnected')); await append
  assert.deepEqual(list.items.value.map(item => item.id), ['a', 'b', 'c'])
  assert.equal(list.loading.value, false)
  assert.match(list.error.value.message, /disconnected/)
  const retry = list.loadMore()
  assert.equal(calls[2].cursor, 1)
  calls[2].source.next(chunk(['c', 'd'], 2, false)); calls[2].source.complete(); await retry
  assert.deepEqual(list.items.value.map(item => item.id), ['a', 'b', 'c', 'd'])
  assert.equal(list.error.value, undefined)
  await list.loadMore(); assert.equal(calls.length, 3)
})

test('query, security context and scope disposal abort old promises and settle pending callers', async t => {
  const f = fixture(t), context = ref('one'), calls = []
  const { useStreamList } = f.load('hooks/useStreamList.ts')
  const list = f.scope.run(() => useStreamList({ query: '', context: () => context.value, key: item => item.id,
    load(query, cursor, signal) { return new Promise(resolve => calls.push({ query, cursor, signal, resolve })) } }))
  const first = list.refresh('old')
  const second = list.refresh('new'); await first
  assert.equal(calls[0].signal.aborted, true)
  calls[0].resolve(chunk(['obsolete'], 1, false)); await nextTick()
  assert.deepEqual(list.items.value, [])
  calls[1].resolve(chunk(['current'], 1)); await second
  context.value = 'two'
  assert.deepEqual(list.items.value, [])
  const pending = list.loadMore()
  assert.equal(calls.length, 3)
  f.scope.stop(); await pending
  assert.equal(calls[2].signal.aborted, true)
  calls[2].resolve(chunk(['late'], 2)); await nextTick()
  assert.deepEqual(list.items.value, [])
  assert.equal(list.loading.value, false)
  await list.refresh(); assert.equal(calls.length, 3)
})

test('hiding cancels queued records and resumes the interrupted finite batch on return', async t => {
  const f = fixture(t), calls = []
  const { useStreamList } = f.load('hooks/useStreamList.ts')
  const list = f.scope.run(() => useStreamList({ query: '', key: item => item.id, load(_query, cursor, signal) {
    const source = new Subject(); calls.push({ cursor, signal, source }); return source
  } }))
  const pending = list.refresh()
  calls[0].source.next(chunk(['hidden'], 1))
  f.visibility.value = 'hidden'; await pending
  assert.equal(calls[0].signal.aborted, true)
  assert.equal(f.frames.size, 0)
  assert.equal(list.loading.value, false)
  f.visibility.value = 'visible'
  assert.equal(calls.length, 2)
  assert.equal(calls[1].cursor, undefined)
  calls[1].source.next(chunk(['current'], 1, false)); calls[1].source.complete()
  assert.deepEqual(list.items.value.map(item => item.id), ['current'])
})

test('synchronous failures and empty completion finish loading without unhandled rejection', async t => {
  const f = fixture(t), { useStreamList } = f.load('hooks/useStreamList.ts')
  let fail = true
  const list = f.scope.run(() => useStreamList({ query: '', key: item => item.id, load() {
    if (fail) throw new Error('invalid source')
    return of()
  } }))
  await list.refresh(); assert.match(list.error.value.message, /invalid source/)
  assert.equal(list.loading.value, false)
  fail = false; await list.refresh()
  assert.equal(list.hasMore.value, false)
  assert.equal(list.error.value, undefined)
})

test('frame delivery stays bounded, keeps order and flushes before termination', t => {
  const f = fixture(t), { bufferOnFrame } = f.load('utils/streamFrame.ts'), source = new Subject(), batches = [], order = []
  source.pipe(bufferOnFrame()).subscribe({ next(values) { batches.push(values); order.push('data') }, error() { order.push('error') } })
  for (let index = 0; index < 1000; index++) source.next(index)
  assert.deepEqual(batches.map(values => values.length), [256, 256, 256])
  assert.equal(f.frames.size, 1)
  source.error(new Error('ended'))
  assert.deepEqual(batches.flat(), Array.from({ length: 1000 }, (_, i) => i))
  assert.equal(order.at(-1), 'error')
  assert.equal(f.frames.size, 0)
})

test('visible subscriptions debounce demand, preserve results and cancel frames on context changes and disposal', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const f = fixture(t), demand = ref('first'), calls = [], received = []
  const { useVisibleSubscription } = f.load('hooks/useVisibleSubscription.ts')
  const stream = f.scope.run(() => useVisibleSubscription({ key: () => demand.value,
    source(signal) { const source = new Subject(); calls.push({ key: demand.value, source, signal }); return source },
    next: values => received.push(...values),
  }))
  t.mock.timers.tick(150); demand.value = 'final'; t.mock.timers.tick(199)
  assert.equal(calls.length, 0)
  t.mock.timers.tick(1); assert.deepEqual(calls.map(call => call.key), ['final'])
  for (let value = 0; value < 84; value++) { calls[0].source.next(value); await nextTick() }
  assert.equal(received.length, 0); assert.equal(f.frames.size, 1)
  f.frame(); assert.deepEqual(received, Array.from({ length: 84 }, (_, i) => i))
  calls[0].source.next('obsolete'); demand.value = 'other'
  assert.equal(calls[0].signal.aborted, true); assert.equal(f.frames.size, 0)
  t.mock.timers.tick(200)
  calls[1].source.next('hidden'); f.visibility.value = 'hidden'
  assert.equal(calls[1].signal.aborted, true); assert.equal(stream.pending.value, false)
  f.scope.stop(); stream.refresh(); t.mock.timers.tick(1000)
  assert.equal(calls.length, 2)
  assert.equal(received.length, 84)
})

test('StreamList keeps records on append error, shares feedback and stops automatic empty-progress loops', async t => {
  const height = ref(120), ranges = [], events = []
  const shell = { setup: (_props, { slots }) => () => h('div', [slots.default?.(), slots.action?.()]) }
  const VirtualScroll = { props: ['data', 'itemHeight'], setup(props, { slots, emit, expose }) {
    let top = 0
    expose({ scrollTo: value => { top = value }, getScrollTop: () => top })
    emit('rangeChange', { start: 0, end: 2 })
    return () => h('div', [props.data.map(row => slots.renderItem?.(row)), slots.footer?.()])
  } }
  const load = createDashboardLoader({
    '@vueuse/core': { useElementSize: () => ({ height }) },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'ant-design-vue': { Alert: { props: ['message'], setup: (props, { slots }) => () => h('div', [props.message, slots.action?.()]) },
      Button: { setup: (_props, { slots }) => () => h('button', slots.default?.()) }, Empty: { props: ['description'], setup: props => () => h('div', props.description) },
      Skeleton: shell, Spin: shell },
    '../VirtualScroll/index.vue': { default: VirtualScroll, __esModule: true },
  })
  const StreamList = load('components/StreamList/index.vue').default
  const state = ref({ data: [], loading: true, error: false, hasMore: true }), component = ref()
  const view = createComponentRenderer(), app = view.renderer.createApp({ setup: () => () => h(StreamList, {
    ...state.value, ref: component, itemHeight: 50, role: 'list', onRangeChange: range => ranges.push(range),
    onLoadMore: () => events.push('more'), onRetry: () => events.push('retry'),
  }, { renderItem: row => h('span', row.id), initial: () => h('b', 'Initial loading') }) })
  t.after(() => app.unmount()); app.mount(view.root)
  assert.match(textContent(view.root), /Initial loading/)
  state.value = { data: [{ id: 'a' }], loading: false, error: false, hasMore: true }; await nextTick()
  assert.deepEqual(events, ['more'])
  state.value.loading = true; await nextTick(); state.value.loading = false; await nextTick()
  assert.deepEqual(events, ['more'])
  state.value.error = true; await nextTick()
  assert.match(textContent(view.root), /aStreamList.failed/)
  walk(view.root, node => node.type === 'button')[0].props.onClick(); assert.equal(events.at(-1), 'retry')
  component.value.scrollTo(42); assert.equal(component.value.getScrollTop(), 42)
  assert.deepEqual(ranges[0], { start: 0, end: 2 })
})

test('shared list feedback has matching Chinese, English and Japanese resources', () => {
  const keys = ['failed', 'retry', 'empty', 'loadingMore', 'loadMore', 'end'].map(key => `StreamList.${key}`)
  for (const language of ['zh', 'en', 'ja']) {
    const messages = JSON.parse(readFileSync(new URL(`../src/locales/lang/${language}.json`, import.meta.url), 'utf8'))
    for (const key of keys) assert.ok(messages[key], `${language}: ${key}`)
  }
})
