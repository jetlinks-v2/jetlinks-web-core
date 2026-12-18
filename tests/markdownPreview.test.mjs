import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createComponentLoader, createComponentRenderer, walk, flush } from './helpers/componentRuntime.mjs'

test('public Markdown previews retain untrusted source for the shared sanitizer and isolate render identifiers',async t=>{
  const locale=vue.ref('zh-CN'),content=vue.ref('# Heading\n\n<img src=x onerror="alert(1)">')
  const sanitize=html=>html
  const Preview=vue.defineComponent({props:['id','modelValue','language','sanitize','previewTheme'],setup:props=>()=>vue.h('preview',{...props})})
  const load=createComponentLoader({
    'vue-i18n':{useI18n:()=>({locale})},
    'md-editor-v3':{MdPreview:Preview},
    'md-editor-v3/lib/style.css':{},
    '@jetlinks-web-core/utils/documentHelpMarkdown':{sanitizeHelpMarkdown:sanitize},
  })
  const Component=load('components/MarkdownPreview/index.vue').default
  const view=createComponentRenderer(),app=view.renderer.createApp({render:()=>vue.h('div',[vue.h(Component,{content:content.value}),vue.h(Component,{content:''})])})
  app.mount(view.root);t.after(()=>app.unmount())
  const previews=()=>walk(view.root,node=>node.type==='preview')
  assert.equal(previews().length,2)
  assert.notEqual(previews()[0].props.id,previews()[1].props.id)
  assert.equal(previews()[0].props.modelValue,content.value)
  assert.equal(previews()[0].props.sanitize,sanitize)
  assert.equal(previews()[0].props.language,'zh-CN')
  locale.value='ja';content.value='Updated';await flush()
  assert.equal(previews()[0].props.language,'en-US')
  assert.equal(previews()[0].props.modelValue,'Updated')
  assert.equal(previews()[1].props.modelValue,'')
})
