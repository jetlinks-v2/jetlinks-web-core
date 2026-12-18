import { createApp, h, reactive, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import Ant from 'ant-design-vue'
import { ComponentsEnum } from '@jetlinks-web/constants'
import legacy, { PermissionButton, VirtualTable } from '@jetlinks-web/components'
import * as legacyHooks from '@jetlinks-web/hooks'
import * as legacyUtils from '@jetlinks-web/utils'
import { EventEmitter, getToken, onlyMessage } from '@jetlinks-web/utils'
import { LocalStore } from '@jetlinks-web/utils/src/storage'
import { routeContextInjectKey } from '@jetlinks-web/components/es/ProLayout/RouteContext'
import * as ui from '../src/components/base'
import * as utils from '../src/utils/shared'
import * as hooks from '../src/hooks/shared'
import { routeContextInjectKey as contextKey } from '../src/components/base/ProLayout/RouteContext'
import CorePermissionButton from '../src/components/PermissionButton'
import CoreVirtualTable from '../src/components/VirtualTable'

const state = reactive({ allowed: false, clicked: 0, choice: 'first' })
const table = ref<{ scrollToIndex: (index: number) => void }>()
const columns = [{ dataIndex: 'name', title: 'Name' }]
const rows = Array.from({ length: 100 }, (_, id) => ({ id, name: 'Row ' + id }))
const app = createApp({
  render: () =>
    h(ui.ConfigProvider, {}, () => [
      h(ui.ProLayout, { layoutType: 'list', layout: 'top', headerRender: false }, () =>
        h(ui.PageContainer, { title: 'Test' }, () => [
          h(PermissionButton, { id: 'guard', hasPermission: 'write', onClick: () => state.clicked++ }, () => 'Save'),
          h(ui.AIcon, { type: 'PlusOutlined' }),
          h(ui.Ellipsis, {}, () => 'Name'),
          h(ui.Scrollbar, { height: 60, always: true }, () => h('div', { style: 'height: 180px' }, 'Long text')),
          h(ui.AutoComplete, { multiple: false, value: 'initial' }),
          h(ui.ValueItem, { itemType: 'int', modelValue: 12 }),
          h(ui.CheckButton, { options: [{ label: 'Toggle', value: 'one' }], value: 'one' }),
          h(ui.Empty, { description: 'No items' }),
          h(ui.Markdown, { id: 'markdown', source: '**Demo**' }),
          h(ui.AdvancedSearch, { target: 'test', columns: [{ ...columns[0], search: { type: 'string' } }] }),
          h(ui.CardSelect, {
            options: [
              { label: 'First', value: 'first' },
              { label: 'Second', value: 'second' }
            ],
            value: state.choice,
            'onUpdate:value': (key: string) => (state.choice = key)
          }),
          h('section', { id: 'editable' }, h(ui.EditTable, { columns, dataSource: [{ id: 'a', name: 'Editable' }] })),
          h(
            'section',
            { id: 'virtual' },
            h(VirtualTable, {
              ref: table,
              columns,
              dataSource: rows,
              rowKey: 'id',
              pagination: false,
              scroll: { y: 216 },
              virtual: { itemHeight: 54, threshold: 10 }
            })
          ),
          h(ui.DragModal, { title: 'First' }),
          h(ui.DragModal, { title: 'Second' })
        ])
      )
    ])
})
app.use(Ant)
app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }] }))
app.provide(ComponentsEnum.Permission, { hasPermission: () => state.allowed })
app.use(legacy)
ui.install(app)
Object.assign(window, {
  sharedNames: {
    hooks: Object.keys(legacyHooks),
    utils: Object.keys(legacyUtils),
    components: Object.keys(ui)
  },
  sharedChecks: {
    installed: Object.entries(ui)
      .filter(([key]) => !['default', 'install'].includes(key))
      .every(([key, component]) => app.component(key === 'AIcon' ? key : 'J' + key) === component),
    permission: PermissionButton === CorePermissionButton,
    table: VirtualTable === CoreVirtualTable,
    layout: contextKey === routeContextInjectKey,
    events: EventEmitter === utils.EventEmitter,
    hooks: legacyHooks.useRequest === hooks.useRequest,
    storage: LocalStore === utils.LocalStore && getToken === utils.getToken,
    messages: onlyMessage === utils.onlyMessage
  },
  sharedState: state,
  scrollToMiddle: () => table.value?.scrollToIndex(50),
  stopSharedUi: () => app.unmount()
})
app.mount('#app')
