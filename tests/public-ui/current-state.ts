import { createApp } from 'vue'
import Antd from 'ant-design-vue'
import AIcon from '@jetlinks-web/components/es/Icon/index.js'
import 'ant-design-vue/dist/reset.css'
import '../../src/style.css'
import i18n from './locale'
import zh from '../../../modules/device-manager-ui/locales/lang/zh.json'
import en from '../../src/locales/lang/en.json'
import ja from '../../src/locales/lang/ja.json'
import deviceEn from '../../../modules/device-manager-ui/locales/lang/en.json'
import deviceJa from '../../../modules/device-manager-ui/locales/lang/ja.json'
import CurrentStateCase from './CurrentStateCase.vue'

i18n.global.mergeLocaleMessage('zh', zh)
i18n.global.mergeLocaleMessage('en', { ...en, ...deviceEn })
i18n.global.mergeLocaleMessage('ja', { ...ja, ...deviceJa })
createApp(CurrentStateCase).use(Antd).use(i18n).component('AIcon', AIcon).mount('#app')
