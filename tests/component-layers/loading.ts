import { createApp, h, reactive, ref } from 'vue'
import Ant from 'ant-design-vue'
import ProTable from '../../src/components/base/ProTable/ProTable.vue'
import FullCalendar from '../../src/components/FullCalendar/index.vue'
import { toSettingsModel } from '../../src/components/PlatformSettings/model'
import PlatformSettingsLayout from '../../src/components/PlatformSettings/PlatformSettingsLayout.vue'
import '../../src/styles/tokens-core.css'
import '../../src/styles/tokens-layout.css'
import { darkThemeToken } from '../../src/utils/theme-config/dark'
import { createI18n } from 'vue-i18n'
import zh from '../../src/locales/lang/zh.json'
import en from '../../src/locales/lang/en.json'
import ja from '../../src/locales/lang/ja.json'

const i18n = createI18n({ legacy: false, locale: 'zh', messages: { zh, en, ja }, flatJson: true })

const table = ref<InstanceType<typeof ProTable>>()
const state = reactive({
  view: 'table',
  table: { mode: 'TABLE' as const, loading: true, dataSource: [] },
  settings: { loading: true, mode: 'detail' as const, disabled: true, hidden: [] }
})
const columns = [
  { dataIndex: 'name', title: '名称', width: 180 },
  { dataIndex: 'description', title: '备注', hideInTable: true },
  { dataIndex: 'id', title: 'ID' }
]
const model = toSettingsModel({ front: { title: 'demo' }, amap: { apiKey: 'test' }, paths: {} }, '')
const app = createApp({
  render() {
    if (state.view === 'calendar') return h(FullCalendar, { preview: true })
    if (state.view === 'settings') return h(PlatformSettingsLayout, {
      ...state.settings, model, saved: model, assets: model, submit: async () => ({ ok: true })
    })
    return h(ProTable, {
      ref: table, key: state.table.mode, columns, noPagination: true, ...state.table
    }, {
      card: (row: { name: string }) => h('span', row.name),
      emptyText: () => h('span', { id: 'empty' }, 'No results')
    })
  }
})
function applyDarkTheme() {
  const root = document.documentElement
  root.dataset.themeStyle = 'dark'
  for (const [key, value] of Object.entries(darkThemeToken.cssVars ?? {})) {
    root.style.setProperty(key, String(value))
  }
}
Object.assign(window, { state, locale: i18n.global.locale, reload: () => table.value?.reload(), applyDarkTheme })
app.use(Ant).use(i18n)
app.component('AIcon', () => null)
app.mount('#app')
