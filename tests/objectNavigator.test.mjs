import test from 'node:test'
import assert from 'node:assert/strict'
import { defineComponent, effectScope, h, nextTick, ref, shallowRef } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, walk } from './helpers/componentRuntime.mjs'

const flush = async () => { await nextTick(); await new Promise(setImmediate); await nextTick() }
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const rows = (offset = 0, count = 20) => Array.from({ length: count }, (_, i) => ({ id: String(offset + i), name: `水表 ${offset + i}` }))
function fixture(t, initial) {
  const scope = effectScope(), input = shallowRef(initial), identity = ref('operator-a'), visibility = ref('visible'), defaults = []
  const load = createDashboardLoader({
    '@vueuse/core': { useDocumentVisibility: () => visibility },
    '../../utils/request-context': { getRequestHeaders: () => ({ identity: identity.value }) },
    '../../data-capability/request': { useDataCapabilityRequest: () => undefined },
    '../../object-capability/api': { objectCapabilitiesApi: context => ({ queryObjects: async (...args) => { defaults.push({ context, args }); return { data: rows(0, 1), total: 1 } } }) },
  })
  const { useObjectNavigator } = load('components/ObjectNavigator/useObjectNavigator.ts')
  const state = scope.run(() => useObjectNavigator(() => input.value))
  t.after(() => scope.stop())
  return { state, input, scope, identity, visibility, defaults, load }
}

test('finite pages append only on demand, serialize loads and never request a separate count', async t => {
  const calls = [], page = deferred()
  const f = fixture(t, { type: 'device', source: { mode: 'list', query(query, signal) { calls.push({ query, signal }); return page.promise } } })
  assert.equal(calls.length, 1)
  void f.state.loadMore(); void f.state.loadMore()
  assert.equal(calls.length, 1)
  page.resolve({ data: rows(), hasMore: true }); await flush()
  assert.equal(f.state.objects.value.length, 20)
  assert.equal(calls.length, 1, 'receiving a page does not drain the remaining dataset')
  assert.equal(calls[0].query.pageSize, 20)
  assert.deepEqual(calls[0].query.sorts, [{ name: 'name', order: 'asc' }, { name: 'id', order: 'asc' }])
  f.input.value = { type: 'device', source: { mode: 'list', query: async query => ({ data: rows(query.pageIndex * 20), hasMore: query.pageIndex === 0 }) } }
  await flush(); await f.state.loadMore()
  assert.equal(f.state.objects.value.length, 40)
  assert.equal(f.state.hasMore.value, false)
  assert.equal(f.defaults.length, 0)
})

test('reference recovery joins the initial page and reuses an authorized row without duplicate IO', async t => {
  const page = deferred(), calls = []
  const f = fixture(t, { type: 'device', value: { type: 'device', id: '0' }, source: { mode: 'list', query(query) { calls.push(query); return page.promise } } })
  await flush(); assert.equal(calls.length, 1)
  page.resolve({ data: rows(0, 2), total: 2 }); await flush()
  assert.equal(f.state.resolution.value.status, 'ready')
  assert.equal(f.state.resolution.value.reference.type, 'device')
  assert.equal(calls.length, 1)
  assert.equal(f.state.select('1').id, '1')
  assert.equal(f.state.select('hidden'), undefined)
})

test('page-external references query once in the same source scope, without name matching', async t => {
  const calls = [], source = { mode: 'list', async query(query) {
    calls.push(query)
    return { data: query.terms[0]?.column === 'id' ? [{ id: 'saved', name: '同名水表' }] : [{ id: 'first', name: '同名水表' }], hasMore: false }
  } }
  const f = fixture(t, { type: 'device', value: { type: 'device', id: 'saved' }, source })
  await flush(); await f.state.resolveSelection()
  assert.equal(calls.length, 2)
  assert.equal(calls[1].pageSize, 1)
  assert.deepEqual(calls[1].terms, [{ column: 'id', termType: 'eq', value: 'saved' }])
  assert.deepEqual(f.state.rows.value.map(row => row.id), ['saved', 'first'])
  assert.equal(f.state.resolution.value.reference.type, 'device')
})

test('scoped unavailability and source failure preserve the saved identity and retry only the necessary read', async t => {
  let failed = false, allowed = false, calls = 0
  const value = { type: 'managed-object', id: 'pump-room' }
  const f = fixture(t, { type: value.type, value, source: { mode: 'list', async query(query) {
    calls++
    if (query.terms[0]?.column === 'id') { if (failed) throw Error('denied'); return { data: allowed ? [{ id: value.id }] : [] } }
    return { data: [], hasMore: false }
  } } })
  await flush(); assert.equal(f.state.resolution.value.status, 'unavailable')
  assert.deepEqual(f.input.value.value, value)
  failed = true; await f.state.resolveSelection(true)
  assert.equal(f.state.resolution.value.status, 'error')
  allowed = true; failed = false
  const before = calls; await f.state.retry()
  assert.equal(calls - before, 1)
  assert.equal(f.state.resolution.value.status, 'ready')
})

test('search uses remote pages, resets the cursor, and stops on an empty page even with a stale total', async t => {
  const calls = []
  const f = fixture(t, { type: 'device', source: { mode: 'list', async query(query) { calls.push(query); return { data: query.terms.length ? [] : rows(), total: 999 } } } })
  await flush(); f.state.keyword.value = '北区'; await f.state.search(); await flush()
  assert.equal(calls.at(-1).pageIndex, 0)
  assert.deepEqual(calls.at(-1).terms, [{ column: 'name', termType: 'like', value: '%北区%' }])
  assert.equal(f.state.hasMore.value, false)
  await f.state.loadMore(); assert.equal(calls.length, 2)
})

test('failed append retains rows and retries the uncommitted cursor without duplicate records', async t => {
  let fail = true; const pages = []
  const f = fixture(t, { type: 'device', source: { mode: 'list', async query(query) {
    pages.push(query.pageIndex)
    if (query.pageIndex && fail) throw Error('connection lost')
    return { data: rows(query.pageIndex * 20), hasMore: query.pageIndex === 0 }
  } } })
  await flush(); await f.state.loadMore()
  assert.equal(f.state.objects.value.length, 20)
  assert.ok(f.state.error.value)
  fail = false; await f.state.retry()
  assert.deepEqual(pages, [0, 1, 1])
  assert.equal(f.state.objects.value.length, 40)
})

test('scope and request identity changes cancel pages and recovery; late responses cannot escape their session', async t => {
  const calls = [], source = { mode: 'list', query(query, signal) { const request = deferred(); calls.push({ ...request, signal, query }); return request.promise } }
  const f = fixture(t, { type: 'device', value: { type: 'device', id: 'saved' }, source })
  calls[0].resolve({ data: [] }); await flush()
  assert.equal(calls.length, 2)
  f.identity.value = 'operator-b'
  assert.equal(calls[1].signal.aborted, true)
  assert.equal(f.state.objects.value.length, 0)
  calls[1].resolve({ data: [{ id: 'saved', name: 'private name' }] })
  calls[2].resolve({ data: [{ id: 'saved', name: 'new scope' }], hasMore: false }); await flush()
  assert.equal(f.state.resolution.value.row.name, 'new scope')
  const old = deferred(), oldSource = { mode: 'list', query: (_q, signal) => { calls.push({ signal }); return old.promise } }
  f.input.value = { type: 'device', source: oldSource }; const request = calls.at(-1)
  f.input.value = { type: 'device', source: { mode: 'list', query: async () => ({ data: [{ id: 'current' }] }) } }
  assert.equal(request.signal.aborted, true)
  old.resolve({ data: [{ id: 'obsolete' }] }); await flush()
  assert.deepEqual(f.state.objects.value.map(row => row.id), ['current'])
})

test('hidden documents pause finite page consumption and scope disposal aborts active requests', async t => {
  const calls = []
  const f = fixture(t, { type: 'device', source: { mode: 'list', query(_q, signal) { const request = deferred(); calls.push({ ...request, signal }); return request.promise } } })
  f.visibility.value = 'hidden'
  assert.equal(calls[0].signal.aborted, true)
  calls[0].resolve({ data: [{ id: 'hidden' }] }); await flush()
  assert.equal(f.state.objects.value.length, 0)
  f.visibility.value = 'visible'; assert.equal(calls.length, 2)
  f.scope.stop(); assert.equal(calls[1].signal.aborted, true)
  calls[1].resolve({ data: [{ id: 'late' }] }); await flush()
  assert.equal(f.state.objects.value.length, 0)
})

test('complete trees resolve locally, search without reloading, and preserve unavailable references', async t => {
  let calls = 0
  const f = fixture(t, { type: 'space', value: { type: 'space', id: 'room' }, source: { mode: 'tree', async load(signal) {
    calls++; assert.ok(signal instanceof AbortSignal)
    return [{ id: 'building', name: '办公楼', children: [{ id: 'room', name: '消防泵房' }] }]
  } } })
  await flush(); assert.equal(f.state.resolution.value.reference.id, 'room')
  f.state.keyword.value = '泵房'; await f.state.search()
  assert.equal(calls, 1)
  assert.equal(f.state.tree.value.index.get('room').parent, 'building')
  f.input.value = { ...f.input.value, value: { type: 'space', id: 'hidden' } }; await flush()
  assert.equal(f.state.resolution.value.status, 'unavailable')
  assert.equal(calls, 1)
})

test('hidden reference recovery waits for the resumed page instead of issuing a competing exact query', async t => {
  const calls = []
  const f = fixture(t, { type: 'device', value: { type: 'device', id: 'saved' }, source: { mode: 'list', query(query, signal) {
    const request = deferred(); calls.push({ ...request, query, signal }); return request.promise
  } } })
  f.visibility.value = 'hidden'; await flush()
  assert.equal(calls.length, 1)
  f.visibility.value = 'visible'
  calls[1].resolve({ data: [{ id: 'saved' }], hasMore: false }); await flush()
  assert.equal(calls.length, 2)
  assert.equal(f.state.resolution.value.status, 'ready')
})

test('the actual content component keeps scrolling with core, selects only on click, and retries append locally', async t => {
  let list, retries = 0
  const List = defineComponent({ props: ['data', 'loading', 'error', 'hasMore', 'itemHeight'], emits: ['loadMore', 'retry'], setup(props, { slots, emit }) {
    list = { props, emit }; return () => h('section', props.data.map(row => slots.renderItem(row)))
  } })
  const load = createDashboardLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '../StreamList/index.vue': { default: List, __esModule: true },
    '../ObjectOverview/ObjectSelectOption.vue': { default: defineComponent({ props: ['row'], setup: props => () => h('span', props.row.name) }), __esModule: true },
  })
  const state = { rows: ref([{ id: 'pump', name: '消防泵' }]), treeMode: ref(false), tree: ref(), resolution: ref({ status: 'empty' }), revision: ref(1),
    loading: ref(false), error: ref(), hasMore: ref(true), loadMore() {}, retry() { retries++ }, select: id => ({ type: 'device', id }) }
  const events = [], { renderer, root } = createComponentRenderer()
  const app = renderer.createApp(load('components/ObjectNavigator/ObjectNavigatorContent.vue').default, { state, type: 'device', value: { type: 'device', id: 'pump' }, onSelect: value => events.push(value) })
  app.mount(root); t.after(() => app.unmount())
  assert.equal(events.length, 0)
  assert.equal(list.props.itemHeight, 76)
  const button = walk(root, node => node.type === 'button')[0]
  assert.equal(button.props['aria-pressed'], true)
  button.props.onClick()
  assert.deepEqual(events, [{ type: 'device', id: 'pump' }])
  state.error.value = new Error('append failed'); await nextTick()
  assert.equal(list.props.data.length, 1)
  list.emit('retry'); assert.equal(retries, 1)
})

test('hierarchy metadata alone does not initiate a complete-table scan or fabricate an authorized root', async t => {
  const f = fixture(t, { type: 'unknown-extension', hierarchy: { parentProperty: 'parentId', sortProperty: 'sortIndex' } })
  await flush()
  assert.equal(f.state.treeMode.value, false)
  assert.equal(f.defaults.length, 1)
  assert.equal(f.defaults[0].args[1].paging, true)
  assert.equal(f.defaults[0].args[1].pageSize, 20)
  assert.deepEqual(f.defaults[0].args[1].terms, [])
})

test('shared tree conversion handles deep, cyclic and duplicate input in linear traversal', t => {
  const f = fixture(t, { type: '' }), { directoryTree, filterDirectoryTree } = f.load('components/ObjectNavigator/directoryTree.ts')
  const root = { id: 'root' }; let node = root
  for (let i = 0; i < 5000; i++) { const child = { id: `child-${i}` }; node.children = [child]; node = child }
  node.children = [root]
  const tree = directoryTree([root, root])
  assert.equal(tree.objects.length, 5001)
  assert.equal(filterDirectoryTree(tree, 'child-4999', 'id').roots[0].key, 'root')
  assert.equal(directoryTree([{ id: 'orphan', parentId: 'invisible' }], 'parentId').roots[0].key, 'orphan')
})
