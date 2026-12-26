import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { Observable } from 'rxjs'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'

const flush = async () => { await vue.nextTick(); await new Promise(resolve => setImmediate(resolve)); await vue.nextTick() }
function createRelationRenderer() {
  const node = () => ({ children: [] })
  const renderer = vue.createRenderer({
    createElement: node, createText: node, createComment: node,
    insert: (child, parent) => { child.parent = parent; parent.children.push(child) },
    remove: child => { if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1) },
    setText() {}, setElementText() {}, patchProp() {},
    parentNode: child => child.parent, nextSibling: () => null,
  })
  return { renderer, root: node() }
}

const origin = { key: 'trigger', label: '触发设备', root: { objectType: 'device', objectSource: { source: 'upper', upperKey: 'input.id' } } }
const manager = { relation: 'manager', name: '负责人', targetType: 'user' }
const org = { relation: 'owner', name: '所属组织', targetType: 'org' }
const catalog = () => ({
  types: async () => [{ id: 'device', name: '设备' }, { id: 'org', name: '组织' }, { id: 'user', name: '人员' }],
  relations: async type => type === 'device' ? [manager, org] : type === 'org' ? [manager] : [{ relation: 'managed', name: '负责人', reverseName: '负责的设备', reverse: true, targetType: 'device' }],
})
const load = createModuleLoader({ '@jetlinks-web-core/utils/ndjson': { createRuntimeNdJson: () => ({}) },
  '@jetlinks-web/core': { request: {} },
  [fileURLToPath(new URL('../src/utils/ndjson.ts', import.meta.url))]: { createRuntimeNdJson: () => ({}) },
})
const path = load('components/RelationSelector/path.ts')
const { useRelationSelector } = load('components/RelationSelector/useRelationSelector.ts')

test('relation selector translations keep every action and named placeholder', () => {
  const { relationSelectorMessages } = load('components/RelationSelector/messages.ts')
  const placeholders = text => text.match(/\{\w+\}/g)?.sort() ?? []
  for (const locale of ['en', 'ja']) {
    const messages = relationSelectorMessages[locale]
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(relationSelectorMessages.zh).sort())
    for (const [key, label] of Object.entries(relationSelectorMessages.zh)) {
      assert.ok(messages[key].trim(), key)
      assert.deepEqual(placeholders(messages[key]), placeholders(label), key)
    }
  }
})

function selector(extra = {}, api = catalog()) {
  const scope = vue.effectScope()
  const props = vue.reactive({ options: { origins: [origin], targetTypes: ['user'] }, ...extra })
  const updates = []
  const language = vue.ref('zh')
  const state = scope.run(() => useRelationSelector(props, value => updates.push(value), language, api))
  return { props, updates, language, state, stop: () => scope.stop() }
}
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }

test('协议往返保留动态根、任意 options 和有限同类型重复，且不修改原值', () => {
  const steps = [
    { objectType: 'user', relation: 'manager', options: { reverse: false, custom: 'retained' } },
    { objectType: 'device', relation: 'managed', options: { reverse: true } },
    { objectType: 'user', relation: 'creator' },
  ]
  const value = path.relationValue(origin, steps)
  assert.deepEqual(path.relationSteps(value), steps)
  assert.equal(value.related.next.options.reverse, true)
  assert.equal(value.related.next.next.next, undefined)
  value.related.options.custom = 'edited'
  assert.equal(steps[0].options.custom, 'retained')
  assert.deepEqual(path.relationValue({ key: 'fixed', label: '固定对象', root: { objectType: 'user', objectId: 'u1' } }, []), { objectType: 'user', objectId: 'u1' })
  assert.notEqual(path.relationStepKey(steps[0]), path.relationStepKey({ ...steps[0], options: { reverse: true } }))
})

test('单跳直接提交；多跳中途关闭不提交，重开后可完成', async () => {
  const fixture = selector()
  const { state, updates } = fixture
  state.setOpen(true); await flush()
  assert.equal(state.rows.value[0].label, '负责人')
  state.select(state.rows.value.find(row => row.info.targetType === 'org').key); await flush()
  assert.equal(state.open.value, true)
  assert.equal(updates.length, 0)
  state.setOpen(false); state.setOpen(true); await flush()
  assert.equal(state.prefix.value.length, 0)
  state.select(state.rows.value.find(row => row.info.targetType === 'org').key); await flush()
  state.select(state.rows.value[0].key)
  assert.equal(updates[0].related.objectType, 'org')
  assert.equal(updates[0].related.next.objectType, 'user')
  assert.equal(state.open.value, false)
  fixture.stop()
})

test('回显多起点和反向名称；搜索当前层，继续多跳允许类型重复', async () => {
  const another = { ...origin, key: 'another', label: '另一个设备', root: { ...origin.root, objectSource: { source: 'upper', upperKey: 'other.id' } } }
  const value = path.relationValue(another, [{ objectType: 'user', relation: 'manager' }])
  const fixture = selector({ value, options: { origins: [origin, another], targetTypes: ['user', 'device'] } })
  const { state, props, updates } = fixture
  await flush(); state.setOpen(true); await flush()
  assert.equal(state.originKey.value, 'another')
  assert.equal(state.labels.value[0], '另一个设备')
  state.continueFromSaved(); await flush()
  state.keyword.value = '负责的设备'
  assert.equal(state.rows.value.length, 1)
  state.select(state.rows.value[0].key)
  assert.equal(updates[0].related.next.options.reverse, true)
  props.value = updates[0]; await flush()
  assert.deepEqual(state.labels.value, ['另一个设备', '负责人 → 人员', '负责的设备'])
  fixture.stop()
})

test('零跳、空终点集、禁用与只读边界', async () => {
  const fixture = selector({ options: { origins: [origin], targetTypes: ['device'] } })
  fixture.state.setOpen(true); await flush()
  fixture.state.useSelf()
  assert.deepEqual(fixture.updates[0], origin.root)
  fixture.props.options = { origins: [origin], targetTypes: [] }; await flush()
  fixture.state.setOpen(true); await flush()
  assert.equal(fixture.state.canUseSelf.value, false)
  assert.ok(fixture.state.rows.value.every(row => row.more))
  fixture.props.disabled = true; await flush()
  fixture.state.setOpen(true); fixture.state.clear()
  assert.equal(fixture.state.open.value, false)
  assert.equal(fixture.updates.length, 1)
  fixture.props.disabled = false; fixture.props.readonly = true; await flush()
  fixture.state.setOpen(true)
  assert.equal(fixture.state.open.value, false)
  fixture.stop()
})

test('返回旧层时迟到响应不覆盖当前位置；每层搜索可恢复', async () => {
  const pending = deferred()
  const api = catalog(); const read = api.relations
  api.relations = type => type === 'org' ? pending.promise : read(type)
  const fixture = selector({}, api)
  const { state } = fixture
  state.setOpen(true); await flush()
  state.keyword.value = '组织'
  state.select(state.rows.value[0].key)
  state.navigate(0); await flush()
  assert.equal(state.keyword.value, '组织')
  assert.equal(state.rows.value[0].info.targetType, 'org')
  pending.resolve([manager]); await flush()
  assert.equal(state.rows.value[0].info.targetType, 'org')
  assert.equal(state.loading.value, false)
  fixture.stop()
})

test('切换导航声明时仍可使用正在加载的类型名称', async t => {
  const pending = deferred()
  const api = catalog()
  const { state, props, stop } = selector({}, { ...api, types: () => pending.promise })
  t.after(stop)
  state.setOpen(true)
  props.options.navigation = { members: [] }
  await flush()
  state.setOpen(true)
  pending.resolve(await api.types())
  await flush()
  assert.equal(state.rows.value.find(row => row.info.targetType === 'user').typeLabel, '人员')
})

test('目录失效与网络失败不同，重试恢复；切换语言丢弃旧目录', async () => {
  let english = false, unavailable = true
  const api = catalog()
  api.relations = async () => { if (unavailable) throw new Error('offline'); return [{ ...manager, name: english ? 'Manager' : '负责人' }] }
  const fixture = selector({ value: path.relationValue(origin, [{ objectType: 'user', relation: 'manager', options: { custom: 'keep' } }]) }, api)
  await flush()
  assert.equal(fixture.state.displayFailed.value, true)
  assert.equal(fixture.state.invalid.value, false)
  fixture.state.setOpen(true); await flush()
  assert.equal(fixture.state.failed.value, true)
  unavailable = false; fixture.state.retry(); await flush()
  assert.equal(fixture.state.invalid.value, false)
  english = true; fixture.language.value = 'en'; await flush()
  assert.equal(fixture.state.rows.value[0].label, 'Manager')
  fixture.state.select(fixture.state.rows.value[0].key)
  assert.equal(fixture.updates[0].related.options.custom, 'keep')
  fixture.props.value = path.relationValue(origin, [{ objectType: 'user', relation: 'removed' }]); await flush()
  assert.equal(fixture.state.invalid.value, true)
  fixture.stop()
})

test('真实查询适配使用原接口、分页样例搜索、有限流读取并在截断时退订', async () => {
  const calls = []; let unsubscribed = false
  const apiLoad = createModuleLoader({
    '@jetlinks-web/core': { request: { post: async (...args) => { calls.push(args); return { result: [{ id: 'd1', name: 'Sample' }] } } } },
    [fileURLToPath(new URL('../src/utils/ndjson.ts', import.meta.url))]: { createRuntimeNdJson: () => ({ post: (url, body) => {
      calls.push([url, body]); return new Observable(subscriber => {
        for (let i = 0; i < 100 && !subscriber.closed; i++) subscriber.next({ result: { id: String(i), type: 'user', properties: { name: `User ${i}` } } })
        return () => { unsubscribed = true }
      })
    } }) },
  })
  const { relationApi } = apiLoad('api/relations.ts')
  await relationApi.objects('device', 'pump', 2)
  assert.deepEqual(calls[0][1].query, { paging: true, pageIndex: 2, pageSize: 20, terms: [{ column: 'name', termType: 'like', value: '%pump%' }] })
  const preview = await relationApi.preview({ objectType: 'device', objectId: 'd1' }, new AbortController().signal)
  assert.equal(preview.data.length, 20)
  assert.equal(preview.limited, true)
  assert.equal(unsubscribed, true)
  assert.equal(calls[1][0], '/relation/_parse')
  assert.deepEqual(calls[1][1].properties, ['name'])
})

test('样例仅替换试查根，查询取消或输入变化后不展示迟到结果', async () => {
  const { useRelationSelectorLab, sampleSpec } = load('views/relation-selector/lab/useRelationSelectorLab.ts')
  const value = path.relationValue(origin, [{ objectType: 'user', relation: 'manager' }])
  assert.deepEqual(sampleSpec(value, 'd1'), { objectType: 'device', objectId: 'd1', related: value.related })
  assert.equal(value.objectSource.upperKey, 'input.id')
  const pending = deferred(); let signal
  const { renderer, root } = createRelationRenderer()
  let state
  const app = renderer.createApp({ setup() {
    state = useRelationSelectorLab(vue.ref('zh'), {
      ...catalog(), objects: async () => [], preview: async (_value, input) => { signal = input; return pending.promise },
    })
    return () => null
  } })
  app.mount(root)
  await flush()
  state.value.value = value; state.sampleId.value = 'd1'; await flush()
  void state.query(); await flush()
  assert.equal(state.queryState.value, 'loading')
  state.cancel()
  assert.equal(signal.aborted, true)
  pending.resolve({ data: [{ id: 'u1', type: 'user' }], limited: false }); await flush()
  assert.equal(state.queryState.value, 'cancelled')
  assert.deepEqual(state.data.value, [])
  app.unmount()
})

test('同类型切换起点保留已到达的层；不同类型从新根开始', async () => {
  const fixture = selector({ options: { origins: [origin,
    { key: 'second', label: '另一个设备', root: { objectType: 'device', objectId: 'second' } },
    { key: 'user', label: '人员', root: { objectType: 'user', objectId: 'u1' } }], targetTypes: ['user'] } })
  fixture.state.setOpen(true); await flush()
  fixture.state.select(fixture.state.rows.value.find(row => row.info.targetType === 'org').key); await flush()
  fixture.state.changeOrigin('second'); await flush()
  assert.equal(fixture.state.prefix.value.length, 1)
  fixture.state.select(fixture.state.rows.value[0].key)
  assert.equal(fixture.updates[0].objectId, 'second')
  assert.equal(fixture.updates[0].related.next.objectType, 'user')
  fixture.state.setOpen(true); await flush()
  fixture.state.changeOrigin('user'); await flush()
  assert.equal(fixture.state.prefix.value.length, 0)
  fixture.stop()
})

test('试查错误不显示为空结果，重新查询成功后可以按名称筛选', async () => {
  const { useRelationSelectorLab } = load('views/relation-selector/lab/useRelationSelectorLab.ts')
  let fail = true
  const { renderer, root } = createRelationRenderer()
  let state
  const app = renderer.createApp({ setup() {
    state = useRelationSelectorLab(vue.ref('zh'), {
      ...catalog(), objects: async () => [], preview: async () => {
        if (fail) throw new Error('access denied')
        return { data: [{ id: 'u1', type: 'user', properties: { name: '张三' } }, { id: 'u2', type: 'user', properties: { name: '李四' } }], limited: false }
      },
    })
    return () => null
  } })
  app.mount(root); await flush()
  state.value.value = path.relationValue(origin, [{ objectType: 'user', relation: 'manager' }])
  state.sampleId.value = 'd1'; await flush()
  await state.query()
  assert.equal(state.queryState.value, 'error')
  assert.equal(state.queryError.value, 'access denied')
  fail = false; await state.query()
  assert.equal(state.queryState.value, 'loaded')
  state.resultKeyword.value = '李四'
  assert.deepEqual(state.results.value.map(item => item.id), ['u2'])
  state.sampleId.value = 'another'; await flush()
  assert.equal(state.queryState.value, 'idle')
  assert.deepEqual(state.data.value, [])
  app.unmount()
})

test('有界选择校验方向和目标类型，超过四跳或损坏时不截断', () => {
  const step = { objectType: 'user', relation: 'manager', options: { reverse: true } }
  const four = path.relationValue(origin, [step, step, step, { objectType: 'org', relation: 'owner' }])
  assert.equal(path.selectionTargetType(four.related), 'org')
  assert.equal(path.selectionTargetType({ ...step, next: four.related }), undefined)
  for (const value of [{ ...step, relation: ' ' }, { ...step, next: null }, { ...step, options: { reverse: 'false' } }]) {
    assert.equal(path.selectionTargetType(value), undefined)
  }
})

test('达到调用方跳数上限后不能继续，仍可回显和重新选择', async () => {
  const value = path.relationValue(origin, [{ objectType: 'user', relation: 'manager' }])
  const { state, updates, stop } = selector({ value, options: { origins: [origin], maxSteps: 1, targetTypes: ['user'] } })
  state.setOpen(true)
  await flush()
  assert.deepEqual(state.rows.value.map(row => row.info.targetType), ['user'])
  assert.equal(state.canContinue.value, false)
  state.continueFromSaved()
  assert.equal(state.prefix.value.length, 0)
  state.select(state.rows.value[0].key)
  assert.equal(updates[0].related.objectType, 'user')
  stop()
})

test('未限定类型时先逐层浏览，确认当前层才提交完整有向路径', async t => {
  const { state, updates, stop } = selector({ options: { origins: [origin], maxSteps: 4 } })
  t.after(stop)
  state.setOpen(true); await flush()
  const descend = async type => {
    const row = state.rows.value.find(item => item.info.targetType === type)
    assert.ok(row.more)
    state.select(row.key); await flush()
  }
  await descend('org')
  await descend('user')
  await descend('device')
  assert.equal(updates.length, 0)
  assert.equal(state.canUseSelf.value, true)
  assert.equal(state.canContinue.value, false)
  assert.ok(state.rows.value.every(row => !row.more))
  state.useSelf()
  assert.equal(updates.length, 1)
  const steps = path.relationSteps(updates[0])
  assert.deepEqual(steps.map(s => s.objectType), ['org', 'user', 'device'])
  assert.equal(steps.at(-1).options.reverse, true)
  assert.equal(state.open.value, false)
})

test('任意终点浏览取消不改变旧值，重新选用保留关系选项，达到上限直接确认', async t => {
  const saved = path.relationValue(origin, [{ objectType: 'user', relation: 'manager', options: { custom: true } }])
  const { state, updates, stop } = selector({ value: saved, options: { origins: [origin], maxSteps: 2 } })
  t.after(stop)
  state.setOpen(true); await flush()
  state.select(state.selectedKey.value); await flush()
  assert.equal(state.selfSelected.value, true)
  state.setOpen(false)
  assert.equal(updates.length, 0)
  state.setOpen(true); await flush()
  state.select(state.selectedKey.value); await flush()
  state.select(state.rows.value[0].key)
  assert.equal(updates.length, 1)
  assert.equal(updates[0].related.options.custom, true)
  assert.equal(updates[0].related.next.options.reverse, true)
  assert.equal(saved.related.next, undefined)
})

test('已授权候选图只展示剩余步数内可达的路径，中间层不能直接提交', async t => {
  const scope = new Map([
    ['device', { id: 'device', name: '设备', distance: 2, relations: [org, { ...manager, targetType: 'denied' }] }],
    ['org', { id: 'org', name: '组织', distance: 1, relations: [manager, org] }],
    ['user', { id: 'user', name: '人员', distance: 0, relations: [] }],
  ])
  const unexpected = () => { throw new Error('不应重新请求全量目录') }
  const fixture = selector({ options: { origins: [origin], maxSteps: 2, scope } }, { types: unexpected, relations: unexpected })
  t.after(fixture.stop)
  const { state, updates } = fixture
  state.setOpen(true); await flush()
  assert.equal(state.canUseSelf.value, false)
  assert.equal(state.rows.value.length, 1)
  state.select(state.rows.value[0].key); await flush()
  assert.equal(state.canUseSelf.value, false)
  assert.equal(updates.length, 0)
  assert.equal(state.rows.value.length, 1)
  state.select(state.rows.value[0].key)
  assert.equal(updates[0].related.next.objectType, 'user')
})

test('当前实例没有可用能力时仍可导航到同类型的其他终点', async t => {
  const edge = { ...org, targetType: 'device' }
  const scope = new Map([['device', { id: 'device', name: '设备', distance: 0, relations: [edge] }]])
  const fixture = selector({ value: origin.root, options: { origins: [origin], maxSteps: 2, scope, excludeSelected: true } })
  t.after(fixture.stop)
  const { state, updates } = fixture
  state.setOpen(true); await flush()
  assert.equal(state.canUseSelf.value, false)
  state.useSelf()
  assert.equal(updates.length, 0)
  state.select(state.rows.value[0].key); await flush()
  assert.equal(state.canUseSelf.value, true)
  state.useSelf()
  assert.equal(updates[0].related.objectType, 'device')
})

test('按目标选择时保留设备自身与经设施的路径，引用只保存来源和属性', async t => {
  const fixture = {
    types: async () => ['device', 'facility', 'space', 'area'].map(id => ({ id, name: id })),
    relations: async type => type === 'device' ? [
      { name: '安装空间', relation: 'contains', targetType: 'space', reverse: true },
      { name: '采集设施', relation: 'reads', targetType: 'facility' }
    ] : type === 'facility' ? [{ name: '所属空间', relation: 'contains', targetType: 'space', reverse: true }] : [],
    paths: async (type, target) => ({ paths: target === 'space' ? [
      { steps: [(await fixture.relations(type))[0]] },
      { steps: [(await fixture.relations(type))[1], (await fixture.relations('facility'))[0]] }
    ] : [], limited: false }),
    resolve: async () => ({ objects: [{ id: 'a' }, { id: 'b' }], limited: false })
  }
  const members = ['areaId', 'effectiveAreaId'].map(id => ({
    name: id, ref: { type: 'space', kind: 'property', providerId: 'space', id },
    metadata: { expands: { reference: { targetType: 'area', defaultNavigation: id === 'effectiveAreaId' } } }
  }))
  const fixed = { ...origin, root: { objectType: 'device', objectId: 'meter' } }
  const { state, updates, stop } = selector({ options: { origins: [fixed], targetTypes: ['area'], navigation: { members } } }, fixture)
  t.after(stop)
  state.setOpen(true)
  await flush()
  assert.equal(state.suggestions.value.length, 2)
  const via = state.suggestions.value[1]
  assert.equal(via.ambiguous, true)
  assert.ok(via.label.includes('采集设施'))
  state.keyword.value = 'missing'
  assert.equal(state.rows.value.length, 0)
  assert.equal(state.suggestions.value.length, 0)
  state.select(via.key)
  assert.equal(updates.length, 0)
  state.keyword.value = ' FACILITY '
  assert.deepEqual(state.suggestions.value, [via])
  state.select(via.key)
  const value = updates[0]
  assert.deepEqual(value.related.next.next, { objectType: 'area', options: { reference: { providerId: 'space', property: 'effectiveAreaId' } } })
  assert.equal(path.selectionTargetType(value.related), 'area')
  assert.equal(path.selectionTargetType({ ...value.related.next.next, relation: 'invalid' }), undefined)
})

test('一个目标目录或单条预览失败时保留其他已授权路径，不代为选中', async t => {
  const fixed = { ...origin, root: { objectType: 'device', objectId: 'd1' } }
  const options = { origins: [fixed], targetTypes: ['missing', 'user'], navigation: { members: [] } }
  const via = { steps: [org, manager] }
  const fixture = {
    ...catalog(),
    paths: async (_, target) => {
      if (target === 'missing') throw new Error('unavailable')
      return { paths: [via, { steps: [manager, { ...manager, targetType: 'device', relation: 'managed', reverse: true }, manager] }], limited: false }
    },
    resolve: async spec => {
      if (spec.related.relation === manager.relation) throw new Error('denied')
      return { objects: [{ type: 'user', id: 'u' }], limited: false }
    },
  }
  const { state, updates, stop } = selector({ options }, fixture)
  t.after(stop)
  state.setOpen(true)
  await flush()
  assert.equal(state.truncated.value, true)
  assert.equal(state.suggestions.value.length, 1)
  assert.equal(state.suggestions.value[0].steps[0].relation, org.relation)
  assert.equal(updates.length, 0)
})

test('动态起点只查有向路径，不用变量标识查询实例或自动提交', async t => {
  const dynamic = { ...origin, root: { objectType: 'device', objectId: '$subject' } }
  const options = { origins: [dynamic], targetTypes: ['user'], navigation: { members: [], preview: false } }
  let reads = 0
  const { state, stop, updates } = selector({ options }, {
    ...catalog(),
    paths: async () => ({ paths: [{ steps: [org, manager] }], limited: false }),
    resolve: async () => { reads++; throw new Error('no fixed object') },
  })
  t.after(stop)
  state.setOpen(true)
  await flush()
  assert.equal(reads, 0)
  assert.equal(state.suggestions.value.length, 1)
  assert.equal(updates.length, 0)
})
