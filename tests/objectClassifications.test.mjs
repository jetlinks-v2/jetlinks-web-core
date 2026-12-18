import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope, nextTick, ref, shallowRef } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const { useObjectClassifications } = createDashboardLoader()('entity-form/useObjectClassifications.ts')
const snapshot = (multiple, selected) => ({ multiple, selected, options: [{ id: 'room', name: 'Room' }, { id: 'site', name: 'Site' }] })
const start = async (t, source) => {
  const scope = effectScope(), id = ref('one'), writable = ref(true)
  t.after(() => scope.stop())
  const state = scope.run(() => useObjectClassifications(id, source, writable))
  await nextTick()
  return { ...state, id, writable }
}

test('selection is scoped, cancellable, guarded and restored from the canonical server response', async t => {
  const writes = []
  const state = await start(t, {
    read: async () => snapshot(true, ['site']),
    replace: async (id, change) => { writes.push([id, change]); return snapshot(true, ['room']) },
  })
  state.editing.value = true
  state.select([])
  state.cancel()
  assert.deepEqual(state.draft.value, ['site'])
  state.editing.value = true
  state.select(['site', 'room'])
  assert.equal(await state.save(async () => false), false)
  assert.equal(writes.length, 0)
  assert.equal(await state.save(), true)
  assert.deepEqual(writes, [['one', { expected: ['site'], selected: ['site', 'room'] }]])
  assert.deepEqual(state.names.value, ['Room'])
  assert.equal(state.dirty.value, false)
})

test('single value, clear, save failure and permission loss preserve the saved value', async t => {
  const state = await start(t, {
    read: async () => snapshot(false, ['room']),
    replace: async (_id, change) => { assert.deepEqual(change.selected, []); throw new Error('conflict') },
  })
  state.editing.value = true
  state.select('site')
  assert.deepEqual(state.draft.value, ['site'])
  state.select(undefined)
  assert.equal(await state.save(), false)
  assert.equal(state.error.value, 'conflict')
  assert.equal(state.dirty.value, true)
  assert.deepEqual(state.names.value, ['Room'])
  state.writable.value = false
  await nextTick()
  assert.equal(state.editing.value, false)
  assert.equal(await state.save(), false)
})

test('late reads and writes cannot replace the selection of another object', async t => {
  let resolveRead, resolveWrite
  const state = await start(t, {
    read: id => id === 'one' ? new Promise(resolve => { resolveRead = resolve }) : Promise.resolve(snapshot(true, [])),
    replace: () => new Promise(resolve => { resolveWrite = resolve }),
  })
  state.id.value = 'two'
  resolveRead(snapshot(true, ['site']))
  await nextTick()
  assert.deepEqual(state.names.value, [])
  state.editing.value = true
  state.select(['room'])
  const saved = state.save()
  state.id.value = 'three'
  resolveWrite(snapshot(true, ['room']))
  assert.equal(await saved, false)
  assert.deepEqual(state.names.value, [])
  assert.equal(state.saving.value, false)
})

test('deferred confirmation does not apply a change after the user switches objects', async t => {
  let resolve, writes = 0
  const state = await start(t, { read: async () => snapshot(true, []), replace: async () => { writes++ } })
  state.editing.value = true
  state.select(['room'])
  const saved = state.save(() => new Promise(done => { resolve = done }))
  state.id.value = 'two'
  resolve(true)
  assert.equal(await saved, false)
  assert.equal(writes, 0)
})

test('changing source with the same ID cancels the old draft and pending permission check', async t => {
  let confirm
  const writes = []
  const source = shallowRef({
    read: async () => snapshot(true, ['room']),
    replace: async () => writes.push('old'),
  })
  const state = await start(t, source)
  state.editing.value = true
  state.select(['site'])
  const pending = state.save(() => new Promise(resolve => { confirm = resolve }))
  source.value = {
    read: async () => snapshot(false, ['site']),
    replace: async () => { writes.push('new'); return snapshot(false, ['room']) },
  }
  confirm(true)
  assert.equal(await pending, false)
  assert.equal(state.editing.value, false)
  assert.deepEqual(state.names.value, ['Site'])
  state.editing.value = true
  state.select('room')
  assert.equal(await state.save(), true)
  assert.deepEqual(writes, ['new'])
})
