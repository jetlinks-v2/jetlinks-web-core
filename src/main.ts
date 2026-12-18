import { createApp, watch } from 'vue'
import App from './App.vue'
import router from '@jetlinks-web-core/router'
import pinia from '@jetlinks-web-core/store'
import i18n from '@jetlinks-web-core/locales'
import JetLinksComponents from '@jetlinks-web/components'
import components from './components'
import directive from '@jetlinks-web-core/directive'
import dayjs from 'dayjs'
import { loadMicroApp, initAxios, clearVerifyCache } from '@jetlinks-web-core/package'
import andtv, { message } from 'ant-design-vue'
import '@jetlinks-web-core/style.css'

message.config({ top: '64px' })

import 'vue3-json-viewer/dist/index.css'
import '@jetlinks-web-core/style/global.less'
import 'dayjs/locale/zh-cn'
import 'dayjs/locale/ja'
import microApp from '@micro-zoe/micro-app'
import { registerModule, getPackageConfig } from '@jetlinks-web-core/utils/modules'
import { openRelogin } from './views/relogin'
import { consumeApplicationAccessBootstrap, consumeProjectApplicationEntry } from '@jetlinks-web-core/utils/application-access'
import { setToken } from '@jetlinks-web/utils'
import { consumeLogoutLoginEntry, isAuthorizationEntryUrl } from '@jetlinks-web-core/router/login-session'

watch(i18n.global.locale, locale => {
  dayjs.locale(locale === 'ja' ? 'ja' : 'zh-cn')
}, { immediate: true })

// 先消费退出参数，避免路由、验证码请求或应用入口恢复上一账号的凭证。
consumeLogoutLoginEntry(clearVerifyCache)
if (!isAuthorizationEntryUrl(window.location)) {
  const applicationBootstrap = consumeApplicationAccessBootstrap()
  if (applicationBootstrap.status === 'applied' && applicationBootstrap.projectStorage.token) {
    // Cross-Origin tabs have no tenant session yet; router startup still needs the copied project token.
    setToken(applicationBootstrap.projectStorage.token)
  }
}
const projectEntry = consumeProjectApplicationEntry()
if (projectEntry?.token) setToken(projectEntry.token)

// 模块扫描会加载各业务模块入口；必须在 package 初始化完成后执行，避免模块入口回引 package 时产生循环初始化。
registerModule()
initAxios(getPackageConfig(), { handleReconnect: openRelogin })
loadMicroApp()

if (import.meta.env.VITE_MICRO_APP) {
  microApp.start({
    iframe: true,
    'keep-router-state': true,
    'router-mode': 'pure'
  })
}

const app = createApp(App)

app.provide('appInstance', app)
  .use(pinia)
  .use(router)       // ✅ 异步引入后的 router
  .use(directive)
  .use(andtv)
  .use(i18n)
  .use(JetLinksComponents)
  .use(components)
  .mount('#app')
