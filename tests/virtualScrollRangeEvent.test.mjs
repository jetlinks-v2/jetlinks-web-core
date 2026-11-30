import assert from 'node:assert/strict'
import test from 'node:test'
import { h, nextTick, ref } from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, walk, textContent } from './helpers/componentRuntime.mjs'

test('virtual lists publish their bounded rendered range after scrolling', async t => {
  const previousWindow = globalThis.window, callbacks = [], ranges = []
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  const load = createDashboardLoader({ '@vueuse/core': { useResizeObserver: (_target, callback) => callbacks.push(callback) } })
  const VirtualScroll = load('components/VirtualScroll/index.vue').default
  const view = createComponentRenderer(), component = ref()
  const app = view.renderer.createApp({ setup: () => () => h(VirtualScroll, {
    ref: component, data: Array.from({ length: 10 }, (_, id) => ({ id })), itemHeight: 50,
    onRangeChange: range => ranges.push(range),
  }) })
  t.after(() => { app.unmount(); globalThis.window = previousWindow })
  app.mount(view.root)
  Object.assign(component.value.$el, { clientHeight: 100, scrollHeight: 500, scrollTop: 0, scrollLeft: 0 })
  callbacks.at(-1)(); await nextTick()
  assert.deepEqual(ranges.at(-1), { start: 0, end: 4 })
  component.value.scrollTo(150); await nextTick()
  assert.deepEqual(ranges.at(-1), { start: 3, end: 7 })
  assert.equal(component.value.getScrollTop(), 150)
})

test('load feedback scrolls after all rows and padding without becoming a virtual data row', async t => {
  const previousWindow=globalThis.window,callbacks=[],ranges=[]
  globalThis.window={addEventListener(){},removeEventListener(){}}
  const load=createDashboardLoader({'@vueuse/core':{useResizeObserver:(_target,callback)=>callbacks.push(callback)}})
  const VirtualScroll=load('components/VirtualScroll/index.vue').default
  const rows=ref(Array.from({length:1000},(_,id)=>({id}))),showFooter=ref(true),component=ref()
  const view=createComponentRenderer(),app=view.renderer.createApp({setup:()=>()=>h(VirtualScroll,{
    ref:component,data:rows.value,itemHeight:50,endPadding:24,onRangeChange:range=>ranges.push(range),
  },{footer:showFooter.value?()=>h('button','Load more'):undefined})})
  t.after(()=>{app.unmount();globalThis.window=previousWindow})
  app.mount(view.root)
  Object.assign(component.value.$el,{clientHeight:100,scrollHeight:50056,scrollTop:0,scrollLeft:0})
  callbacks.at(-1)();await nextTick()
  const footer=()=>walk(view.root,node=>node.props.class==='list-footer')
  assert.equal(footer()[0].props.style.top,'50024px')
  assert.equal(textContent(footer()[0]),'Load more')
  assert.equal(walk(view.root,node=>node.props.class==='list-item').length,4)
  component.value.scrollTo(150);await nextTick()
  assert.deepEqual(ranges.at(-1),{start:3,end:7})
  rows.value.push(...Array.from({length:20},(_,i)=>({id:1000+i})));await nextTick()
  assert.equal(footer()[0].props.style.top,'51024px')
  showFooter.value=false;await nextTick();assert.equal(footer().length,0)
})
