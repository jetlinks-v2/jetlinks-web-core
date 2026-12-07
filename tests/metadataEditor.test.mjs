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
