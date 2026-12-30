import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import {createComponentLoader,createComponentRenderer,walk,flush} from './helpers/componentRuntime.mjs'

const load=createComponentLoader()
const {inlineEditSurfacePlacement:place}=load('components/InlineEditSurface/useInlineEditSurface.ts')
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height})

test('fragment popovers keep their own width and fit above, below and inside narrow viewports',()=>{
  for(const [width,height,left,top] of [[1400,900,700,240],[390,560,350,490],[320,480,12,200]]){
    const viewport={width,height},anchor=rect(left,top,32,28)
    const result=place(anchor,{width:420,height:900},rect(0,0,width,height),viewport,'popover')
    assert.equal(result.width,Math.min(420,width-32))
    assert.ok(result.left>=16 && result.left+result.width<=width-16)
    assert.ok(result.top>=16 && result.top+result.maxHeight<=height-16)
    assert.ok(result.maxHeight>120)
  }
})

test('adjacent panels fit the container width and move above near the viewport bottom',()=>{
  const boundary=rect(0,0,600,600),viewport={width:800,height:600}
  const below=place(rect(20,100,700,64),{width:600,height:320},boundary,viewport,'adjacent')
  assert.equal(below.width,600);assert.equal(below.top,164);assert.equal(below.maxHeight,420)
  const above=place(rect(20,500,700,64),{width:600,height:320},boundary,viewport,'adjacent')
  assert.equal(above.top,180);assert.equal(above.maxHeight,484)
  const narrow=place(rect(0,100,390,64),{width:390,height:900},rect(0,0,390,700),{width:390,height:560},'adjacent')
  assert.equal(narrow.width,358);assert.ok(narrow.left+narrow.width<=374);assert.ok(narrow.maxHeight<=380)
})

test('single-line content expands in remaining space and becomes floating beyond its width or height budget',()=>{
  const anchor=rect(100,100,100,26),viewport={width:800,height:600}
  assert.deepEqual(place(anchor,{width:240,height:26},rect(0,0,600,400),viewport),{floating:false,left:100,top:100})
  const constrained=place(anchor,{width:240,height:26},rect(0,0,200,400),viewport)
  assert.equal(constrained.floating,true)
  assert.equal(constrained.left+9,anchor.left,'floating chrome must preserve the content origin')
  assert.equal(place(anchor,{width:240,height:80},rect(0,0,600,400),viewport).floating,true)
})

test('whole-card configuration keeps the source origin and width, expanding upward from the card bottom when space below is tight',()=>{
  const anchor=rect(100,120,340,110), boundary=rect(0,0,800,600), viewport={width:800,height:600}
  const result=place(anchor,{width:600,height:900},boundary,viewport,'cover')
  assert.deepEqual(result,{floating:true,left:100,top:120,width:340,maxHeight:464})
  const nearBottom=place(rect(100,480,340,100),{width:340,height:360},boundary,viewport,'cover')
  assert.deepEqual(nearBottom,{floating:true,left:100,top:220,width:340,maxHeight:564})
  const nearBottomLong=place(rect(100,480,340,100),{width:340,height:900},boundary,viewport,'cover')
  assert.deepEqual(nearBottomLong,{floating:true,left:100,top:16,width:340,maxHeight:564})
  const clippedBottom=place(rect(100,520,340,100),{width:340,height:360},boundary,viewport,'cover')
  assert.deepEqual(clippedBottom,{floating:true,left:100,top:224,width:340,maxHeight:568})
  const narrow=place(rect(0,100,480,100),{width:480,height:900},boundary,{width:390,height:600},'cover')
  assert.equal(narrow.left,16);assert.equal(narrow.width,358)
})

test('floating content stays within the viewport at the right and bottom edges',()=>{
  const result=place(rect(780,570,24,24),{width:200,height:140},rect(760,0,44,600),{width:820,height:600})
  assert.equal(result.floating,true)
  assert.equal(result.left,586)
  assert.equal(result.top,426)
})

test('changing surface presentation and closing it do not remount or reset the editor',async t=>{
  const floating=vue.ref(false),ready=vue.ref(true),open=vue.ref(true),placement=vue.ref('inline')
  const Teleport=vue.defineComponent({setup:(_,{slots})=>()=>vue.h('portal',slots.default?.())})
  const loadSurface=createComponentLoader({vue:{...vue,Teleport},'./useInlineEditSurface':{useInlineEditSurface:()=>({floating,ready,style:vue.ref({left:'100px',top:'100px'})})}})
  const Surface=loadSurface('components/InlineEditSurface/index.vue').default
  let mounts=0
  const seenReady=[]
  const Editor=vue.defineComponent({setup(){mounts++;const draft=vue.ref('unsaved');return()=>vue.h('input',{value:draft.value})}})
  const view=createComponentRenderer(),app=view.renderer.createApp({render:()=>vue.h(Surface,{open:open.value,label:'Tag',options:{placement:placement.value}},{display:()=>vue.h('button','Read tag'),default:({ready})=>{seenReady.push(ready);return vue.h(Editor)}})})
  app.mount(view.root);t.after(()=>app.unmount())
  const anchors=walk(view.root,n=>n.props?.class?.includes?.('inline-edit-surface__anchor'))
  assert.equal(anchors.length,1,'the layout anchor must not match Editable input decoration')
  assert.equal(String(anchors[0].props.class).split(/\s+/).includes('inline-edit-surface'),false)
  const input=()=>walk(view.root,n=>n.type==='input')[0],original=input()
  ready.value=false;await flush()
  assert.equal(input(),original)
  assert.equal(seenReady.at(-1),false)
  ready.value=true;await flush()
  assert.equal(seenReady.at(-1),true)
  floating.value=true;await flush()
  assert.equal(input(),original)
  placement.value='cover';await flush()
  assert.equal(input(),original)
  assert.equal(walk(view.root,n=>n.props?.class?.includes?.('inline-edit-surface__display'))[0].props['aria-hidden'],true)
  placement.value='expand';await flush()
  assert.equal(input(),original)
  assert.equal(walk(view.root,n=>n.type==='portal')[0].props.disabled,true,'expanded content stays next to its anchor in the document flow')
  assert.equal(walk(view.root,n=>n.props?.class?.includes?.('inline-edit-surface__display'))[0].props['aria-hidden'],undefined)
  open.value=false;await flush();open.value=true;await flush()
  assert.equal(input(),original)
  assert.equal(input().props.value,'unsaved')
  assert.equal(mounts,1)
})

test('placement updates settle without refocusing, closing restores the trigger and unmount cancels queued work',async t=>{
  const frames=new Map(),callbacks=[]
  let frameId=0,focuses=0
  const document={body:{},activeElement:null,defaultView:{innerWidth:800,innerHeight:600,getComputedStyle:element=>({zIndex:'auto',fontFamily:'Arial',fontSize:element===trigger?'16px':'12px',fontWeight:'400',lineHeight:'24px',color:'black',direction:'ltr'}),requestAnimationFrame:fn=>{frames.set(++frameId,fn);return frameId},cancelAnimationFrame:id=>frames.delete(id)}}
  const input={focus(){focuses++;document.activeElement=input}}
  const trigger={focus(){document.activeElement=trigger}}
  const boundary={getBoundingClientRect:()=>bounds,parentElement:null}
  let bounds=rect(0,0,600,400),anchorBounds=rect(100,100,100,26)
  const surfaceOptions=vue.ref({})
  const root=vue.shallowRef({ownerDocument:document,isConnected:true,parentElement:boundary,offsetParent:boundary,getBoundingClientRect:()=>anchorBounds,querySelector:()=>trigger})
  const layer=vue.shallowRef({ownerDocument:document,contains:el=>el===input,querySelector:()=>input})
  const measuredFonts=[]
  const content=vue.shallowRef({getBoundingClientRect:()=>{measuredFonts.push(walk(view.root,n=>n.type==='div')[0]?.props.style?.fontSize);return rect(0,0,240,26)}})
  const open=vue.ref(true)
  const loadHook=createComponentLoader({'@vueuse/core':{useResizeObserver:(_target,fn)=>callbacks.push(fn),useEventListener(){}}})
  const {useInlineEditSurface}=loadHook('components/InlineEditSurface/useInlineEditSurface.ts')
  let state
  const view=createComponentRenderer(),app=view.renderer.createApp({setup(){state=useInlineEditSurface({open:()=>open.value,hasDisplay:()=>true,options:()=>surfaceOptions.value,root,layer,content});return()=>vue.h('div',{style:state.style.value},String(state.floating.value)+String(state.ready.value))}})
  app.mount(view.root);t.after(()=>app.unmount())
  async function settle(){for(let i=0;i<10;i++){await flush();if(!frames.size)return;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn())}assert.fail('layout updates did not settle')}
  await settle()
  assert.equal(state.ready.value,true);assert.equal(state.floating.value,false);assert.equal(focuses,1)
  assert.ok(measuredFonts.length)
  assert.ok(measuredFonts.every(font=>font==='16px'),'measurement uses the real reader font after it reaches the editor DOM')
  bounds=rect(0,0,200,400);callbacks.forEach(fn=>fn());await settle()
  assert.equal(state.floating.value,true);assert.equal(focuses,1)
  anchorBounds=rect(100,100,700,64);bounds=rect(0,0,400,400);surfaceOptions.value={placement:'adjacent'};callbacks.forEach(fn=>fn());await settle()
  assert.equal(state.style.value.width,'400px');assert.ok(state.style.value.maxHeight)
  anchorBounds=rect(100,100,100,26);surfaceOptions.value={};callbacks.forEach(fn=>fn());await settle()
  assert.equal(state.style.value.width,undefined);assert.equal(state.style.value.maxHeight,undefined)
  surfaceOptions.value={placement:'expand'};anchorBounds=rect(100,-100,700,64);callbacks.forEach(fn=>fn());await settle()
  assert.equal(state.ready.value,true,'scrolling the reader out of view must not hide expanded content')
  assert.equal(state.floating.value,false);assert.deepEqual(state.style.value,{})
  open.value=false;document.activeElement=document.body;await settle();assert.equal(document.activeElement,trigger,'unmounted form still restores the reader')
  open.value=true;await settle();assert.equal(focuses,2)
  callbacks.forEach(fn=>fn());assert.ok(frames.size)
  app.unmount();assert.equal(frames.size,0)
})

test('useEditorDismiss honors data-editor-dismiss-ignore and saving lock for click-outside and Escape',async t=>{
  const listeners=[]
  let outsideHandler,outsideOptions
  const previousElement=globalThis.Element,previousDocument=globalThis.document,previousGetComputedStyle=globalThis.getComputedStyle
  class MockElement{
    constructor(attrs={},parent=null){this.attrs=attrs;this.parentElement=parent}
    matches(selector){
      const ignored=this.attrs['data-editor-dismiss-ignore']
      if(selector.includes('data-editor-dismiss-ignore') && ignored!==undefined && ignored!=='false')return true
      return false
    }
    closest(selector){
      let cur=this
      while(cur){if(cur.matches(selector))return cur;cur=cur.parentElement}
      return null
    }
  }
  globalThis.Element=MockElement
  globalThis.document={querySelectorAll:()=>[]}
  globalThis.getComputedStyle=()=>({visibility:'visible',pointerEvents:'auto'})
  t.after(()=>{
    globalThis.Element=previousElement
    globalThis.document=previousDocument
    globalThis.getComputedStyle=previousGetComputedStyle
  })
  const loadDismiss=createComponentLoader({
    '@vueuse/core':{
      onClickOutside:(_target,handler,options)=>{outsideHandler=handler;outsideOptions=options},
      useEventListener:(_target,event,handler)=>{if(event==='keydown')listeners.push(handler)},
    },
  })
  const {useEditorDismiss}=loadDismiss('components/InlineEditSurface/useEditorDismiss.ts')
  const active=vue.ref(true),locked=vue.ref(false),panel=vue.ref(),dismissed=[]
  const scope=vue.effectScope()
  scope.run(()=>useEditorDismiss({active,panel,anchor:()=>undefined,locked,dismiss:restore=>dismissed.push(restore)}))
  t.after(()=>scope.stop())

  assert.ok(outsideOptions.ignore.some(item=>typeof item==='string' && item.includes('data-editor-dismiss-ignore')))

  const saveZone=new MockElement({'data-editor-dismiss-ignore':'true'})
  const saveButton=new MockElement({},saveZone)
  outsideHandler({target:saveButton,composedPath:()=>[saveButton,saveZone]})
  assert.equal(dismissed.length,0,'clicking inside data-editor-dismiss-ignore must not dismiss')

  const optOut=new MockElement({'data-editor-dismiss-ignore':'false'})
  outsideHandler({target:optOut,composedPath:()=>[optOut]})
  assert.deepEqual(dismissed,[false],'explicit data-editor-dismiss-ignore="false" still dismisses')

  const outside=new MockElement({})
  locked.value=true
  outsideHandler({target:outside,composedPath:()=>[outside]})
  assert.equal(dismissed.length,1,'saving lock prevents click-outside dismissal')

  let prevented=0
  listeners[0]({key:'Escape',defaultPrevented:false,isComposing:false,composedPath:()=>[],preventDefault(){prevented++},stopPropagation(){}})
  assert.equal(dismissed.length,1,'saving lock prevents Escape dismissal')
  assert.equal(prevented,0)

  locked.value=false
  listeners[0]({key:'Escape',defaultPrevented:false,isComposing:false,composedPath:()=>[],preventDefault(){prevented++},stopPropagation(){}})
  assert.deepEqual(dismissed,[false,true],'unlocking restores Escape dismissal')
  assert.equal(prevented,1)
})
