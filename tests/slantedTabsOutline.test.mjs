import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createComponentLoader, passthrough } from './helpers/componentRuntime.mjs'

const load = createComponentLoader({
  'vue-i18n': { useI18n: () => ({ t: key => key }) },
  'ant-design-vue': Object.fromEntries(['Alert', 'Button', 'Dropdown', 'Empty', 'Menu', 'MenuItem', 'Spin'].map(name => [name, passthrough(name)])),
})
const Tabs = load('components/SlantedTabs/index.vue').default

for (const flush of [false, true]) for (const first of [true, false]) {
  test(`${flush ? 'flush' : 'default'} ${first ? 'first' : 'internal'} active tab renders flat underline tab without slanted SVG outline`, async () => {
    const app = createSSRApp({ render: () => h(Tabs, {
      flush, activeKey: first ? 'first' : 'second',
      options: [{ key: 'first', label: 'First' }, { key: 'second', label: 'Second' }],
    }) })
    app.component('AIcon', passthrough('icon'))
    const html = await renderToString(app)
    assert.doesNotMatch(html, /class="slanted-tabs__outline"/)
    const activeTabs = [...html.matchAll(/class="slanted-tabs__tab is-active"[^>]*aria-selected="true"/g)]
    assert.equal(activeTabs.length, 1)
    assert.match(html, /class="slanted-tabs__label"/)
  })
}

test('auto size inline-size container claims full width without overriding flex main-axis sizing', () => {
  const css = readFileSync(new URL('../src/components/SlantedTabs/style.css', import.meta.url), 'utf8')
  const autoBlock = css.match(/\.slanted-tabs--auto\s*\{[^}]*\}/)?.[0] ?? ''
  assert.match(autoBlock, /container-type:\s*inline-size;/)
  assert.match(autoBlock, /width:\s*100%;/)
  assert.doesNotMatch(autoBlock, /\bflex\s*:/)
})
