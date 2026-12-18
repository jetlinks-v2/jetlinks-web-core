import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import test from 'node:test'
import { buildSync } from 'esbuild'
import { createRenderer, reactive, ref } from 'vue'

const require = createRequire(import.meta.url)
const bundle = buildSync({
  stdin: {
    contents: `
      export { useRequest } from './hooks/useRequest'
      export { useRequest as sharedRequest } from './hooks/shared'
      export { useProTableRequest } from './components/base/ProTable/hooks/useProTableRequest'
    `,
    resolveDir: resolve(import.meta.dirname, '../src')
  },
  format: 'cjs',
  platform: 'node',
  bundle: true,
  write: false,
  external: ['vue', 'lodash-es', 'vue-router', '@jetlinks-web/constants']
})
const mod = { exports: {} }
new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(mod, mod.exports, (id) =>
  id === '@jetlinks-web/constants' ? { ComponentsEnum: {} } : require(id)
)
const { useRequest, sharedRequest, useProTableRequest } = mod.exports

function mount(t, setup) {
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    parentNode() {},
    nextSibling() {}
  })
  let state
  const app = renderer.createApp({
    setup() {
      state = setup()
      return () => null
    }
  })
  app.mount({})
  let mounted = true
  function unmount() {
    if (mounted) app.unmount()
    mounted = false
  }
  t.after(unmount)
  return { state, unmount }
}

test('the old hook path retains data, reload and error contracts, including false and zero', async (t) => {
  assert.equal(useRequest, sharedRequest)
  const requests = [],
    errors = []
  const { state } = mount(t, () =>
    useRequest(
      async (value) => {
        requests.push(value)
        return { success: value !== 'failed', result: { value } }
      },
      {
        immediate: false,
        defaultParams: 0,
        defaultValue: 'initial',
        formatName: ['result', 'value'],
        onError: (error) => errors.push(error),
        onSuccess: (res) => (res.result.value === 'boolean' ? false : undefined)
      }
    )
  )
  assert.equal(state.data.value, 'initial')
  state.reload()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(state.data.value, 0)
  assert.equal(await state.run('boolean'), false)
  await assert.rejects(state.run('failed'), (error) => error === errors[0])
  assert.equal(state.data.value, false)
  assert.equal(state.loading.value, false)
  assert.deepEqual(requests, [0, 'boolean', 'failed'])
})

test('manual runs can overlap, polling resumes only after settlement and stops on disposal', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const pending = []
  const { state, unmount } = mount(t, () =>
    useRequest(
      (arg) => {
        const task = Promise.withResolvers()
        pending.push({ ...task, arg })
        return task.promise
      },
      { immediate: false, pollingInterval: 50 }
    )
  )
  const first = state.run('a'),
    second = state.run('b')
  pending[0].resolve({ success: true, result: 1 })
  await first
  t.mock.timers.tick(100)
  assert.equal(state.loading.value, true)
  assert.equal(pending.length, 2)
  pending[1].resolve({ success: true, result: 2 })
  await second
  t.mock.timers.tick(50)
  assert.equal(pending[2].arg, 'b')
  unmount()
  pending[2].resolve({ success: true, result: 3 })
  await new Promise((resolve) => setImmediate(resolve))
  t.mock.timers.tick(500)
  assert.equal(pending.length, 3)
  assert.equal(state.data.value, 2)
})

test('older list requests cannot overwrite rows or emit stale errors and unmount cancels work', async (t) => {
  const calls = [],
    errors = []
  const rows = ref([])
  const page = reactive({ pageIndex: 0, pageSize: 12, total: 0, loading: false })
  const { state, unmount } = mount(t, () =>
    useProTableRequest(
      {
        type: 'PAGE',
        defaultParams: { terms: ['scope'] },
        request(query, { signal }) {
          const task = Promise.withResolvers()
          calls.push({ query, signal, ...task })
          return task.promise
        }
      },
      page,
      ref(false),
      rows,
      () => {},
      (error) => errors.push(error)
    )
  )
  const first = state.handleSearch()
  const second = state.handleSearch({ terms: ['field'] })
  assert.deepEqual(calls[1].query.terms, ['scope', 'field'])
  assert.equal(calls[0].signal.aborted, true)
  calls[1].resolve({ success: true, result: { data: ['new'], total: 1 } })
  await second
  calls[0].reject(new Error('old'))
  await first
  assert.deepEqual(rows.value, ['new'])
  assert.equal(errors.length, 0)
  const third = state.handleSearch()
  calls[2].resolve({ success: false })
  await third
  assert.equal(errors.length, 1)
  assert.deepEqual(rows.value, [])
  const last = state.handleSearch()
  unmount()
  assert.equal(calls[3].signal.aborted, true)
  calls[3].resolve({ success: true, result: { data: ['late'], total: 1 } })
  await last
  assert.deepEqual(rows.value, [])
})
