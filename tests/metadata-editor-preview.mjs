import {createApp,h,ref,computed} from 'vue'
import {createI18n} from 'vue-i18n'
import {createPinia} from 'pinia'
import Antd from 'ant-design-vue'
import Jetlinks from '@jetlinks-web/components'
import {MetadataEditor,MetadataFieldsEditor,MetadataTypeEditor,MetadataTypeView} from '../src/components/Metadata'
import zh from '../src/locales/lang/zh.json'
import en from '../src/locales/lang/en.json'
import ja from '../src/locales/lang/ja.json'
import 'ant-design-vue/dist/reset.css'
import '../src/style.css'

const field=(id,name,valueType)=>({id,name,valueType,expands:{custom:false,i18nMessages:{name:{en:`${name} translated`,ja:`${name}の翻訳`}}}})
const structure={type:'array',elementType:{type:'object',properties:[field('name','名称',{type:'string',expands:{maxLength:64}}),field('options','选项',{type:'object',properties:[field('enabled','启用',{type:'boolean',trueText:'开启',trueValue:true,falseText:'关闭',falseValue:false}),field('empty','未声明字段的对象',{type:'object'})]})]}}
const App={setup(){
  const enabled=ref(['properties','functions','events','tags']),readonly=ref(false),mode=ref('model'),editor=ref(),message=ref('')
  const model=ref({properties:[field('temperature','温度',{type:'double',scale:0,unit:'celsius'}),field('payload','对象数组',structuredClone(structure)),field('enum','枚举',{type:'enum',elements:[{value:0,text:'停止'},{value:false,text:'禁用'}]})],functions:[{id:'Start',name:'开始',async:false,inputs:[field('options','启动参数',{type:'object',properties:[field('retry','重试次数',{type:'int'})]})],output:structuredClone(structure),expands:{}}],events:[field('changed','发生变化',{type:'object',properties:[field('data','数据',structuredClone(structure))]})],tags:[field('label','位置',{type:'string'})],unknown:{zero:0,flag:false}})
  const fields=ref([field('record','记录',structuredClone(structure))]),type=ref(structuredClone(structure))
  const units=[{value:'celsius',label:'摄氏度 (℃)',symbol:'℃'}]
  async function validate(){try{const value=await editor.value.validate();message.value=`校验通过：${Object.keys(value).join(', ')}`}catch(error){message.value=error.message||'校验失败'}}
  return()=>h('main',{style:'padding:16px;max-width:1800px;margin:auto'},[
    h('div',{style:'display:flex;gap:12px;flex-wrap:wrap;margin-bottom:12px'},[
      h('label',['模式 ',h('select',{'aria-label':'模式',value:mode.value,onChange:event=>mode.value=event.target.value},['model','fields','type','view'].map(value=>h('option',{value},value)))]),
      ...['properties','functions','events','tags'].map(kind=>h('label',[h('input',{type:'checkbox',checked:enabled.value.includes(kind),onChange:event=>enabled.value=event.target.checked?[...enabled.value,kind]:enabled.value.filter(value=>value!==kind)}),kind])),
      h('label',[h('input',{type:'checkbox',checked:readonly.value,onChange:event=>readonly.value=event.target.checked}),'只读']),
      h('button',{onClick:validate},'校验草稿'),h('span',{role:'status'},message.value),
    ]),
    mode.value==='model'?h(MetadataEditor,{ref:editor,value:model.value,scopeKey:'standalone',sections:enabled.value,readonly:readonly.value,sectionOptions:{properties:{unitOptions:units}},'onUpdate:value':value=>model.value=value}):
    mode.value==='fields'?h(MetadataFieldsEditor,{ref:editor,value:fields.value,readonly:readonly.value,unitOptions:units,'onUpdate:value':value=>fields.value=value}):
    mode.value==='type'?h(MetadataTypeEditor,{ref:editor,value:type.value,readonly:readonly.value,unitOptions:units,'onUpdate:value':value=>type.value=value}):h(MetadataTypeView,{value:type.value,unitOptions:units}),
    h('details',{style:'margin-top:16px'},[h('summary','完整草稿'),h('pre',{style:'white-space:pre-wrap'},JSON.stringify(mode.value==='fields'?fields.value:mode.value==='model'?model.value:type.value,null,2))]),
  ])
}}
const i18n=createI18n({legacy:false,flatJson:true,locale:'zh',messages:{zh,en,ja}})
createApp(App).use(createPinia()).use(Antd).use(Jetlinks).use(i18n).mount('#app')
