import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import {cloneDeep} from 'lodash-es'
import {createComponentLoader,createComponentRenderer,flush,passthrough,walk} from './helpers/componentRuntime.mjs'

const load=createComponentLoader()
const {enabledMetadataSections,useMetadataDocument,validateMetadataSection}=load('components/Metadata/document.ts')
const {canEditModelItem}=load('components/Metadata/SectionEditor/model.ts')
const {getMetadataItemByType}=load('components/Metadata/defaults.ts')
const field=id=>({id,name:id,valueType:{type:'object',properties:[]},expands:{custom:false}})

test('section selection is ordered, deduplicated and explicit empty selection stays empty',()=>{
  assert.deepEqual(enabledMetadataSections(),['properties','functions','events','tags'])
  assert.deepEqual(enabledMetadataSections(['events','properties','events']),['events','properties'])
  assert.deepEqual(enabledMetadataSections([]),[])
})

test('editing selected sections preserves disabled sections and unknown model data without shared references',async t=>{
  const input={properties:[field('size')],functions:[{id:'unfinished',inputs:[{id:'unknown'}]}],custom:{enabled:false},expands:{zero:0}}
  const props=vue.reactive({value:cloneDeep(input),scopeKey:'one',sections:['properties'],readonly:false}),events=[]
  const scope=vue.effectScope(),session=scope.run(()=>useMetadataDocument(props,value=>events.push(value)));t.after(()=>scope.stop())
  session.update('functions',[]);assert.equal(events.length,0)
  const rows=[{...field('size'),name:'Edited'}];session.update('properties',rows);rows[0].name='External mutation'
  assert.equal(session.draft.value.properties[0].name,'Edited')
  assert.deepEqual(events[0].functions,input.functions);assert.deepEqual(events[0].custom,{enabled:false})
  assert.deepEqual(events[0].expands,{zero:0});assert.equal(input.properties[0].name,'size')
  events[0].custom.enabled=true;assert.equal(session.draft.value.custom.enabled,false)
  props.sections=[];await flush();session.update('properties',[]);assert.equal(session.draft.value.properties.length,1)
  props.sections=['properties'];props.readonly=true;await flush();session.update('properties',[]);assert.equal(events.length,1)
})

test('external updates retain dirty drafts, discard accepts the remote version and scope changes reset the session',async t=>{
  const props=vue.reactive({value:{properties:[field('first')]},scopeKey:'one',sections:['properties']}),scope=vue.effectScope()
  const session=scope.run(()=>useMetadataDocument(props,()=>{}));t.after(()=>scope.stop())
  session.update('properties',[field('draft')]);props.value={properties:[field('remote')]};await flush()
  assert.equal(session.incoming.value.properties[0].id,'remote');assert.equal(session.draft.value.properties[0].id,'draft')
  session.discard();assert.equal(session.draft.value.properties[0].id,'remote');assert.equal(session.dirty.value,false)
  session.update('properties',[field('draft')]);props.scopeKey='two';props.value={properties:[]};await flush()
  assert.deepEqual(session.draft.value,{properties:[]});assert.equal(session.dirty.value,false)
})

test('generic metadata has no implicit device inheritance, source or event-level policy',()=>{
  const context={scope:'model',kind:'properties',readonly:false,canAdd:true,canEditExisting:true,immutableIds:['size']}
  const row={...field('size'),expands:{isProduct:true}}
  assert.equal(canEditModelItem(row,context),true)
  assert.equal(canEditModelItem(row,{...context,isInherited:item=>!!item.expands.isProduct}),false)
  assert.equal(getMetadataItemByType('properties').expands.source,undefined)
  assert.equal(getMetadataItemByType('events').expands.level,undefined)
})

function mountPropertyEditor(t, dataSource = []) {
  const loader = createComponentLoader({ 'vue-i18n': { useI18n: () => ({ t: key => key }) } })
  const { useThingModelEditor } = loader('components/Metadata/SectionEditor/useThingModelEditor.ts')
  const context = { scope: 'model', kind: 'properties', readonly: false, canAdd: true, canEditExisting: true, immutableIds: [] }
  const { renderer, root } = createComponentRenderer()
  let editor
  const app = renderer.createApp({
    setup() {
      editor = useThingModelEditor({ dataSource, context }, { update() {}, change() {} })
      return () => null
    },
  })
  app.mount(root)
  t.after(() => app.unmount())
  return editor
}

test('the first group added after a property is editable and keeps the property ungrouped', t => {
  const editor = mountPropertyEditor(t)
  const property = editor.add()
  assert.equal(editor.grouped.value, false)
  const created = editor.addGroup('New group')
  const [first, ungrouped] = editor.groups.value
  assert.equal(editor.grouped.value, true)
  assert.equal(first.id, created.id)
  assert.equal(ungrouped.implicit, true)
  assert.equal(ungrouped.items[0], property)

  const messages = { groupName: { 'en-US': 'Environment' } }
  editor.renameGroup(first, '环境', messages)
  assert.equal(first.name, '环境')
  assert.deepEqual(first.messages, messages)
})

test('adding a group keeps existing groups in order before the ungrouped properties', t => {
  const existing = { ...field('temperature'), expands: { groupId: 'environment' } }
  const editor = mountPropertyEditor(t, [existing, field('power')])
  const created = editor.addGroup('Energy')
  assert.deepEqual(editor.groups.value.map(group => group.id), ['environment', created.id, ''])
})

test('unmounted section validation covers deep arrays, empty objects, duplicates and false enum values',async()=>{
  const row={...field('payload'),valueType:{type:'array',elementType:{type:'object',properties:[{...field('flag'),valueType:{type:'enum',elements:[{value:false,text:'Off'},{value:true,text:'On'}]}}]}}}
  await validateMetadataSection([row],'properties',key=>key)
  await assert.rejects(validateMetadataSection([field('duplicate'),field('duplicate')],'properties',key=>key))
  const bad=cloneDeep(row);bad.valueType.elementType.properties[0].valueType={type:'array',elementType:{}}
  await assert.rejects(validateMetadataSection([bad],'properties',key=>key))
})

test('the public editor switches selected sections, keeps disabled data and rejects stale save acknowledgements',async t=>{
  const props=vue.reactive({value:{properties:[field('one')],functions:[{id:'uneditable',inputs:[{}]}],events:[field('report')]},scopeKey:'one',sections:['properties','events']})
  let instance=0
  const Child=vue.defineComponent({props:['dataSource','context'],emits:['update:dataSource'],setup:(props,{emit,expose})=>{
    const identity=++instance
    expose({validate:async()=>cloneDeep(props.dataSource),accept(){},discard(){},replace(){},close(){}})
    return()=>vue.h('child',{section:props.context.kind,identity,context:props.context,onPick:rows=>emit('update:dataSource',rows)})
  }})
  const Tabs=vue.defineComponent({props:['options','activeKey'],emits:['change'],setup:(props,{emit})=>()=>vue.h('tabs',{...props,onPick:key=>emit('change',key)})})
  const loader=createComponentLoader({'vue-i18n':{useI18n:()=>({t:key=>key})},'./SectionEditor/index.vue':{default:Child,__esModule:true},'../SlantedTabs/index.vue':{default:Tabs,__esModule:true}})
  const Component=loader('components/Metadata/MetadataEditor.vue').default,component=vue.ref(),view=createComponentRenderer()
  const app=view.renderer.createApp({render:()=>vue.h(Component,{...props,ref:component,'onUpdate:value':value=>props.value=value})})
  for(const [name,tag]of Object.entries({'a-alert':'alert','a-button':'button'}))app.component(name,passthrough(tag))
  app.mount(view.root);t.after(()=>app.unmount())
  const child=kind=>walk(view.root,node=>node.type==='child'&&node.props.section===kind)[0]
  const originalContext=child('properties').props.context
  child('properties').props.onPick([{...field('one'),name:'Edited'}]);await flush()
  assert.equal(child('properties').props.context,originalContext,'typing must not invalidate all row contexts')
  const saved=await component.value.validate();assert.equal(saved.properties[0].name,'Edited');assert.deepEqual(saved.functions,props.value.functions)
  walk(view.root,node=>node.type==='tabs')[0].props.onPick('events');await flush();assert.ok(child('events'))
  assert.equal(child('properties').parent.style.display,'none','visited component stays mounted in a hidden element container')
  assert.notEqual(child('events').parent.style.display,'none')
  const previousIdentity=child('events').props.identity
  props.scopeKey='same-section-new-object';props.value={events:[field('other')]};await flush()
  assert.notEqual(child('events').props.identity,previousIdentity,'a different object remounts the same active section')
  props.scopeKey='two';props.value={tags:[field('tag')]};props.sections=['tags'];await flush()
  assert.equal(component.value.accept(saved),false)
  assert.equal(walk(view.root,node=>node.type==='tabs').length,0)
  props.sections=[];await flush();assert.deepEqual(await component.value.validate(),props.value)
})

function mountReactivePropertyEditor(t, initialRows = [], columns, onSave) {
  const loader = createComponentLoader({ 'vue-i18n': { useI18n: () => ({ t: (key, params) => params ? `${key}:${JSON.stringify(params)}` : key }) } })
  const { useThingModelEditor } = loader('components/Metadata/SectionEditor/useThingModelEditor.ts')
  const props = vue.reactive({
    dataSource: cloneDeep(initialRows),
    columns,
    saving: false,
    context: { scope: 'model', kind: 'properties', readonly: false, canAdd: true, canEditExisting: true, immutableIds: initialRows.map(r => r.id) },
  })
  const { renderer, root } = createComponentRenderer()
  let editor
  const app = renderer.createApp({
    setup() {
      editor = useThingModelEditor(props, { update: value => { props.dataSource = value }, change() {}, save: onSave })
      return () => null
    },
  })
  app.mount(root)
  t.after(() => app.unmount())
  return { props, get editor() { return editor } }
}

test('explicit required rules are not shadowed by column titles and missing rules use fieldRequired', async t => {
  const columns = [
    { dataIndex: 'id', title: 'Identifier', form: { required: true, rules: [{ required: true, message: 'Please input id' }] } },
    { dataIndex: 'name', title: 'Name', form: { required: true, rules: [{ pattern: /^.+$/, message: 'Invalid name' }] } },
  ]
  const fixture = mountReactivePropertyEditor(t, [{ ...field(''), name: '' }], columns)
  await flush()
  assert.equal(await fixture.editor.validate(), false)
  assert.equal(fixture.editor.errors.value['0-id'], 'Please input id')
  assert.equal(fixture.editor.errors.value['0-name'], 'ThingModelEditor.fieldRequired:{"label":"Name"}')
})

test('multiple validators per row preserve structured field errors, stay in place when active card is invalid and navigate across groups', async t => {
  const columns = [
    { dataIndex: 'id', title: 'Identifier', form: { required: true, rules: [{ required: true, message: 'ID required' }] } },
    { dataIndex: 'name', title: 'Name', form: { required: true, rules: [{ required: true, message: 'Name required' }] } },
  ]
  const first = { ...field(''), name: 'First', expands: { groupId: 'g1', groupName: 'Group 1' } }
  const second = { ...field('second'), name: '', expands: { groupId: 'g2', groupName: 'Group 2' } }
  const fixture = mountReactivePropertyEditor(t, [first, second], columns)
  await flush()
  const { editor } = fixture
  const secondRow = editor.rows.value[1]
  const secondKey = editor.keyFor(secondRow)
  const firstKey = editor.keyFor(editor.rows.value[0])

  const unregister1 = editor.register(secondKey, async () => true)
  const unregister2 = editor.register(secondKey, async () => {
    throw Object.assign(new Error('Invalid metric threshold'), { field: 'metrics', message: 'Invalid metric threshold', focus: 'details' })
  })
  t.after(() => { unregister1(); unregister2() })

  editor.open(secondRow, 'details')
  editor.expanded.value = ['g2']
  await flush()

  assert.equal(await editor.validate(), false)
  assert.equal(editor.active.value, secondKey, 'stay in place when active card itself has errors')
  assert.equal(editor.errors.value['1-metrics'], 'Invalid metric threshold')
  assert.equal(editor.validationSummary.value.itemCount, 2)
  assert.equal(editor.validationSummary.value.issueCount, 3)

  editor.jumpNextError()
  assert.equal(editor.active.value, firstKey, 'jumpNextError navigates to the next invalid item across groups')
  assert.ok(editor.expanded.value.includes('g1'))

  editor.jumpToError(secondKey)
  assert.equal(editor.active.value, secondKey)

  editor.removeFieldError('1-metrics')
  assert.equal(editor.errors.value['1-metrics'], undefined)
  assert.equal(editor.validationSummary.value.issueCount, 2)
})

test('per-item dirty tracking, single-item restore and saving lock behave consistently', async t => {
  const saves = []
  const columns = [
    { dataIndex: 'id', title: 'Identifier', form: { required: true, rules: [{ required: true, message: 'ID required' }] } },
    { dataIndex: 'name', title: 'Name', form: { required: true, rules: [{ required: true, message: 'Name required' }] } },
  ]
  const first = { ...field('a'), name: 'Alpha', expands: { groupId: 'g1', groupName: 'G1' } }
  const second = { ...field('b'), name: 'Beta', expands: { groupId: 'g2', groupName: 'G2' } }
  const fixture = mountReactivePropertyEditor(t, [first, second], columns, () => saves.push('save'))
  await flush()
  const { editor } = fixture
  const rowA = editor.rows.value[0], rowB = editor.rows.value[1]
  assert.equal(editor.dirtyCount.value, 0)
  assert.equal(editor.isItemDirty(rowA), false)

  rowA.name = 'Alpha edited'
  editor.moveByKeyboard(rowA, { key: 'ArrowRight', preventDefault() {} })
  await flush()
  assert.equal(rowA.expands.groupId, 'g2')
  assert.equal(editor.dirtyCount.value, 1)
  assert.equal(editor.isItemDirty(rowA), true)
  assert.equal(editor.isItemDirty(rowB), false)

  const added = editor.add()
  await flush()
  assert.equal(editor.dirtyCount.value, 2)
  assert.equal(editor.isItemDirty(added), true)

  editor.restoreItem(added)
  await flush()
  assert.equal(editor.rows.value.length, 2, 'restoring an unsaved new item removes it')
  assert.equal(editor.dirtyCount.value, 1)

  editor.open(rowA, 'details')
  fixture.props.saving = true
  await flush()
  editor.close()
  assert.equal(editor.active.value, editor.keyFor(rowA), 'saving locks card dismissal')
  editor.restoreItem(rowA)
  assert.equal(rowA.name, 'Alpha edited', 'saving locks single-item restore')
  await editor.onKeydown({ key: 's', ctrlKey: true, preventDefault() {}, stopPropagation() {} })
  assert.equal(saves.length, 0, 'saving locks Ctrl/Cmd+S re-submission')

  fixture.props.saving = false
  await flush()
  editor.restoreItem(rowA)
  await flush()
  assert.equal(rowA.name, 'Alpha')
  assert.equal(rowA.expands.groupId, 'g1', 'restoreItem moves item back to its baseline group')
  assert.equal(editor.dirtyCount.value, 0)
  assert.equal(editor.dirty.value, false)
})
