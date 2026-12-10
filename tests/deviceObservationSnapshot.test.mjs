import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createComponentLoader, createComponentRenderer, passthrough, textContent, flush, walk } from './helpers/componentRuntime.mjs'

const load = createComponentLoader({ 'vue-i18n': { useI18n: () => ({ t: key => key === 'messagesUnit' ? 'msg/s' : key, locale: vue.ref('en-US') }) } })
const observation = load('components/RuntimeDiagnostics/device-sessions/observation.ts')
const sample = (sampledAt, receive = '9007199254740993', key = 'generation-1') => ({ sampledAt, online: true, complete: true,
  connections: [{ key, physicalKey: key, sampledAt, receive, send: '0', messages: '0' }], pending: 0, requestErrors: 0 })

test('semantic content distinguishes empty offline objects from valid zero counters', () => {
  assert.equal(observation.hasDeviceObservationData(undefined), false)
  assert.equal(observation.hasDeviceObservationData({ sampledAt: 1000, online: false, complete: true, connections: [] }), false)
  assert.equal(observation.hasDeviceObservationData({ ...sample(1000), complete: false }), false)
  assert.equal(observation.hasDeviceObservationData({ ...sample(1000), connections: [{ key: 'unsupported' }] }), false)
  assert.equal(observation.hasDeviceObservationData(sample(1000, '0')), true)
  assert.equal(observation.hasDeviceObservationData({ ...sample(1000), connections: [{ key: 'one', receive: '1' }, { key: 'two', messages: '2' }] }), false)
})

test('server rates render on the first frame and keep real zeros without a client sampling baseline', async t => {
  const rates = { receive: 120, send: 0, messages: 4, sampledAt: 1000, windowMillis: 1000 }
  const value = { ...sample(1100), rates }
  const decoded = observation.readDeviceObservationSnapshot(value)
  assert.equal(observation.deviceObservationPoints([decoded])[0].receive, 120)
  assert.equal(observation.deviceObservationPoints([decoded])[0].send, 0)
  assert.equal(observation.readDeviceObservationSnapshot({ ...value, complete: false }).rates, undefined)
  for (const malformed of [{ ...rates, receive: -1 }, { ...rates, messages: Infinity }, { ...rates, windowMillis: 0 }, { ...rates, sampledAt: 1 }, { ...rates, sampledAt: 2000 }]) {
    assert.equal(observation.readDeviceObservationSnapshot({ ...value, rates: malformed }).rates, undefined)
  }
  const View = load('components/RuntimeDiagnostics/device-sessions/DeviceObservationValue.vue').default
  const mounted = createComponentRenderer(), app = mounted.renderer.createApp({ setup: () => () => vue.h(View, { value }) })
  app.component('a-tooltip', passthrough('tooltip')); app.component('a-popover', passthrough('popover')); app.component('AIcon', passthrough('icon'))
  app.mount(mounted.root); t.after(() => app.unmount())
  assert.match(textContent(mounted.root), /4 msg\/s.*120 B\/s.*0 B\/s/)
  assert.doesNotMatch(textContent(mounted.root), /sampleOnly|waiting/)
})

test('session observations sum available connection rates and reject missing or mismatched source windows', () => {
  const rate = { receive: 120, send: 0, messages: 4, sampledAt: 1000, windowMillis: 1000 }
  const connection = id => ({ id, address: id, rates: rate, metrics: { connectTime: 100, readBytes: '120', writeBytes: '0', totalMessages: '4' } })
  const sessions = [{ serverId: 'node', deviceId: 'a', connectTime: 100, connections: [connection('one'), connection('two')] }]
  assert.equal(observation.deviceObservationSample(sessions, 1100).rates.receive, 240)
  delete sessions[0].connections[1].rates
  assert.equal(observation.deviceObservationSample(sessions, 1100).rates, undefined)
  sessions[0].connections[1].rates = { ...rate, sampledAt: 2000 }
  assert.equal(observation.deviceObservationSample(sessions, 2100).rates, undefined)
})

test('snapshot decoding preserves precision and real zero while rejecting incomplete or ambiguous counters', () => {
  const current = observation.readDeviceObservationSnapshot(sample(1000))
  assert.equal(current.connections[0].receive, '9007199254740993')
  assert.equal(current.pending, 0)
  const unknown = observation.readDeviceObservationSnapshot({ ...sample(2000), complete: false })
  assert.equal(unknown.connections, undefined); assert.equal(unknown.pending, undefined)
  const duplicate = sample(2000); duplicate.connections.push(duplicate.connections[0])
  assert.equal(observation.readDeviceObservationSnapshot(duplicate).connections, undefined)
  assert.equal(observation.readDeviceObservationSnapshot({ ...sample(2000), pending: '9007199254740993' }).pending, undefined)
  const next = observation.readDeviceObservationSnapshot(sample(3000, '9007199254741193'))
  assert.equal(observation.deviceObservationPoints([current, next])[1].receive, 100)
  assert.equal(observation.deviceObservationPoints([current, observation.readDeviceObservationSnapshot(sample(3000, '9007199254741193', 'generation-2'))])[1].receive, undefined)
})

test('shared semantic view waits for a pair, retains zero rates, resets on reconnect and distinguishes offline', async t => {
  const View = load('components/RuntimeDiagnostics/device-sessions/DeviceObservationValue.vue').default
  const value = vue.ref(sample(1000)), mounted = createComponentRenderer()
  const app = mounted.renderer.createApp({ setup: () => () => vue.h(View, { value: value.value }, { actions: () => vue.h('button', { id: 'followed-data' }, 'Following 2') }) })
  app.component('a-tooltip', passthrough('tooltip')); app.component('a-popover', passthrough('popover')); app.component('AIcon', passthrough('icon'))
  app.mount(mounted.root); t.after(() => app.unmount())
  const primary = () => walk(mounted.root, node => String(node.props.class || '').includes('device-observation-value__metric--primary'))
  assert.doesNotMatch(textContent(mounted.root), /B\/s/)
  assert.match(textContent(mounted.root), /sampleOnly/, 'a finite object read must not leave a permanent sampling skeleton')
  assert.equal(primary().length, 0)
  value.value = sample(3000, '9007199254741193'); await flush()
  assert.match(textContent(mounted.root), /100 B\/s/); assert.match(textContent(mounted.root), /0 B\/s/)
  assert.equal(primary().length, 1)
  assert.match(textContent(primary()[0]), /0 msg\/s/)
  value.value = { ...sample(3500, '9007199254741193'), pending: 5, requestErrors: 7 }; await flush()
  assert.match(textContent(mounted.root), /0 msg\/s.*0 B\/s.*0 B\/s/, 'zero rates remain visible instead of being treated as absent communication')
  assert.equal(primary().length, 1)
  assert.match(textContent(mounted.root), /pending5.*errors7/)
  assert.equal(walk(mounted.root, node => node.type === 'button' && node.props['aria-label'] === 'facts').length, 1)
  value.value = sample(4000, '0', 'generation-2'); await flush()
  assert.doesNotMatch(textContent(mounted.root), /B\/s/)
  value.value = { sampledAt: 5000, online: false, complete: true, connections: [] }; await flush()
  assert.match(textContent(mounted.root), /offline/); assert.doesNotMatch(textContent(mounted.root), /B\/s/)
  assert.equal(walk(mounted.root, node => node.type === 'button' && node.props.id === 'followed-data').length, 1)
})


test('counter clocks are per physical owner, independent of the outer snapshot minimum', () => {
  const counter = (physicalKey, sampledAt, receive, key = physicalKey) => ({ key, physicalKey, sampledAt, receive, send: '0', messages: '0' })
  const decode = (sampledAt, connections) => observation.readDeviceObservationSnapshot({ sampledAt, connections, online: true, complete: true })
  const first = decode(1000, [counter('a', 1000, '100'), counter('b', 2000, '100')])
  const next = decode(2000, [counter('a', 2000, '200', 'new-session'), counter('b', 4000, '500')])
  assert.equal(observation.deviceObservationPoints([first, next])[1].receive, 300, '100/1s + 400/2s, not 500/outer 1s')
  const shared = decode(2000, [counter('a', 2000, '200'), counter('a', 2000, '200', 'duplicate-session')])
  assert.equal(shared.connections, undefined, 'shared physical owner cannot contribute twice')
  for (const at of [undefined, null, 0, -1, 1000, 500]) {
    const invalid = decode(2000, [counter('a', at, '200'), counter('b', 4000, '500')])
    assert.equal(observation.deviceObservationPoints([first, invalid])[1].receive, undefined)
  }
  const missing = decode(2000, [{ key: 'legacy', receive: '200', sampledAt: 2000 }])
  assert.equal(observation.deviceObservationPoints([missing, decode(3000, [{ key: 'legacy', receive: '300', sampledAt: 3000 }])])[1].receive, undefined)
  const rollback = decode(2000, [counter('a', 2000, '50'), counter('b', 4000, '500')])
  const recovered = decode(3000, [counter('a', 3000, '150'), counter('b', 5000, '600')])
  const points = observation.deviceObservationPoints([first, rollback, recovered])
  assert.equal(points[1].receive, undefined)
  assert.equal(points[2].receive, 200, 'rollback rebuilds the baseline without a synthetic delta')
  const old = sample(1000); delete old.connections[0].sampledAt
  assert.equal(observation.deviceObservationPoints([observation.readDeviceObservationSnapshot(old), observation.readDeviceObservationSnapshot(sample(3000))])[1].receive, undefined)
})
