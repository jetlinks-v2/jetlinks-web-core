import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createSSRApp, defineComponent, h, reactive, ref, toRefs } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { parse, compileScript } from 'vue/compiler-sfc';
import { transformSync } from 'esbuild';

const require = createRequire(import.meta.url);
const directory = new URL('../src/layout/components/AiChat/', import.meta.url);
const filename = fileURLToPath(new URL('index.vue', directory));
const launcher = readFileSync(new URL('useAiChatLauncher.ts', directory), 'utf8');
const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename });
const compiled = compileScript(descriptor, { id:'launcher-test', inlineTemplate:true });
const placeholder = defineComponent({setup:(_, {slots})=>()=>h('div',slots.default?.())});

async function renderLauncher(overrides) {
  const state = reactive({
    showAiButton:false, showAiDrawer:false, agentList:[], parameters:{}, bubbleConfig:{},
    bubbleUnreadCount:0, activeClientId:'home', pendingClientId:'',
    setDrawer(value){ state.showAiDrawer=value; }, clearBubbleUnread(){}, incrementBubbleUnread(){},
    ...overrides,
  });
  const dependencies = {
    'vue-i18n':{useI18n:()=>({t:key=>key})},
    'vue-router':{useRoute:()=>({name:'Overview',path:'/overview'})},
    '@jetlinks-web-core/store':{useAIStore:()=>state},
    './useLocalAgentChat':{useLocalAgentChatStore:()=>reactive({view:undefined})},
    pinia:{storeToRefs:store=>toRefs(store)},
    './useFloatingBubble':{useFloatingBubble:()=>({bubbleRef:ref(),bubbleStyle:{},isBubbleReady:true})},
    './agentHandoff':{
      hasPendingAiAgentHandoff:()=>false,
      resolveAiAgentConversationHandoffKey:()=>'',
      resolveAiAgentHandoffTarget:()=>({}),
    },
    '@ant-design/icons-vue':{RobotOutlined:placeholder},
  };
  function load(source) {
    const module = {exports:{}};
    new Function('require','module','exports',transformSync(source,{format:'cjs',loader:'ts'}).code)(
      id=>dependencies[id]??(id.endsWith('.vue')?placeholder:id.endsWith('.less')?{}:require(id)),module,module.exports);
    return module.exports;
  }
  dependencies['./useAiChatLauncher'] = load(launcher);
  const app=createSSRApp(load(compiled.content).default);
  app.component('a-badge',placeholder);
  app.component('AIcon',placeholder);
  const html=await renderToString(app);
  return {html,state};
}

test('a successful authorized deployment exposes the launcher without depending on a stale menu button',async()=>{
  const {html}=await renderLauncher({showAiButton:true,agentList:[{id:'authorized-deployment'}]});
  assert.match(html,/ai-float-btn-wrapper/);
  assert.match(html,/aria-label="components.AiChat.open"/);
});
test('a denied or empty deployment query cannot mount the launcher or leave a conversation open',async()=>{
  for(const state of [{showAiButton:false,agentList:[{id:'stale'}]},{showAiButton:true,agentList:[]}]){
    const result=await renderLauncher({...state,showAiDrawer:true});
    assert.doesNotMatch(result.html,/ai-float-btn-wrapper/);
    assert.equal(result.state.showAiDrawer,false);
  }
});
