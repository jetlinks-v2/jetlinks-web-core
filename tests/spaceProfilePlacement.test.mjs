import assert from 'node:assert/strict'
import test from 'node:test'
import * as vue from 'vue'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, walk } from './helpers/componentRuntime.mjs'

test('ordinary overview declarations never match the business information extension point', t => {
  const previous = globalThis.location
  globalThis.location = { search: '?page=module' }
  t.after(() => { globalThis.location = previous })
  const load = createDashboardLoader()
  const { fireFixturePages, propertyFixturePages, facilityFixturePages, fixturePages } = load('../tests/spaceProfileFixtures.ts')
  const { objectPageRegistry, businessProfilePages, objectPageApplies } = load('object-capability/pages.ts')
  const pages = objectPageRegistry([{ moduleId: 'business', objectPages: { ...fireFixturePages, ...propertyFixturePages, ...facilityFixturePages } }])
  assert.equal(facilityFixturePages[fixturePages.facility].businessProfile, undefined)
  assert.equal(objectPageApplies(pages.get(fixturePages.facility), { objectType: 'space' }), true)
  for (const profile of [
    { providerId: 'test-fire-profiles', profileKey: 'fire-archive' },
    { providerId: 'object-type-bindings', profileKey: 'test-property-profile' },
    { providerId: 'test-facility-overview', profileKey: 'facility-overview' },
  ]) {
    assert.equal(businessProfilePages(pages.values(), { objectType: 'space', profile }).some(page => page.id === fixturePages.facility), false)
  }
})

for (const mode of ['module', 'overview']) test(`${mode} preview mounts only its intended host`, async t => {
  const previous = globalThis.location
  globalThis.location = { search: `?page=${mode}&space=verify-placement` }
  t.after(() => { globalThis.location = previous })
  const shell = name => vue.defineComponent({ inheritAttrs: false, setup: (_props, { slots }) => () => vue.h(name, Object.values(slots).flatMap(slot => slot?.())) })
  const load = createDashboardLoader({
    'ant-design-vue/es/locale/zh_CN': { __esModule: true, default: {} },
    '../src/components/ObjectPage/ObjectPageHost.vue': { __esModule: true, default: shell('overview') },
    '../src/components/ObjectPage/ObjectBusinessProfiles.vue': { __esModule: true, default: shell('extensions') },
    '../src/object-capability/useObjectCapabilities': { useObjectCapabilities: () => ({
      values: vue.ref(new Proxy({}, { get: () => ({ status: 'ready', value: 'Space' }) })), loading: vue.ref(false), failed: vue.ref(false),
    }) },
  })
  const Preview = load('../tests/SpaceProfilesPreview.vue').default
  const view = createComponentRenderer(), app = view.renderer.createApp(Preview)
  for (const tag of ['a-config-provider', 'a-drawer']) app.component(tag, shell(tag))
  app.mount(view.root); t.after(() => app.unmount()); await flush()
  assert.equal(walk(view.root, node => node.type === 'overview').length, mode === 'overview' ? 1 : 0)
  assert.equal(walk(view.root, node => node.type === 'extensions').length, mode === 'module' ? 1 : 0)
})
