import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { cloneDeep } from 'lodash-es'
import { createComponentLoader, createComponentRenderer, flush, passthrough } from './helpers/componentRuntime.mjs'

const load=createComponentLoader(),{metadataMappingErrors}=load('components/Metadata/semanticValidation.ts')
const actor=()=>({id:'actor',valueType:{type:'string'},expands:{reference:{targetType:'device'},semanticRole:'execution:primary',
  participation:{contextProperty:'plan'},presentation:{observedAt:'at',quality:'quality'},validity:{from:'at',to:'until'}}})
const context=()=>({id:'plan',valueType:{type:'string'},expands:{reference:{targetType:'plan'}}})
const time=id=>({id,valueType:{type:'long'}})
const complete=()=>({properties:[actor(),context(),time('at'),time('until'),{id:'quality',valueType:{type:'boolean'}}]})

test('authoring dependencies report actual paths, permit progressive completion and never mutate declarations',()=>{
  const model={properties:[actor()]},before=cloneDeep(model)
  const issues=metadataMappingErrors(model)
  assert.deepEqual(new Set(issues.map(issue=>issue.mapping)),new Set(['presentation.observedAt','presentation.quality','validity.from','validity.to','participation.contextProperty']))
  assert.ok(issues.every(issue=>issue.field==='properties.actor'))
  assert.deepEqual(model,before)
  model.properties.push(context(),time('at'),time('until'),{id:'quality',valueType:{type:'boolean'}})
  assert.deepEqual(metadataMappingErrors(model),[])
  model.properties[2].valueType={type:'string'}
  assert.ok(metadataMappingErrors(model).some(issue=>issue.mapping==='presentation.observedAt'))
  model.properties[0].expands={reference:{targetType:'device'},semanticRole:'domain:future'}
  assert.deepEqual(metadataMappingErrors(model),[],'explicitly removed mappings do not require unused companion fields')
  assert.deepEqual(metadataMappingErrors({}),[])
})

test('nested object arrays, inputs, outputs, event payloads and modules validate their own scopes',()=>{
  const payload={type:'object',properties:complete().properties}
  const model={properties:[{id:'readings',valueType:{type:'array',elementType:payload}}],functions:[{id:'read',inputs:complete().properties,output:payload}],
    events:[{id:'sample',valueType:payload}],modules:[{id:'nested',...complete()}]}
  assert.deepEqual(metadataMappingErrors(model),[])
  payload.properties=payload.properties.filter(field=>field.id!=='plan')
  assert.ok(metadataMappingErrors(model).some(issue=>issue.field==='properties.readings[].actor'))
  const field={id:'ref',valueType:{type:'string'},expands:{reference:{targetType:'device',labelProperty:'name'}}}
  assert.equal(metadataMappingErrors({properties:[field]})[0].mapping,'reference.labelProperty')
  assert.deepEqual(metadataMappingErrors({properties:[field,{id:'name',valueType:{type:'string'}}]}),[])
  const recursive={type:'object',properties:[]};recursive.properties.push({id:'self',valueType:recursive})
  assert.deepEqual(metadataMappingErrors({properties:[{id:'recursive',valueType:recursive}]}),[])
})

test('the public editor snapshots incomplete imports but validates complete declarations only for save',async t=>{
  const props=vue.reactive({value:{properties:[actor()]},scopeKey:'facility',sections:['properties']})
  const Child={props:['dataSource','context'],setup(props,{expose}){expose({validate:async()=>cloneDeep(props.dataSource),accept(){},discard(){},replace(){},close(){}});return()=>null}}
  const loader=createComponentLoader({'vue-i18n':{useI18n:()=>({t:(key,params)=>params?`${params.field}/${params.mapping}/${params.target}`:key})},
    './SectionEditor/index.vue':{default:Child,__esModule:true},'../SlantedTabs/index.vue':{default:passthrough('tabs'),__esModule:true}})
  const component=vue.ref(),view=createComponentRenderer(),Component=loader('components/Metadata/MetadataEditor.vue').default
  const app=view.renderer.createApp({render:()=>vue.h(Component,{...props,ref:component,'onUpdate:value':value=>props.value=value})})
  for(const name of ['a-alert','a-button'])app.component(name,passthrough(name))
  app.mount(view.root);t.after(()=>app.unmount())
  const partial=await component.value.snapshot()
  assert.equal(partial.properties[0].id,'actor')
  await assert.rejects(component.value.validate(),/properties.actor/)
  component.value.replace({...partial,properties:[...partial.properties,...complete().properties.slice(1)]});await flush()
  const saved=await component.value.validate()
  assert.equal(saved.properties.length,5)
  assert.equal(component.value.dirty,true,'validation never persists or accepts the draft')
  component.value.accept(saved);assert.equal(component.value.dirty,false)
})

test('existing context, validity and reference companion mappings can be explicitly removed through shared semantic editing',async t=>{
  let change, removeValidity
  const Form={props:['groups'],emits:['change'],setup(_props,{emit}){change=(key,value)=>emit('change',key,value);return()=>null}}
  const loader=createComponentLoader({'vue-i18n':{useI18n:()=>({t:key=>key})},'../InlineEditForm/index.vue':{default:Form,__esModule:true}})
  const record=vue.reactive(actor());record.expands.validity={from:'at',openEnd:true};record.expands.reference.labelProperty='displayName'
  const view=createComponentRenderer(),Component=loader('components/Metadata/Semantics.vue').default
  const app=view.renderer.createApp({render:()=>vue.h(Component,{record})})
  app.component('a-button',{setup(_props,{attrs,slots}){removeValidity=attrs.onClick;return()=>slots.default?.()}})
  app.mount(view.root);t.after(()=>app.unmount())
  change('contextProperty','');change('labelProperty','');change('validFrom','at2');await flush()
  assert.equal(record.expands.participation,undefined)
  assert.deepEqual(record.expands.reference,{targetType:'device'})
  assert.deepEqual(record.expands.validity,{from:'at2',openEnd:true})
  assert.equal(record.expands.semanticRole,'execution:primary')
  assert.equal(record.expands.presentation.observedAt,'at')
  removeValidity();await flush();assert.equal(record.expands.validity,undefined)
  assert.equal(record.expands.reference.targetType,'device')
})
