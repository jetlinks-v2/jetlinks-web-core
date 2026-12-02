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

test('pixel scrolling within the same virtual window does not rerender loading rows', async t => {
  const previousWindow = globalThis.window, callbacks = [], ranges = []
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  const load = createDashboardLoader({ '@vueuse/core': { useResizeObserver: (_target, callback) => callbacks.push(callback) } })
  const VirtualScroll = load('components/VirtualScroll/index.vue').default
  const view = createComponentRenderer(), component = ref()
  let renders = 0
  const rows = ref(Array.from({ length: 1000 }, (_, id) => ({ id, loading: true })))
  const app = view.renderer.createApp({ setup: () => () => h(VirtualScroll, {
    ref: component, data: rows.value, itemHeight: 50, onRangeChange: range => ranges.push(range),
  }, { renderItem: item => { renders++; return h('span', item.loading ? 'Loading' : item.id) } }) })
  t.after(() => { app.unmount(); globalThis.window = previousWindow })
  app.mount(view.root)
  Object.assign(component.value.$el, { clientHeight: 100, scrollHeight: 50000, scrollTop: 0, scrollLeft: 0 })
  callbacks.at(-1)(); await nextTick()
  const initialRenders = renders, initialRanges = ranges.length
  for (let top = 1; top < 50; top++) {
    component.value.scrollTo(top)
    await nextTick()
  }
  assert.equal(renders, initialRenders)
  assert.equal(ranges.length, initialRanges)
  assert.equal(component.value.getScrollTop(), 49)
  component.value.scrollTo(50); await nextTick()
  assert.ok(renders > initialRenders)
  assert.deepEqual(ranges.at(-1), { start: 1, end: 5 })
  const afterScroll = renders
  rows.value[1].loading = false; await nextTick()
  assert.ok(renders > afterScroll)
  assert.ok(textContent(view.root).includes('1'))
  rows.value = rows.value.map(item => ({ ...item, loading: true })); await nextTick()
  assert.equal(textContent(view.root), 'Loading'.repeat(4))
  rows.value.push({ id: 1000, loading: true }); await nextTick()
  assert.equal(walk(view.root, node => node.props.class === 'phantom')[0].props.style.height, '50050px')
})

test('native scroll bursts render the latest position once per frame and cancel on sync navigation or unmount', async t => {
  const previousWindow = globalThis.window, previousRaf = globalThis.requestAnimationFrame,
    previousCancel = globalThis.cancelAnimationFrame, callbacks = [], frames = new Map(), ranges = [], horizontal = []
  let sequence = 0, renders = 0, bottom = 0
  const expanded = ref()
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  globalThis.requestAnimationFrame = callback => { frames.set(++sequence, callback); return sequence }
  globalThis.cancelAnimationFrame = id => frames.delete(id)
  const load = createDashboardLoader({ '@vueuse/core': { useResizeObserver: (_target, callback) => callbacks.push(callback) } })
  const VirtualScroll = load('components/VirtualScroll/index.vue').default
  const view = createComponentRenderer(), component = ref()
  const app = view.renderer.createApp({ setup: () => () => h(VirtualScroll, {
    ref: component, data: Array.from({ length: 100 }, (_, id) => ({ id })), itemHeight: 50, expandedKey: expanded.value,
    onRangeChange: range => ranges.push(range), onHorizontalScroll: left => horizontal.push(left), onReachBottom: () => bottom++,
  }, { renderItem: item => { renders++; return h('span', item.id) } }) })
  t.after(() => {
    app.unmount()
    globalThis.window = previousWindow
    globalThis.requestAnimationFrame = previousRaf
    globalThis.cancelAnimationFrame = previousCancel
  })
  app.mount(view.root)
  const element = component.value.$el
  Object.assign(element, { clientHeight: 100, scrollHeight: 5000, scrollTop: 0, scrollLeft: 0 })
  callbacks.at(-1)(); await nextTick()
  renders = 0
  for (const top of [50, 100, 150, 200, 300]) {
    element.scrollTop = top
    element.props.onScroll()
    await nextTick()
  }
  assert.equal(frames.size, 1)
  assert.equal(renders, 0)
  const flushFrame = () => { const [id, callback] = [...frames][0]; frames.delete(id); callback() }
  flushFrame(); await nextTick()
  assert.equal(renders, 4)
  assert.deepEqual(ranges.at(-1), { start: 6, end: 10 })
  element.scrollTop = 500; element.props.onScroll()
  component.value.scrollTo(350); await nextTick()
  assert.equal(frames.size, 0)
  assert.deepEqual(ranges.at(-1), { start: 7, end: 11 })
  element.scrollTop = 500; element.props.onScroll()
  expanded.value = 1; await nextTick(); await nextTick()
  assert.equal(component.value.getScrollTop(), 500)
  assert.equal(frames.size, 0)
  element.scrollTop = 4900; element.scrollLeft = 18
  element.props.onScroll(); element.props.onScroll()
  flushFrame(); await nextTick()
  assert.equal(bottom, 1)
  assert.deepEqual(horizontal, [18])
  element.props.onScroll()
  app.unmount()
  assert.equal(frames.size, 0)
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
