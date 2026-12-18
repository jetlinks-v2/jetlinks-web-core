import type { App } from 'vue'
import CardSelect from './CardSelect.vue'
import { registerComponents } from '../register'

// 单独安装时兼容只有 JCardSelect 的旧项目。宿主已有同名基础卡片时不可将其替换。
export default Object.assign(CardSelect, {
  install(app: App) {
    registerComponents(app, { IconCardSelect: CardSelect })
    if (!app.component('JCardSelect')) app.component('JCardSelect', CardSelect)
    return app
  }
})
