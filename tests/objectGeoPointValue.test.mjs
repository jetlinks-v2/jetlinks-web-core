import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { transformSync } from 'esbuild'
import { compileScript, parse } from 'vue/compiler-sfc'
import * as vue from 'vue'
import { createComponentRenderer, flush, passthrough, textContent, walk } from './helpers/componentRuntime.mjs'

const require = createRequire(import.meta.url)
const core = resolve(import.meta.dirname, '..')

function load(filename, overrides = {}, cache = new Map()) {
  if (cache.has(filename)) return cache.get(filename).exports
  let source = readFileSync(filename, 'utf8')
  if (filename.endsWith('ObjectGeoPointValue.vue')) source = source.replace("import('../AMapComponent')", "Promise.resolve(require('../AMapComponent'))")
  if (filename.endsWith('.vue')) source = compileScript(parse(source, { filename }).descriptor, { id: filename, inlineTemplate: true }).content
  const module = { exports: {} }
  cache.set(filename, module)
  const code = transformSync(source, { loader: 'ts', format: 'cjs' }).code
  new Function('require', 'module', 'exports', code)(id => {
    if (id in overrides) return overrides[id]
    if (id === 'vue') return vue
    if (id === 'vue-i18n') return { useI18n: () => ({ t: key => key }) }
    if (id.startsWith('.')) {
      const base = resolve(dirname(filename), id)
      const target = [base, `${base}.ts`, `${base}.vue`, resolve(base, 'index.ts')].find(file => existsSync(file))
      if (!target) throw Error(`Unresolved import ${id}`)
      return load(target, overrides, cache)
    }
    return require(id)
  }, module, module.exports)
  return module.exports
}

test('geoPoint values accept only finite lon/lat numbers and preserve zero or negative coordinates', () => {
  const { geoPointValue } = load(resolve(core, 'src/object-capability/geoPointValue.ts'))
  assert.deepEqual(geoPointValue({ lon: 0, lat: -30 }), { lon: 0, lat: -30 })
  assert.deepEqual(geoPointValue({ lon: -180, lat: 90 }), { lon: -180, lat: 90 })
  assert.deepEqual(geoPointValue({ lon: 180, lat: -90 }), { lon: 180, lat: -90 })
  for (const value of [undefined, null, [], { lon: '', lat: 0 }, { lon: false, lat: 0 }, { lon: 1 }, { longitude: 1, latitude: 2 }, { lon: NaN, lat: 0 }, { lon: Infinity, lat: 0 }, { lon: -180.01, lat: 0 }, { lon: 0, lat: 90.01 }]) {
    assert.equal(geoPointValue(value), undefined)
  }
})

test('geoPoint map is lazy and centers only at the declared coordinate', async t => {
  const calls = []
  const AMap = vue.defineComponent({ emits: ['init'], setup: (_props, { emit, slots }) => () => vue.h('amap-stub', { onClick: () => emit('init', { setCenter: point => calls.push(point) }) }, slots.default?.()) })
  const value = vue.ref({ lon: 0, lat: -30 })
  const GeoPoint = load(resolve(core, 'src/components/ObjectOverview/ObjectGeoPointValue.vue'), { '../AMapComponent': { __esModule: true, default: AMap } }).default
  const view = createComponentRenderer(), app = view.renderer.createApp({ render: () => vue.h(GeoPoint, { value: value.value }) })
  for (const name of ['a-button', 'a-modal']) app.component(name, passthrough(name))
  app.config.warnHandler = () => {}
  app.mount(view.root); t.after(() => app.unmount())
  assert.match(textContent(view.root), /longitude: 0.*latitude: -30/)
  assert.equal(walk(view.root, node => node.type === 'amap-stub').length, 0)
  walk(view.root, node => node.type === 'a-button')[0].props.onClick()
  await flush()
  const map = walk(view.root, node => node.type === 'amap-stub')[0]
  assert.ok(map)
  map.props.onClick()
  assert.deepEqual(calls, [[0, -30]])
  value.value = { lon: 180, lat: 90 }
  await flush()
  assert.deepEqual(calls, [[0, -30], [180, 90]])
})

test('the fallback keeps its map dependency asynchronous', () => {
  const source = readFileSync(resolve(core, 'src/components/ObjectOverview/ObjectDataView.vue'), 'utf8')
  const geoSource = readFileSync(resolve(core, 'src/components/ObjectOverview/ObjectGeoPointValue.vue'), 'utf8')
  assert.match(source, /metadata\?\.type === 'geoPoint' \? geoPointValue\(displayValue\.value\)/)
  assert.match(geoSource, /defineAsyncComponent\(\(\) => import\('\.\.\/AMapComponent'\)\)/)
})
