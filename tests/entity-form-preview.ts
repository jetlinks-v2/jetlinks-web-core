import { createApp, h } from 'vue'
import { ConfigProvider } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { createI18n } from 'vue-i18n'
import Verification from './EntityFormVerification.vue'
import 'ant-design-vue/dist/reset.css'
import '../src/style.css'

createApp({ render: () => h(ConfigProvider, { locale: zhCN, autoInsertSpaceInButton: false }, () => h(Verification)) })
  .use(createI18n({ legacy: false, locale: 'zh', fallbackLocale: 'en', messages: { zh: {}, en: {} } })).mount('#app')
