import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const load = createDashboardLoader()
const { savePersonalDashboard, restorePersonalDashboard, parsePersonalDashboard } =
  load('components/DashBoardCanvas/utils/personalDashboard.ts')
const { useDashboardState } = load('components/DashBoardCanvas/composables/useDashboardState.ts')
const { initDashboardButtons, isSupportedMenuButton } = load('views/init-home/Menu/utils.ts')
const catalog = { groups: [], components: { metric: { configs: [{ name: 'display' }], defaultConfig: { type: 'metric', componentProps: {} } } } }
const card = (id, extra) => ({ id, type: 'metric', componentProps: {
  metric: id, display: { interval: 30 }, gridItem: { x: 0, y: 0, w: 4, h: 6 },
}, ...extra })
const initial = () => ({ canvas: {}, components: [card('cpu'), card('heap'), card('buffer', { visible: false }), card('fixed', { isLocked: true })] })

test('menu initialization retains the personal edit button without adding any backend resource grants', () => {
  const modules = ['authentication-manager-ui', 'device-manager-ui', 'rule-engine-manager-ui']
  const expected = ['project/Overview', 'resources/Dashboard', 'iot-user-device-list', 'link/RuntimeMonitor', 'link/DashBoard', 'rule-engine/DashBoard']
  const found = []
  function visit(items) {
    for (const menu of items) {
      const buttons = initDashboardButtons(menu).filter(button => button.id === 'dashboardEdit')
      if (buttons.length) {
        assert.equal(buttons.length, 1)
        assert.equal(buttons[0].name, '仪表盘编辑')
        assert.deepEqual(buttons[0].permissions, [])
        assert.equal(isSupportedMenuButton(buttons[0], []), true)
        found.push(menu.code)
      }
      if (menu.children) visit(menu.children)
    }
  }
  for (const name of modules) visit(JSON.parse(readFileSync(new URL(`../../modules/${name}/baseMenu.json`, import.meta.url), 'utf8')))
  assert.deepEqual(found.sort(), expected.sort())
  const alias = { code: 'iot-user/device/list' }
  const buttons = initDashboardButtons(alias)
  assert.equal(buttons[0].id, 'dashboardEdit')
  assert.equal(initDashboardButtons({ ...alias, buttons }).length, 1)
  assert.equal(isSupportedMenuButton({ id: 'update', permissions: [] }, []), false)
})

test('card copies keep the source metric and only persist editable settings, surviving refresh and capability changes', () => {
  const base = initial()
  const state = useDashboardState({ value: () => base, catalog: () => catalog, templates: () => base.components,
    editable: () => true, layoutEditable: () => true, onChange() {} })
  assert.equal(state.addWidget('buffer'), undefined)
  assert.equal(state.addWidget('fixed'), undefined)
  const id = state.addWidget('cpu')
  const copy = state.value.value.components.find(widget => widget.id === id)
  assert.equal(copy.type, 'metric')
  assert.equal(copy.componentProps.metric, 'cpu')
  state.updateWidget(copy, { ...copy, caption: 'CPU', componentProps: { ...copy.componentProps, display: { interval: 60 } } })
  state.removeWidget('heap')
  state.updateCanvas({ backgroundColor: '#abc' })
  state.updateLayout([{ i: id, x: 4, y: 6, w: 4, h: 8 }])
  const stored = JSON.stringify(savePersonalDashboard(base, state.value.value, catalog))
  assert.ok(!stored.includes('"metric":"cpu"'))
  const saved = parsePersonalDashboard(stored)
  const next = initial()
  next.components.push(card('new-default'))
  const restored = restorePersonalDashboard(next, catalog, saved)
  const instance = restored.components.find(widget => widget.id === id)
  assert.deepEqual(instance.componentProps.gridItem, { x: 4, y: 6, w: 4, h: 8 })
  assert.equal(instance.componentProps.metric, 'cpu')
  assert.equal(instance.componentProps.display.interval, 60)
  assert.equal(instance.caption, 'CPU')
  assert.equal(restored.canvas.backgroundColor, '#abc')
  assert.ok(!restored.components.some(widget => widget.id === 'heap'))
  assert.ok(restored.components.some(widget => widget.id === 'new-default'))
  next.components[0].visible = false
  assert.ok(!restorePersonalDashboard(next, catalog, saved).components.some(widget => widget.id === id))
  assert.equal(parsePersonalDashboard('{"cards":null}'), undefined)
})

test('revocation blocks delayed mutations; an empty personalized canvas can be restored and refilled', () => {
  let allowed = true
  const base = { canvas: {}, components: [card('cpu')] }
  const state = useDashboardState({ value: () => base, catalog: () => catalog, templates: () => base.components,
    editable: () => allowed, layoutEditable: () => allowed, onChange() {} })
  const old = state.value.value.components[0]
  allowed = false
  state.removeWidget('cpu')
  state.updateWidget(old, { ...old, caption: 'new title' })
  state.updateLayout([{ i: 'cpu', x: 1, y: 2, w: 3, h: 4 }])
  state.updateCanvas({ backgroundColor: '#fff' })
  state.addWidget('cpu')
  assert.deepEqual(state.value.value, base)
  allowed = true
  state.removeWidget('cpu')
  const empty = restorePersonalDashboard(base, catalog, savePersonalDashboard(base, state.value.value, catalog))
  assert.deepEqual(empty.components, [])
  assert.equal(state.addWidget('cpu'), 'cpu')
  assert.equal(state.value.value.components[0].componentProps.metric, 'cpu')
})
