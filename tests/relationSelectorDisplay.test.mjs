import test from 'node:test'
import assert from 'node:assert/strict'
import { computed, h, ref } from 'vue'
import { createComponentLoader, createComponentRenderer, flush, textContent, walk } from './helpers/componentRuntime.mjs'

test('readonly relation display delegates labels without nesting a disabled selector trigger', async () => {
  const load=createComponentLoader({
    'vue-i18n':{useI18n:()=>({t:key=>key,locale:ref('en')})},
    'ant-design-vue':{Form:{useInjectFormItemContext:()=>({onFieldChange(){}})}},
    './useRelationSelector':{useRelationSelector:()=>({open:ref(false),loading:ref(false),labels:computed(()=>['Order created above','Related device']),breadcrumbs:ref([]),invalid:ref(false),displayFailed:ref(false)})}
  })
  const RelationSelector=load('components/RelationSelector/index.vue').default
  const {renderer,root}=createComponentRenderer()
  const app=renderer.createApp({render:()=>h(RelationSelector,{readonly:true,options:{origins:[]}},
    {display:scope=>h('button',{'aria-label':'Edit object source'},scope.text)})})
  try {
    app.mount(root);await flush()
    assert.equal(textContent(root),'Order created above › Related device')
    const buttons=walk(root,node=>node.type==='button')
    assert.equal(buttons.length,1)
    assert.equal(buttons[0].props['aria-label'],'Edit object source')
    assert.equal(walk(root,node=>node.type==='a-popover').length,0)
    assert.equal(walk(root,node=>String(node.props?.class || '').split(' ').includes('relation-selector')).length,0)
  } finally {app.unmount()}
})
