import { createI18n } from 'vue-i18n'
import zh from '../../src/locales/lang/zh.json'
export default createI18n({ legacy: false, locale: 'zh', messages: { zh }, flatJson: true, missingWarn: false })
