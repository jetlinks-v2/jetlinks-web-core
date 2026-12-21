import { createApp } from 'vue'
import Antd from 'ant-design-vue'
import { createI18n } from 'vue-i18n'
import 'ant-design-vue/dist/reset.css'
import '../../src/styles/tokens-core.css'
import '../../src/styles/tokens-layout.css'
import '../../src/style/controls-floating.less'
import Harness from './Harness.vue'
import zh from '../../src/locales/lang/zh.json'
import en from '../../src/locales/lang/en.json'

createApp(Harness)
  .use(Antd)
  .use(createI18n({ legacy: false, locale: 'zh', messages: { zh, en } }))
  .mount('#app')
