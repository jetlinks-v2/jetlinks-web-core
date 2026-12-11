import assert from 'node:assert/strict'
import test from 'node:test'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, textContent, walk } from './helpers/componentRuntime.mjs'

const flush = async () => { await nextTick(); await nextTick() }
const boundaries = {
  'vue-i18n': { useI18n: () => ({ locale: ref('zh'), t: key => key }) },
  '@vueuse/core': { useElementVisibility: () => ref(true), useMediaQuery: () => ref(false) },
}
const SaveFeedback = createDashboardLoader(boundaries)('components/Editable/SaveFeedback.vue').default
const InputEditable = createDashboardLoader({ ...boundaries, './SaveFeedback.vue': { default: SaveFeedback, __esModule: true } })('components/Editable/InputEditable.vue').default
const TranslationInput = defineComponent({ inheritAttrs:false, setup:(_props,{attrs,expose}) => { expose({focus(){}}); return () => h('input',attrs) } })
const TranslationTextarea = defineComponent({ inheritAttrs:false, setup:(_props,{attrs,expose}) => { expose({focus(){}}); return () => h('textarea',attrs) } })
const TranslationTab = defineComponent({ setup:(_props,{slots}) => () => h('span',[slots.tab?.(),slots.default?.()]) })
const TranslationTabs = Object.assign(defineComponent({ props:['activeKey'], setup:(props,{slots,emit}) => () => h('div',{'data-active-language':props.activeKey,onSelectLanguage:key=>emit('update:activeKey',key)},slots.default?.()) }),{TabPane:TranslationTab})
const TranslationButton = defineComponent({ setup:(_props,{slots}) => () => h('button',slots.default?.()) })
const TranslationEditor = createDashboardLoader({...boundaries,'ant-design-vue':{Input:Object.assign(TranslationInput,{TextArea:TranslationTextarea}),Tabs:TranslationTabs,Button:TranslationButton}})('components/I18n/I18nTextEditor.vue').default
const I18nEditable = createDashboardLoader({ ...boundaries, '../Editable/InputEditable.vue': { default: InputEditable, __esModule: true }, './I18nTextEditor.vue': { default: TranslationEditor, __esModule: true } })('components/I18n/I18nTextEditable.vue').default

test('translation drafts retain their editor across a breakpoint and choose the new surface on reopening', async t => {
  const narrow = ref(false)
  const shell = type => defineComponent({ setup: (_props, { slots }) => () => h(type, slots.default?.()) })
  const responsive = { ...boundaries, '@vueuse/core': { ...boundaries['@vueuse/core'], useMediaQuery: () => narrow },
    './I18nTextEditor.vue': { default: TranslationEditor, __esModule: true } }
  const Dialog = createDashboardLoader({ ...responsive, 'ant-design-vue': { Modal: shell('modal'), Drawer: shell('drawer'), Button: TranslationButton } })('components/I18n/I18nTextDialog.vue').default
  const Inline = createDashboardLoader({ ...responsive, '../Editable/InputEditable.vue': { default: InputEditable, __esModule: true },
    './I18nTextDialog.vue': { default: Dialog, __esModule: true } })('components/I18n/I18nTextEditable.vue').default
  const view = mount(Inline, { field: 'name', label: '名称' }); t.after(() => view.app.unmount())
  await view.open(); await view.update('未确认译文')
  const input = view.input()
  narrow.value = true; await flush()
  assert.equal(view.input(), input)
  assert.equal(input.props.value, '未确认译文')
  await view.pressButton('I18n.cancel'); await view.open()
  assert.ok(view.find(node => node.type === 'drawer'))
  await view.update('手机草稿')
  const mobileInput = view.input()
  narrow.value = false; await flush()
  assert.equal(view.input(), mobileInput)
  assert.equal(mobileInput.props.value, '手机草稿')
  assert.deepEqual(view.values, [])
})
const Choice = defineComponent({ inheritAttrs: false, setup: (_props, { attrs, slots }) => () => h('div', [h('input', attrs), slots.dropdownRender?.({ menuNode: h('div') })]) })
const Editable = createDashboardLoader({ ...boundaries, 'ant-design-vue': {
  Input: Choice, InputNumber: Choice, Select: Choice,
  DatePicker: Object.assign({}, Choice, { RangePicker: Choice }), TimePicker: Choice, TimeRangePicker: Choice,
} })('components/Editable/index.vue').default

function mount(component, extra = {}, slots = {}, validate = async () => {}) {
  const props = reactive({ value: '原名称', ...extra }), values = [], changes = [], translations = [], focusCalls = [], dirtyChanges = []
  const instance = ref()
  const { renderer, root } = createComponentRenderer()
  const Input = defineComponent({ inheritAttrs: false, setup: (_props, { attrs, expose }) => {
    expose({ focus(options) { focusCalls.push(options) } })
    return () => h('input', attrs)
  } })
  const Textarea = defineComponent({ inheritAttrs: false, setup: (_props, { attrs, expose }) => {
    expose({ focus(options) { focusCalls.push(options) } })
    return () => h('textarea', attrs)
  } })
  const Form = defineComponent({ setup: (_props, { slots, expose }) => {
    expose({ validate, resetFields() {} })
    return () => h('form', slots.default?.())
  } })
  const Popover = defineComponent({ props: ['open'], setup: (props, { slots }) => () => h('div', { 'data-popover': true }, [slots.default?.(), props.open && slots.content?.()]) })
  const Tabs = defineComponent({ props: ['activeKey'], emits: ['update:activeKey'], setup: (props, { slots, emit }) => () => h('div', { 'data-active-language': props.activeKey, onSelectLanguage: value => emit('update:activeKey', value) }, slots.default?.()) })
  const app = renderer.createApp({ setup: () => () => h(component, {
    ref: instance,
    ...props, 'onUpdate:value': value => { values.push(value); props.value = value },
    'onUpdate:i18nMessages': value => { translations.push(value); props.i18nMessages = value },
    onChange: value => changes.push(value),
    onDirtyChange: value => dirtyChanges.push(value),
  }, slots) })
  app.config.globalProperties.$t = key => key
  app.component('a-input', Input).component('a-textarea', Textarea).component('a-form', Form).component('a-popover', Popover).component('a-tabs', Tabs)
  for (const name of ['j-ellipsis', 'a-form-item', 'a-typography-text', 'a-tab-pane']) app.component(name, defineComponent({ setup: (_props, { slots }) => () => h('span', slots.default?.()) }))
  app.component('a-button', defineComponent({ setup: (_props, { slots }) => () => h('button', slots.default?.()) }))
  app.component('AIcon', defineComponent({ setup: () => () => h('i') }))
  app.mount(root)
  const find = predicate => walk(root, predicate)[0]
  const input = () => find(node => ['input', 'textarea'].includes(node.type))
  const start = async () => { find(node => (node.type === 'button' || node.props.role === 'button') && node.props.onClick)?.props.onClick(); await flush() }
  const update = async value => { input().props['onUpdate:value'](value); await flush() }
  const open = async () => { find(node => node.props['data-popover']).props.onOpenChange(true); await flush() }
  const pressButton = async key => { find(node => node.type === 'button' && node.children.some(child => child.text === key)).props.onClick(); await flush() }
  return { app, root, props, values, changes, translations, focusCalls, dirtyChanges, instance, find, input, start, update, open, pressButton }
}

test('aggregate owners can observe and commit an active text draft without depending on blur', async t => {
  const view = mount(InputEditable); t.after(() => view.app.unmount())
  await view.start(); await view.update('未确认名称')
  assert.equal(view.dirtyChanges.at(-1), true)
  assert.deepEqual(view.values, [])
  assert.equal(await view.instance.value.commit(), true)
  await flush()
  assert.deepEqual(view.values, ['未确认名称'])
  assert.equal(view.dirtyChanges.at(-1), false)
  assert.equal(await view.instance.value.commit(), true)
  assert.equal(view.values.length, 1)
})

test('aggregate commit keeps rejected text edits and their dirty state', async t => {
  const view = mount(InputEditable, { save: async () => false }); t.after(() => view.app.unmount())
  await view.start(); await view.update('保留输入')
  assert.equal(await view.instance.value.commit(), false)
  assert.equal(view.dirtyChanges.at(-1), true)
  assert.equal(view.input().props.value, '保留输入')
  assert.deepEqual(view.values, [])
})

test('translated names expose aggregate commit for text and translation drafts, without dirtying an unchanged panel', async t => {
  const view = mount(I18nEditable, { field: 'name', label: '名称', i18nMessages: { name: { zh: '原名称', en: 'Original' }, description: { en: 'Keep' } } }); t.after(() => view.app.unmount())
  await view.instance.value.edit(); await view.update('新名称')
  assert.equal(view.dirtyChanges.at(-1), true)
  assert.equal(await view.instance.value.commit(), true)
  await flush()
  assert.equal(view.props.value, '新名称')
  assert.equal(view.props.i18nMessages.name.en, 'Original')
  assert.equal(view.dirtyChanges.at(-1), false)
  await view.open()
  assert.equal(view.dirtyChanges.at(-1), false)
  const tabs = view.find(node => node.props['data-active-language'])
  tabs.props.onSelectLanguage('en'); await flush(); await view.update('Updated')
  assert.equal(view.dirtyChanges.at(-1), true)
  assert.equal(await view.instance.value.commit(), true)
  await flush()
  assert.equal(view.props.i18nMessages.name.en, 'Updated')
  assert.deepEqual(view.props.i18nMessages.description, { en: 'Keep' })
  assert.equal(view.dirtyChanges.at(-1), false)
})

test('aggregate translation confirmation preserves invalid translations and reports failure', async t => {
  const view = mount(I18nEditable, { field: 'name', label: '名称', i18nMaxLength: 3 }); t.after(() => view.app.unmount())
  await view.open(); await view.update('too long')
  const confirmation = view.instance.value.commit()
  view.find(node => node.props['data-popover']).props.onOpenChange(false)
  assert.equal(await confirmation, false)
  view.find(node => node.props['data-popover']).props.onOpenChange(false)
  await flush()
  assert.equal(view.dirtyChanges.at(-1), true)
  assert.equal(view.input().props.value, 'too long')
  assert.deepEqual(view.values, [])
})

test('InputEditable keeps a draft while focus moves into its action and commits once only after leaving the whole field', async t => {
  const view = mount(InputEditable, {}, { action: () => h('button', 'extension') }); t.after(() => view.app.unmount())
  await view.start(); await view.update('草稿')
  assert.deepEqual(view.focusCalls, [{ preventScroll: true }])
  const inside = {}, scope = { contains: value => value === inside, ownerDocument: { activeElement: inside } }
  const root = view.find(node => String(node.props.class || '').includes('input-editable--'))
  await root.props.onFocusout({ currentTarget: scope, relatedTarget: inside })
  assert.deepEqual(view.values, []); assert.equal(view.input().props.value, '草稿')
  scope.ownerDocument.activeElement = null
  await root.props.onFocusout({ currentTarget: scope, relatedTarget: null }); await flush()
  assert.deepEqual(view.values, ['草稿']); assert.deepEqual(view.changes, ['草稿'])
})

const keyEvent = (key, extra = {}) => ({ key, preventDefault() {}, stopPropagation() {}, ...extra })

test('continuous inputs expose the shared surface without focusing, sync drafts immediately and leave Escape to their host', async t => {
  for (const component of [InputEditable, Editable]) {
    const view = mount(component, { mode: 'form', type: 'string' }); t.after(() => view.app.unmount())
    assert.ok(view.input())
    assert.deepEqual(view.focusCalls, [])
    await view.update('连续草稿')
    assert.deepEqual(view.values, ['连续草稿'])
    assert.deepEqual(view.changes, ['连续草稿'])
    let intercepted = false
    const event = keyEvent('Escape', { preventDefault() { intercepted = true }, stopPropagation() { intercepted = true } })
    const handler = view.input().props.onKeydown || view.find(node => node.props.onKeydown)?.props.onKeydown
    handler?.(event); await flush()
    assert.equal(intercepted, false)
    assert.equal(view.input().props.value, '连续草稿')
    view.props.value = '外部草稿'; await flush()
    assert.equal(view.input().props.value, '外部草稿')
  }
})

test('continuous choices stay closed until requested and keep their input after choosing a zero value', async t => {
  const view = mount(Editable, { mode: 'form', type: 'select', componentProps: { defaultOpen: true, options: [{label:'零',value:0}] } }); t.after(() => view.app.unmount())
  assert.equal(view.input().props.open, false)
  view.input().props.onChange(0); await flush()
  assert.deepEqual(view.values, [0])
  assert.ok(view.input())
  assert.equal(view.input().props.value, 0)
})

test('custom single choices search labels and identifiers, preserve unknown and zero values, and commit one scalar without extra actions', async t => {
  const view = mount(Editable, { mode:'form', type:'select', allowCustom:true, value:'legacy/unit', componentProps:{options:[{label:'百分比',value:'percent'},{label:'零',value:0}],allowClear:true} }); t.after(()=>view.app.unmount())
  assert.equal(view.input().props.value,'legacy/unit')
  assert.ok(view.input().props.options.some(option=>option.value==='legacy/unit'))
  assert.equal(view.input().props['filter-option']('PERCENT',{label:'百分比',value:'percent'}),true)
  assert.equal(view.input().props['filter-option']('零',{label:'零',value:0}),true)
  view.input().props.onSearch('百分比'); await flush()
  assert.equal(view.input().props.options.some(option=>option.value==='百分比'),false,'an exact display label must not offer a duplicate unit ID')
  view.input().props.onSearch('kWh/台'); await flush()
  assert.equal(view.input().props.options.find(option=>option.value==='kWh/台').title,'kWh/台')
  assert.deepEqual(view.values,[],'typing a search is not a value change')
  view.input().props.onChange('kWh/台'); await flush()
  assert.deepEqual(view.values,['kWh/台'])
  assert.equal(view.input().props.open,false)
  assert.equal(view.input().props['search-value'],'')
  assert.equal(walk(view.root,node=>node.type==='button').length,0,'single choice does not add a second save/cancel footer')
  view.input().props.onSearch('discarded'); await flush()
  view.input().props.onDropdownVisibleChange(false); await flush()
  assert.equal(view.input().props.options.some(option=>option.value==='discarded'),false)
  assert.deepEqual(view.values,['kWh/台'])
  view.input().props.onChange(0); await flush();assert.equal(view.props.value,0)
  view.input().props.onChange(undefined); await flush();assert.equal(view.props.value,undefined)
})

test('custom option content gets room without dropping caller popup settings', async t => {
  const view=mount(Editable,{mode:'form',type:'select',componentProps:{options:[{label:'A long type',value:'double'}],dropdownMatchSelectWidth:undefined,dropdownStyle:{zIndex:1071},dropdownClassName:'host-options'}},{option:()=>h('span','type')});t.after(()=>view.app.unmount())
  assert.equal(view.input().props['dropdown-match-select-width'],false)
  assert.equal(view.input().props['dropdown-style'].zIndex,1071)
  assert.match(view.input().props['dropdown-style'].minWidth,/224px/)
  assert.equal(view.input().props['dropdown-class-name'],'editable-field__popup host-options')
})

test('the shared editor owns its value channel when wrappers forward native selection props', async t => {
  let forwarded=0
  const view=mount(Editable,{mode:'form',type:'select',value:'double',componentProps:{value:{type:'double'},'onUpdate:value':()=>forwarded++,options:[{value:'double',label:'Double'},{value:'string',label:'Text'}]}});t.after(()=>view.app.unmount())
  assert.equal(view.input().props.value,'double')
  assert.equal(typeof view.input().props['onUpdate:value'],'function')
  view.input().props.onChange('string');await flush()
  assert.deepEqual(view.values,['string'])
  assert.equal(forwarded,0)
})

test('selection popups escape scroll clipping, retain fullscreen ownership and respect explicit containers', async t => {
  const view=mount(Editable,{mode:'form',type:'select',componentProps:{getPopupContainer:undefined}});t.after(()=>view.app.unmount())
  const body={},fullscreen={},ownerDocument={body,fullscreenElement:null}
  assert.equal(view.input().props['get-popup-container']({ownerDocument}),body)
  ownerDocument.fullscreenElement=fullscreen
  assert.equal(view.input().props['get-popup-container']({ownerDocument}),fullscreen)
  const custom={};view.props.componentProps={getPopupContainer:()=>custom};await flush()
  assert.equal(view.input().props['get-popup-container']({ownerDocument}),custom)
})

test('unsaved indicators track changed drafts, disappear at the baseline and reset on cancellation', async t => {
  for (const textarea of [false, true]) {
    const view = mount(InputEditable, { textarea, saveFeedback: true }); t.after(() => view.app.unmount())
    const indicator = () => view.find(node => node.props['aria-label'] === 'Editable.unsaved')
    const reserved = () => !!view.find(node => String(node.props.class || '').split(' ').includes('input-editable--has-feedback'))
    assert.equal(indicator(), undefined)
    assert.equal(reserved(), true)
    await view.start(); assert.equal(indicator(), undefined)
    await view.update('已修改'); assert.ok(indicator())
    assert.equal(reserved(), true)
    assert.equal(indicator().props.title, 'Editable.unsaved')
    await view.update('原名称'); assert.equal(indicator(), undefined)
    assert.equal(reserved(), true, 'returning to the baseline hides the indicator without removing its width')
    await view.update('取消草稿'); assert.ok(indicator())
    view.input().props.onKeydown(keyEvent('Escape')); await flush()
    assert.equal(indicator(), undefined); assert.deepEqual(view.values, [])
  }
})

test('automatic save feedback distinguishes pending, failed and acknowledged writes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let finish
  const view = mount(InputEditable, { saveFeedback: true, save: () => new Promise(resolve => { finish = resolve }) }); t.after(() => view.app.unmount())
  const indicator = () => view.find(node => node.props['aria-label'] === 'Editable.unsaved')
  await view.start(); await view.update('待保存')
  const first = view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.ok(view.find(node => node.props['aria-label'] === 'Editable.saving'))
  assert.equal(indicator(), undefined); assert.equal(view.input().props.disabled, true)
  finish(false); await flush()
  t.mock.timers.tick(499); await flush()
  assert.ok(view.find(node => node.props['aria-label'] === 'Editable.saving'))
  t.mock.timers.tick(1); await first; await flush()
  assert.ok(indicator()); assert.deepEqual(view.values, [])
  const retry = view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.ok(view.find(node => node.props['aria-label'] === 'Editable.saving'))
  finish(true); await flush()
  assert.ok(view.find(node => node.props['aria-label'] === 'Editable.saving'))
  t.mock.timers.tick(500); await retry; await flush()
  assert.equal(indicator(), undefined); assert.deepEqual(view.values, ['待保存'])
  assert.ok(view.find(node => node.props['aria-label'] === 'Editable.saved'))
  assert.equal(view.input(), undefined)
  t.mock.timers.tick(1800); await flush()
  assert.ok(view.find(node => node.props['aria-label'] === 'Editable.saved'))
  t.mock.timers.tick(200); await flush()
  assert.equal(view.find(node => node.props['aria-label'] === 'Editable.saved'), undefined)
})

test('inline translated names persist the whole changed field before emitting accepted updates',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const writes=[]
  const view=mount(I18nEditable,{field:'name',label:'名称',i18nMessages:{name:{zh:'原名称',de:'Name'},description:{ja:'説明'}},saveFeedback:true,save:async change=>{writes.push(change);return true}})
  t.after(()=>view.app.unmount())
  await view.start();await view.update('已保存名称')
  const pending=view.input().props.onPressEnter({isComposing:false});await flush()
  assert.deepEqual(view.values,[])
  assert.deepEqual(writes[0],{value:'已保存名称',i18nMessages:{name:{zh:'已保存名称',de:'Name'},description:{ja:'説明'}}})
  t.mock.timers.tick(500);await pending;await flush()
  assert.deepEqual(view.values,['已保存名称'])
})

test('a shared edit request activates the inline text without committing or changing translations',async t=>{
  const view=mount(I18nEditable,{field:'name',label:'名称',editRequest:0});t.after(()=>view.app.unmount())
  assert.equal(view.input(),undefined)
  view.props.editRequest=1;await flush();await flush()
  assert.ok(view.input());assert.deepEqual(view.values,[])
  assert.ok(view.find(node=>String(node.props.class).includes('input-editable--action-inside')))
})

test('inline translation panel retains rejected drafts and emits only after a successful retry',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  let accept=false
  const writes=[]
  const view=mount(I18nEditable,{field:'name',label:'名称',i18nMessages:{name:{zh:'原名称',en:'Original'}},saveFeedback:true,save:async change=>{writes.push(change);return accept}})
  t.after(()=>view.app.unmount())
  await view.open();await view.update('翻译草稿')
  const apply=()=>view.find(node=>node.type==='button'&&node.children.some(child=>child.text==='I18n.apply')).props.onClick()
  const rejected=apply();await flush()
  assert.equal(view.input().props.disabled,true);assert.deepEqual(view.values,[])
  t.mock.timers.tick(500);await rejected;await flush()
  assert.equal(view.input().props.value,'翻译草稿');assert.ok(view.find(node=>node.props.role==='alert'))
  accept=true
  const retried=apply();t.mock.timers.tick(500);await retried;await flush()
  assert.deepEqual(view.values,['翻译草稿']);assert.equal(writes.length,2)
  assert.equal(writes[1].i18nMessages.name.en,'Original')
})

test('saved feedback resets on a new edit and is not claimed for unchanged or local-only submissions', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const view = mount(InputEditable, { saveFeedback: true, save: async () => true }); t.after(() => view.app.unmount())
  const status = () => view.find(node => String(node.props.class || '').split(' ').includes('input-editable__status'))
  await view.start(); await view.update('已确认')
  const first = view.input().props.onPressEnter({ isComposing: false }); await flush()
  t.mock.timers.tick(500); await first; await flush()
  assert.equal(status().props['aria-label'], 'Editable.saved')
  await view.start(); assert.equal(status(), undefined)
  await view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.equal(status(), undefined)
  await view.start(); await view.update('再次确认')
  const second = view.input().props.onPressEnter({ isComposing: false }); await flush()
  t.mock.timers.tick(500); await second; await flush()
  t.mock.timers.tick(1500); await flush()
  assert.equal(status().props['aria-label'], 'Editable.saved')
  await view.start(); await view.update('取消本次修改')
  view.input().props.onKeydown(keyEvent('Escape')); await flush()
  t.mock.timers.tick(2000); await flush()
  assert.equal(status(), undefined)
  const local = mount(InputEditable, { saveFeedback: true }); t.after(() => local.app.unmount())
  await local.start(); await local.update('本地草稿')
  await local.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.equal(local.find(node => node.props['aria-label'] === 'Editable.saved'), undefined)
})

test('save feedback is opt-in and can be turned off during a pending write', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let finish
  const view = mount(InputEditable, { save: () => new Promise(resolve => { finish = resolve }) }); t.after(() => view.app.unmount())
  const status = () => view.find(node => String(node.props.class || '').split(' ').includes('input-editable__status'))
  await view.start(); await view.update('默认无反馈')
  const first = view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.equal(status(), undefined)
  finish(true); await first; await flush()
  assert.deepEqual(view.values, ['默认无反馈']); assert.equal(status(), undefined)
  view.props.saveFeedback = true; await flush()
  await view.start(); await view.update('按需开启')
  const second = view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.equal(status().props['aria-label'], 'Editable.saving')
  view.props.saveFeedback = false; await flush()
  assert.equal(status(), undefined)
  finish(true); t.mock.timers.tick(500); await second; await flush()
  assert.equal(status(), undefined)
})

test('thrown saves keep feedback visible for the minimum interval and retain the draft', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const view = mount(InputEditable, { saveFeedback: true, save: async () => { throw new Error('offline') } }); t.after(() => view.app.unmount())
  await view.start(); await view.update('请求异常草稿')
  const pending = view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.ok(view.find(node => node.props['aria-label'] === 'Editable.saving'))
  t.mock.timers.tick(500); await pending; await flush()
  assert.ok(view.find(node => node.props['aria-label'] === 'Editable.unsaved'))
  assert.equal(view.input().props.value, '请求异常草稿')
  assert.ok(view.find(node => node.props.role === 'alert')); assert.deepEqual(view.values, [])
})

test('unmounting during minimum feedback time ignores the late accepted result', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const view = mount(InputEditable, { saveFeedback: true, save: async () => true })
  await view.start(); await view.update('离开前的修改')
  const pending = view.input().props.onPressEnter({ isComposing: false }); await flush()
  view.app.unmount()
  t.mock.timers.tick(500); await pending; await flush()
  assert.deepEqual(view.values, [])
})

test('multiline input preserves paragraphs, ignores blur and plain Enter, and commits on Ctrl/Cmd+Enter', async t => {
  for (const modifier of ['ctrlKey', 'metaKey']) {
    const view = mount(InputEditable, { textarea: true, value: '第一段\n第二段' }); t.after(() => view.app.unmount())
    await view.start(); await view.update('第一段\n第二段\n补充')
    await view.input().props.onKeydown(keyEvent('Enter'))
    const root = view.find(node => String(node.props.class || '').includes('input-editable--'))
    await root.props.onFocusout({}); await flush()
    assert.deepEqual(view.values, [])
    await view.input().props.onKeydown(keyEvent('Enter', { [modifier]: true, isComposing: true })); await flush()
    assert.deepEqual(view.values, [])
    await view.input().props.onKeydown(keyEvent('Enter', { [modifier]: true })); await flush()
    assert.deepEqual(view.values, ['第一段\n第二段\n补充'])
    assert.equal(view.input(), undefined)
  }
})

test('multiline cancel restores the baseline, and failed or pending saves preserve the draft without duplicate writes', async t => {
  let finish, calls = 0
  const view = mount(InputEditable, { textarea: true, save: () => { calls++; return new Promise(resolve => { finish = resolve }) } }); t.after(() => view.app.unmount())
  await view.start(); await view.update('未保存\n多行')
  await view.pressButton('Editable.save')
  await view.input().props.onKeydown(keyEvent('Enter', { ctrlKey: true })); await flush()
  assert.equal(calls, 1)
  finish(false); await flush()
  assert.deepEqual(view.values, []); assert.equal(view.input().props.value, '未保存\n多行')
  await view.input().props.onKeydown(keyEvent('Escape')); await flush()
  assert.equal(view.input(), undefined); assert.equal(view.props.value, '原名称')
})

test('multiline translation handoff and language changes share one draft and one confirmation', async t => {
  const view = mount(I18nEditable, { textarea: true, field: 'description', label: '说明', value: '原说明\n第二段', i18nMessages: { description: { zh: '原说明\n第二段', en: 'Original', fr: 'Conservé' }, name: { en: 'Name' } } }); t.after(() => view.app.unmount())
  await view.start(); await view.update('新说明\n保留换行'); await view.open()
  assert.deepEqual(view.values, [])
  const tabs = view.find(node => node.props['data-active-language'] === 'zh')
  const languageInput = () => view.find(node => node.type === 'textarea')
  tabs.props.onSelectLanguage('en'); await flush()
  languageInput().props['onUpdate:value']('First paragraph\nSecond paragraph'); await flush()
  tabs.props.onSelectLanguage('zh'); await flush()
  assert.equal(languageInput().props.value, '新说明\n保留换行')
  tabs.props.onSelectLanguage('en'); await flush()
  assert.equal(languageInput().props.value, 'First paragraph\nSecond paragraph')
  await view.pressButton('I18n.apply')
  assert.deepEqual(view.values, ['新说明\n保留换行']); assert.equal(view.changes.length, 1)
  assert.deepEqual(view.translations[0], { description: { zh: '新说明\n保留换行', en: 'First paragraph\nSecond paragraph', fr: 'Conservé' }, name: { en: 'Name' } })
})

test('InputEditable does not submit the Enter key used to confirm an IME composition', async t => {
  const view = mount(InputEditable); t.after(() => view.app.unmount())
  await view.start(); await view.update('入力中')
  await view.input().props.onPressEnter({ isComposing: true }); await flush()
  assert.deepEqual(view.values, [])
  await view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.deepEqual(view.values, ['入力中'])
})

test('single-line confirmation prevents an enclosing form submission without blocking IME confirmation', async t => {
  const view = mount(InputEditable); t.after(() => view.app.unmount())
  await view.start(); await view.update('确认一次')
  let prevented = 0
  view.input().props.onKeydown(keyEvent('Enter', { isComposing: true, preventDefault() { prevented++ } }))
  assert.equal(prevented, 0)
  view.input().props.onKeydown(keyEvent('Enter', { preventDefault() { prevented++ } }))
  await view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.equal(prevented, 1)
  assert.deepEqual(view.values, ['确认一次'])
})

test('translation handoff retains the text draft locally; Cancel discards it without publishing value or translations', async t => {
  const view = mount(I18nEditable, { field: 'name', label: '名称', i18nMessages: { name: { zh: '原名称', en: 'Original' } } }); t.after(() => view.app.unmount())
  await view.start(); await view.update('未确认名称'); await view.open()
  assert.deepEqual(view.values, []); assert.deepEqual(view.translations, [])
  assert.equal(view.input().props.value, '未确认名称')
  await view.pressButton('I18n.cancel')
  assert.deepEqual(view.values, []); assert.deepEqual(view.translations, []); assert.equal(view.props.value, '原名称')
})

test('translation confirmation publishes one bundle, reads platform languages, and preserves unexposed languages and other fields', async t => {
  const view = mount(I18nEditable, { field: 'name', label: '名称', i18nMessages: { name: { zh: '原名称', en: 'Original', de: 'Originalname' }, description: { en: 'Description' } } }); t.after(() => view.app.unmount())
  await view.start(); await view.update('新名称'); await view.open()
  const tabs = view.find(node => node.props['data-active-language'])
  tabs.props.onSelectLanguage('ja'); await flush()
  view.input().props['onUpdate:value']('新しい名前'); await flush()
  tabs.props.onSelectLanguage('zh'); await flush()
  assert.equal(view.input().props.value, '新名称')
  await view.pressButton('I18n.apply')
  assert.deepEqual(view.values, ['新名称']); assert.equal(view.changes.length, 1)
  assert.deepEqual(view.translations[0], { name: { zh: '新名称', en: 'Original', ja: '新しい名前', de: 'Originalname' }, description: { en: 'Description' } })
})

test('opening a missing translation leaves fallback text as a placeholder instead of copying it into translation data', async t => {
  const view = mount(I18nEditable, { field: 'name', label: '名称', i18nMessages: { name: { en: 'Original' } } }); t.after(() => view.app.unmount())
  await view.open()
  assert.equal(view.input().props.value ?? '', '')
  await view.pressButton('I18n.apply')
  assert.equal(Object.hasOwn(view.translations[0].name, 'zh'), false)
  assert.equal(view.translations[0].name.en, 'Original')
  assert.equal(view.props.value, '原名称', 'confirming an empty translation must preserve its displayed fallback')
})

test('queued blur is invalidated by unmount or cancelling and reopening the field', async () => {
  for (const unmount of [true, false]) {
    let calls = 0
    const view = mount(InputEditable, { save: async () => { calls++; return true } })
    await view.start(); await view.update('旧草稿')
    const root = view.find(node => String(node.props.class || '').includes('input-editable--'))
    const queued = root.props.onFocusout({ currentTarget: { contains: () => false, ownerDocument: { activeElement: null } }, relatedTarget: null })
    if (unmount) view.app.unmount()
    else {
      view.input().props.onKeydown(keyEvent('Escape'))
      await view.start(); await view.update('新草稿')
    }
    await queued
    assert.equal(calls, 0)
    if (!unmount) view.app.unmount()
  }
})

test('single-line keyboard completion returns focus, while pointer blur respects the next target', async t => {
  for (const key of ['Enter', 'Escape']) {
    const view = mount(InputEditable); t.after(() => view.app.unmount())
    const trigger = view.find(node => node.type === 'button' && node.props.onClick)
    await view.start(); await view.update('新名称')
    if (key === 'Enter') await view.input().props.onPressEnter({ isComposing: false })
    else view.input().props.onKeydown(keyEvent(key))
    await flush()
    assert.deepEqual(trigger.focused, { preventScroll: true })
  }
  const view = mount(InputEditable); t.after(() => view.app.unmount())
  const trigger = view.find(node => node.type === 'button' && node.props.onClick)
  await view.start(); await view.update('移开后保存')
  await view.find(node => node.props.onFocusout).props.onFocusout({ currentTarget: { contains: () => false, ownerDocument: { activeElement: {} } }, relatedTarget: null })
  await flush()
  assert.equal(trigger.focused, undefined)
})

test('a thrown save keeps the input and provides a recoverable field error', async t => {
  const view = mount(InputEditable, { save: async () => { throw new Error('offline') } }); t.after(() => view.app.unmount())
  await view.start(); await view.update('未保存')
  await view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.equal(view.input().props.value, '未保存')
  assert.equal(view.input().props.status, 'error')
  assert.deepEqual(view.values, [])
  assert.ok(view.find(node => node.props.role === 'alert'))
})

test('the blur caused by a pending save cannot automatically retry a failed submission', async t => {
  let finish, calls = 0
  const view = mount(InputEditable, { save: () => ++calls === 1 ? new Promise(resolve => { finish = resolve }) : Promise.resolve(false) }); t.after(() => view.app.unmount())
  await view.start(); await view.update('draft')
  const saved = view.input().props.onPressEnter({ isComposing: false })
  finish(false)
  const blurred = view.find(node => node.props.onFocusout).props.onFocusout({ currentTarget: { contains: () => false, ownerDocument: { activeElement: null } }, relatedTarget: null })
  await Promise.all([saved, blurred]); await flush()
  assert.equal(calls, 1)
  assert.ok(view.input())
})

test('the inline measurement retains its saved text while the editor owns an unconfirmed draft', async t => {
  for (const type of ['string', 'number', 'select', 'date', 'time', 'dateRange', 'timeRange']) {
    const view = mount(Editable, { type, value: type.endsWith('Range') ? ['start', 'end'] : 'original' }); t.after(() => view.app.unmount())
    const trigger = () => view.find(node => String(node.props.class || '').split(' ').includes('text'))
    const baseline = textContent(trigger())
    await view.start(); await view.update(type.endsWith('Range') ? ['a much longer draft', 'end'] : 'a much longer draft')
    assert.equal(textContent(trigger()), baseline)
    assert.deepEqual(view.values, [])
  }
})

test('single-line input measures accepted text while editing and updates that measurement after saving', async t => {
  const view = mount(InputEditable, { value: 'A', trigger: 'text', save: async () => true }); t.after(() => view.app.unmount())
  const trigger = () => view.find(node => String(node.props.class || '').split(' ').includes('input-editable__text'))
  await view.start()
  for (const draft of ['Name'.repeat(16), 'B', 'A']) {
    await view.update(draft)
    assert.equal(textContent(trigger()), 'A')
    assert.equal(view.input().props.value, draft)
  }
  await view.update('Accepted name')
  await view.input().props.onPressEnter({ isComposing: false }); await flush()
  assert.equal(textContent(trigger()), 'Accepted name')
  assert.deepEqual(view.values, ['Accepted name'])
})

test('inline form edits retain the accepted reading slot without duplicate input IDs or exposing password drafts', async t => {
  const Control = Object.assign(TranslationInput, { Password: TranslationInput, TextArea: TranslationTextarea })
  const Field = createDashboardLoader({ ...boundaries, 'ant-design-vue': { Input: Control, InputNumber: TranslationInput, Select: TranslationInput } })('components/InlineEditForm/InlineEditField.vue').default
  for (const [editor, initialValue, expected, draft] of [['text', 'accepted', 'accepted', 'a much longer draft'], ['number', 0, '0', 123456], ['password', '', '••••••••', 'unconfirmed secret']]) {
    const props = reactive({ field: { key: editor, label: editor, editor, value: initialValue, initialValue, secretSet: true }, mode: 'detail', disabled: false, messages: { empty: 'Empty' } })
    const instance = ref(), { renderer, root } = createComponentRenderer()
    const app = renderer.createApp({ setup: () => () => h(Field, { ...props, ref: instance, onChange: (_, value) => { props.field.value = value } }) })
    app.mount(root); t.after(() => app.unmount())
    const reading = walk(root, node => node.type === 'button' && node.props.onClick)[0]
    const inputId = reading.props.id
    instance.value.begin(); await flush()
    const input = walk(root, node => node.type === 'input')[0]
    input.props['onUpdate:value'](draft); await flush()
    assert.ok(walk(root, node => node === reading).length)
    assert.equal(textContent(reading), expected)
    assert.equal(reading.props['aria-hidden'], true)
    assert.equal(reading.props.disabled, true)
    assert.equal(input.props.value, draft)
    assert.equal(walk(root, node => node.props.id === inputId).length, 1)
    await walk(root, node => node.props.onKeydown)[0].props.onKeydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} }); await flush()
    assert.equal(reading.props['aria-hidden'], undefined)
    assert.equal(reading.props.id, inputId)
    assert.equal(props.field.value, initialValue)
  }
})

test('multi-select and tags keep all choices as one draft until explicit confirmation or cancellation', async t => {
  for (const mode of ['multiple', 'tags']) {
    const view = mount(Editable, { value: ['one'], type: 'select', componentProps: { mode, options: [{ value: 'one', label: 'One' }, { value: 'two', label: 'Two' }] } }); t.after(() => view.app.unmount())
    await view.start(); await view.update(['one', 'two'])
    assert.equal(view.input().props.open, true)
    assert.equal(view.input().props['max-tag-count'], 0)
    assert.equal(view.input().props['max-tag-placeholder'](), 'One, Two')
    view.input().props.onChange(['one', 'two']); await flush()
    assert.deepEqual(view.values, [])
    await view.find(node => node.props.onFocusout).props.onFocusout({})
    assert.ok(view.input())
    await view.pressButton('Editable.save')
    assert.deepEqual(view.values, [['one', 'two']])
    await view.start(); await view.update(['two'])
    view.input().props.onDropdownVisibleChange(false); await flush()
    view.find(node => node.props.onKeydown).props.onKeydown(keyEvent('Escape')); await flush()
    assert.deepEqual(view.props.value, ['one', 'two'])
    assert.equal(!!view.input(), false)
  }
})

test('a single choice opens on activation, retains the accepted value and respects an explicitly closed popup', async t => {
  for (const appearance of [{}, { open: false }, { defaultOpen: false }]) {
    const view = mount(Editable, { value: 'one', type: 'select', componentProps: { options: [{ value: 'one', label: 'One' }], ...appearance } }); t.after(() => view.app.unmount())
    await view.start()
    assert.equal(view.input().props.open, !('open' in appearance || 'defaultOpen' in appearance))
    assert.deepEqual(view.values, [], 'opening a choice must not accept or save a draft')
  }
})

test('an explicitly closed multi-select popup leaves Escape available to cancel the field', async t => {
  const view = mount(Editable, { value: ['one'], type: 'select', componentProps: { mode: 'multiple', open: false, defaultOpen: true } }); t.after(() => view.app.unmount())
  await view.start()
  assert.equal(view.input().props.open, false)
  view.find(node => node.props.onKeydown).props.onKeydown(keyEvent('Escape')); await flush()
  assert.equal(!!view.input(), false)
  assert.deepEqual(view.values, [])
})

test('popup callbacks reach the owner once while preserving internal state and the accepted value', async t => {
  for (const type of ['select', 'date', 'time', 'dateRange', 'timeRange']) {
    const calls = [], event = type === 'select' ? 'onDropdownVisibleChange' : 'onOpenChange'
    const view = mount(Editable, { type, componentProps: { [event]: open => calls.push(open) } }); t.after(() => view.app.unmount())
    await view.start()
    view.input().props[event](true); await flush()
    if (type === 'select') assert.equal(view.input().props.open, true)
    view.input().props[event](false); await flush()
    if (type === 'select') assert.equal(view.input().props.open, false)
    assert.deepEqual(calls, [true, false])
    assert.deepEqual(view.values, [])
  }
})

test('choice popups own Enter and the first Escape; only native change commits a completed value', async t => {
  for (const type of ['select', 'date', 'time', 'dateRange', 'timeRange']) {
    const initial = type.endsWith('Range') ? ['2026-11-01', '2026-11-07'] : 'one'
    const next = type.endsWith('Range') ? ['2026-11-02', '2026-11-08'] : 'two'
    const view = mount(Editable, { type, value: initial }); t.after(() => view.app.unmount())
    await view.start()
    const root = view.find(node => node.props.onFocusout)
    const open = view.input().props[type === 'select' ? 'onDropdownVisibleChange' : 'onOpenChange']
    open(true)
    root.props.onKeydown(keyEvent('Enter')); root.props.onKeydown(keyEvent('Escape')); await flush()
    assert.ok(view.input()); assert.deepEqual(view.values, [])
    const escape = keyEvent('Escape')
    root.props.onKeydownCapture(escape)
    open(false)
    root.props.onKeydown(escape); await flush()
    assert.ok(view.input(), 'closing a popup before bubbling Escape must not cancel its field')
    view.input().props.onChange(next); await flush()
    assert.deepEqual(view.values, [next])
    assert.deepEqual(view.find(node => node.props.role === 'button').focused, { preventScroll: true })
  }
})

test('translation cancellation discards a draft and a later session initializes from the saved baseline', async t => {
  const view = mount(I18nEditable, { field: 'name', label: '名称' }); t.after(() => view.app.unmount())
  await view.open(); await view.update('discarded'); await view.pressButton('I18n.cancel')
  await view.open()
  assert.equal(view.input().props.value ?? '', '')
  assert.deepEqual(view.values, []); assert.deepEqual(view.translations, [])
})
