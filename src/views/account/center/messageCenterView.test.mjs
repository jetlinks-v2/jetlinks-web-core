import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire, Module } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { parse, compileScript } from 'vue/compiler-sfc'
import { defineComponent, h, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { createComponentRenderer, flush, walk as all, textContent } from '../../../../tests/helpers/componentRuntime.mjs'

const require = createRequire(import.meta.url)
const labels = require('../../../locales/lang/zh.json')
const directory = fileURLToPath(new URL('.', import.meta.url))
const fixtureKey = '__messageCenterViewFixture'
const fixtures = {
  'vue-i18n': 'export const useI18n=()=>({t:ctx.t,locale:ctx.locale})',
  '@jetlinks-web/hooks': 'export const useRouterParams=()=>({params:ctx.params,clear:()=>{ctx.params.value={}}})',
  '@jetlinks-web/utils': 'export const onlyMessage=(...args)=>ctx.messages.push(args);export const randomString=()=>"fixture"',
  '@jetlinks-web-core/locales': 'export default {global:{t:key=>key}}',
  '@jetlinks-web-core/store/user': 'export const useUserStore=()=>ctx.user',
  '@jetlinks-web-core/api/account/notificationRecord': [
    'getList_api', 'changeStatus_api',
  ].map(name => 'export const '+name+'=(...args)=>ctx.request('+JSON.stringify(name)+',args)').join('\n'),
  '@jetlinks-web-core/layout/components/noticeListHandler': `
    export const queryNoticeRecords=(_providers,params)=>ctx.request('getList_api',[params]);
    export const changeNoticeReadState=(_providers,state,ids)=>ctx.request('changeStatus_api',[state,ids]);
    export const getNoticeDataSource=()=>undefined;
    export const useNoticeDataSourceChanges=()=>{};
  `,
  '@jetlinks-web-core/layout/components/noticeTextResolver': 'export const resolveNoticeTexts=async records=>records',
  'view-dialog': 'export default {props:[\"data\"],setup(p){return()=>require(\"vue\").h(\"detail\",{id:p.data.id})}}',
}

const bundle = await build({
  entryPoints: [directory + 'components/StationMessage/components/NotificationRecord/index.vue'],
  bundle: true, write: false, platform: 'node', format: 'cjs', external: ['vue', 'dayjs'],
  plugins: [{
    name: 'message-center-view-boundaries',
    setup(builder) {
      builder.onResolve({ filter: /StatusTag\/index\.vue$/ }, () => ({
        path: fileURLToPath(new URL('../../../components/StatusTag/index.vue', import.meta.url)),
      }))
      builder.onResolve({ filter: /^@jetlinks-web-core\/components\/ConditionFilter\/utils$/ }, () => ({
        path: fileURLToPath(new URL('../../../components/ConditionFilter/utils.ts', import.meta.url)),
      }))
      builder.onResolve({ filter: /^@jetlinks-web-core\/layout\/components\/noticeUtils$/ }, () => ({
        path: fileURLToPath(new URL('../../../layout/components/noticeUtils.ts', import.meta.url)),
      }))
      builder.onResolve({ filter: /.*/ }, ({ path }) => {
        if (path === './components/ViewDialog.vue') return { path: 'view-dialog', namespace: 'fixture' }
        if (Object.hasOwn(fixtures, path)) return { path, namespace: 'fixture' }
      })
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({
        contents: 'const ctx=globalThis.' + fixtureKey + ';\n' + fixtures[path],
      }))
      builder.onLoad({ filter: /\.vue$/ }, ({ path }) => {
        const { descriptor, errors } = parse(readFileSync(path, 'utf8'), { filename: path })
        assert.deepEqual(errors, [])
        return { contents: compileScript(descriptor, { id: path, inlineTemplate: true }).content, loader: 'ts' }
      })
    },
  }],
})

const ProTable = defineComponent({
  props: ['columns', 'request', 'params', 'defaultParams', 'rowSelection', 'rowClassName'],
  setup(props, { slots, expose }) {
    const rows = ref([])
    const reload = async () => {
      const params = {
        pageIndex: 0, pageSize: 12, ...props.defaultParams, ...props.params,
        terms: [...(props.defaultParams?.terms || []), ...(props.params?.terms || [])],
      }
      const response = await props.request(params)
      rows.value = response.result.data
    }
    onMounted(reload)
    watch(() => props.params, reload, { deep: true })
    expose({ reload })
    return () => h('table', { select: keys => props.rowSelection.onChange(keys) }, [
      slots.headerLeftRender?.(),
      slots.headerRightRender?.(),
      ...(!rows.value.length ? [slots.emptyText?.()] : []),
      ...rows.value.map(record => h('row', { id: record.id, class: props.rowClassName(record) }, [
        slots.state?.(record),
        slots.topicProvider?.(record),
        slots.message?.(record),
        slots.notifyTime?.(record),
        slots.action?.(record),
      ])),
    ])
  },
})

function mountRecord(t, options = {}) {
  const fixture = {
    calls: [], messages: [], saved: [], locale: ref('zh'), params: ref({}),
    user: reactive({ messageInfo: {}, alarmUpdateCount: 0, updateAlarm() { this.alarmUpdateCount++ } }),
    t: (key, values) => (labels[key] || key).replace('{count}', String(values?.count ?? '')),
  }
  fixture.request = async (method, args) => {
    fixture.calls.push({ method, args })
    if (method === 'getList_api') return { success: true, result: { data: options.empty ? [] : [
      {
        id: 'notice-1', topicProvider: 'alarm-device', topicName: '设备告警',
        state: options.state ?? { value: 'unread', text: '未读' }, notifyTime: 1700000000000,
        detail: { title: '烟感异常', summary: '一号楼传感器告警' }, message: '一号楼传感器告警',
      },
    ], total: options.empty ? 0 : 1 } }
    return { success: true, status: 200 }
  }
  globalThis[fixtureKey] = fixture
  const mod = new Module(directory + 'message-view.cjs')
  mod.filename = directory + 'message-view.cjs'
  mod.paths = require.resolve.paths('vue')
  mod._compile(bundle.outputFiles[0].text, mod.filename)
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp(mod.exports.default, {
    category: options.category || 'notification',
    children: [{ provider: 'alarm-device', name: '设备告警', type: { id: 'alarm', name: '告警通知' } }],
    onFilterChange: state => fixture.saved.push(state),
    onNotificationSettings: () => { fixture.settingsOpened = true },
  })
  app.config.globalProperties.$t = fixture.t
  app.component('j-pro-table', ProTable)
  app.component('a-button', defineComponent({
    emits: ['click'], setup: (_props, { slots, emit }) => () => h('button', { onClick: () => emit('click') }, slots.default?.()),
  }))
  for (const [name, type] of [['a-space', 'space'], ['a-tag', 'tag'], ['a-badge', 'badge'], ['j-ellipsis', 'ellipsis'], ['a-popconfirm', 'popconfirm']]) {
    app.component(name, defineComponent({ setup: (_props, { slots }) => () => h(type, slots.default?.()) }))
  }
  app.component('AIcon', defineComponent({ setup: () => () => h('icon') }))
  app.component('ConditionFilter', defineComponent({
    props: ['modelValue', 'fields', 'commonFields'], emits: ['update:modelValue', 'change'],
    setup: (props, { emit }) => () => h('filter', { fields: props.fields, terms: props.modelValue, submit: (terms, filter) => { emit('update:modelValue', terms); emit('change', { terms: filter.terms, filter, where: '' }) } }),
  }))
  for (const name of ['TableActions', 'TableActionsItem']) app.component(name, defineComponent({ setup: (_props, { slots }) => () => h(name, slots.default?.()) }))
  app.component('a-alert', defineComponent({ setup: () => () => h('alert') }))
  app.component('CloudEmpty', defineComponent({ props: ['heading', 'description'], setup: (props, { slots }) => () => h('empty', [props.heading, props.description, slots.default?.()]) }))
  app.mount(root)
  t.after(() => { app.unmount(); delete globalThis[fixtureKey] })
  return { root, fixture }
}

test('真实消息行展示状态、类型、标题摘要，并仅对选中项执行批量已读', async t => {
  const { root, fixture } = mountRecord(t)
  await flush()
  const firstQuery = fixture.calls.find(call => call.method === 'getList_api').args[0]
  assert.deepEqual(firstQuery.terms, [
    { column: 'topicProvider', termType: 'in', value: ['alarm-device'] },
  ])
  const filter = all(root, item => item.type === 'filter')[0]
  assert.deepEqual(filter.props.fields.find(field => field.dataIndex === 'state').search.options.map(option => option.value), ['unread', 'read'])
  const readTerms = [{ column: 'state', termType: 'eq', value: 'read' }]
  filter.props.submit(readTerms, { terms: readTerms })
  await flush()
  assert.equal(fixture.calls.filter(call => call.method === 'getList_api').at(-1).args[0].terms.some(term => term.column === 'state' && term.value === 'read'), true)
  all(root, item => item.type === 'filter')[0].props.submit([], { terms: [] })
  await flush()
  const latestQuery = fixture.calls.filter(call => call.method === 'getList_api').at(-1).args[0]
  assert.equal(latestQuery.terms.some(term => term.column === 'state'), false)
  assert.deepEqual(filter.props.fields.map(field => field.dataIndex), ['message', 'topicProvider', 'state', 'notifyTime'])
  const terms = [{ column: 'message', termType: 'like', value: '烟感' }]
  filter.props.submit(terms, { terms: [{ column: 'message', termType: 'like', value: '%烟感%' }] })
  await flush()
  assert.equal(fixture.calls.filter(call => call.method === 'getList_api').at(-1).args[0].terms.find(term => term.column === 'message').value, '%烟感%')
  const row = all(root, item => item.type === 'row')[0]
  assert.equal(row.props.class, 'notification-record--unread')
  assert.equal(all(row, item => item.props.class?.includes('status-tag--processing')).length, 1)
  assert.match(textContent(row), /未读/)
  assert.match(textContent(row), /告警通知/)
  assert.match(textContent(row), /烟感异常/)
  assert.match(textContent(row), /一号楼传感器告警/)

  const view = all(row, item => item.type === 'button' && textContent(item) === '查看')[0]
  view.props.onClick()
  await flush()
  assert.equal(all(root, item => item.type === 'detail')[0].props.id, 'notice-1')
  assert.equal(fixture.calls.some(call => call.method === 'changeStatus_api'), false)

  const select = all(root, item => item.type === 'table')[0].props.select
  const batch = () => all(root, item => item.props.class === 'notification-record-container__batch')[0]
  assert.equal(batch(), undefined)
  for (const [label, action] of [['取消选择'], ['标为已读', '_read'], ['标为未读', '_unread']]) {
    select(['notice-1'])
    await nextTick()
    assert.match(textContent(batch()), /已选 1 条/)
    button(batch(), label).props.onClick()
    await flush()
    assert.equal(batch(), undefined)
    const updates = fixture.calls.filter(call => call.method === 'changeStatus_api')
    if (action) assert.deepEqual(updates.at(-1).args, [action, ['notice-1']])
    else assert.equal(updates.length, 0)
  }
  assert.equal(fixture.user.alarmUpdateCount, 2)
})

function button(root, label) {
  return all(root, item => item.type === 'button' && textContent(item) === label)[0]
}

test('已读行使用灰色状态，标题打开详情不变更状态', async t => {
  const { root, fixture } = mountRecord(t, { state: 'read' })
  await flush()
  const row = all(root, item => item.type === 'row')[0]
  assert.equal(row.props.class, '')
  assert.equal(all(row, item => item.props.class?.includes('status-tag--disabled')).length, 1)
  button(row, '烟感异常').props.onClick()
  await flush()
  assert.equal(all(root, item => item.type === 'detail')[0].props.id, 'notice-1')
  assert.equal(fixture.calls.some(call => call.method === 'changeStatus_api'), false)
})

test('快捷条件与筛选器双向同步，回显不重复提交，也不重复转换关键词', async t => {
  const { root, fixture } = mountRecord(t)
  await flush()
  const filter = all(root, item => item.type === 'filter')[0]
  const queries = () => fixture.calls.filter(call => call.method === 'getList_api')
  const keyword = { column: 'message', termType: 'like', value: '烟感' }
  const read = { column: 'state', termType: 'eq', value: 'read' }
  const unread = { ...read, value: 'unread' }
  const submit = async terms => {
    filter.props.submit(terms, { terms: terms.map(term => term === keyword ? { ...term, value: '%烟感%' } : term) })
    await flush()
  }
  await submit([keyword, read])
  assert.equal(button(root, '全部').props['aria-pressed'], true)
  for (const label of ['未读', '全部']) {
    const before = queries().length
    button(root, label).props.onClick()
    await flush()
    const saved = fixture.saved.at(-1)
    assert.deepEqual(filter.props.terms, saved.terms)
    filter.props.submit(saved.terms, saved.params)
    await flush()
    assert.equal(queries().length, before + 1)
    assert.equal(fixture.saved.length, before)
    const terms = queries().at(-1).args[0].terms
    assert.equal(terms.find(term => term.column === 'message').value, '%烟感%')
    assert.deepEqual(terms.filter(term => term.column === 'state').map(term => term.value), label === '未读' ? ['unread'] : [])
    assert.equal(button(root, label).props['aria-pressed'], true)
  }
  await submit([keyword, read, unread])
  assert.equal(button(root, '未读').props['aria-pressed'], true)
  assert.equal(filter.props.terms.filter(term => term.column === 'state').length, 1)
  await submit([keyword])
  assert.equal(button(root, '全部').props['aria-pressed'], true)
})

test('通知与公告空态展示原型标题说明，筛选空态不误称没有消息', async t => {
  const { root, fixture } = mountRecord(t, { empty: true })
  await flush()
  let empty = all(root, item => item.type === 'empty')[0]
  assert.match(textContent(empty), /还没有通知/)
  assert.match(textContent(empty), /订阅的告警、导入导出等任务完成后/)
  all(empty, item => item.type === 'button')[0].props.onClick()
  assert.equal(fixture.settingsOpened, true)
  const terms = [{ column: 'message', termType: 'like', value: '测试' }]
  all(root, item => item.type === 'filter')[0].props.submit(terms, { terms })
  await flush()
  empty = all(root, item => item.type === 'empty')[0]
  assert.match(textContent(empty), /没有找到匹配的通知/)
  assert.doesNotMatch(textContent(empty), /还没有通知/)
  all(root, item => item.type === 'table')[0].props.select(['previous'])
  await nextTick()
  const before = fixture.calls.length
  button(empty, '清空筛选').props.onClick()
  await flush()
  assert.equal(fixture.calls.length, before + 1)
  assert.deepEqual(fixture.saved.at(-1), { terms: [], params: { terms: [] } })
  assert.deepEqual(all(root, item => item.type === 'filter')[0].props.terms, [])
  assert.doesNotMatch(textContent(root), /已选|清空筛选/)
  assert.match(textContent(root), /还没有通知/)
  const announcement = mountRecord(t, { empty: true, category: 'announcement' })
  await flush()
  empty = all(announcement.root, item => item.type === 'empty')[0]
  assert.match(textContent(empty), /还没有公告/)
  assert.match(textContent(empty), /维护、新功能和安全公告/)
})

test('退出登录清空 userInfo 时不重新查询站内信列表，切换新用户后恢复刷新', async t => {
  const { fixture } = mountRecord(t)
  fixture.user.userInfo = { id: 'user-1' }
  await flush()
  const countBeforeLogout = fixture.calls.filter(call => call.method === 'getList_api').length

  fixture.user.userInfo = {}
  await flush()
  assert.equal(fixture.calls.filter(call => call.method === 'getList_api').length, countBeforeLogout)

  fixture.user.userInfo = { id: 'user-2' }
  await flush()
  assert.equal(fixture.calls.filter(call => call.method === 'getList_api').length, countBeforeLogout + 1)
})
