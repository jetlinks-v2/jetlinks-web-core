import test from 'node:test'
import assert from 'node:assert/strict'
import { h, ref, shallowRef } from 'vue'
import { createDashboardLoader, passthrough } from './helpers/dashboardRuntime.mjs'
import { createComponentRenderer, flush, walk, textContent } from './helpers/componentRuntime.mjs'

const project = { type: 'project', id: 'P1', name: '北区' }
const source = ownerType => ({ usageId: 'business-goal', ownerType, query: { name: ownerType } })
const clause = (type, key, requirement, result) => ({
  id: key, usageId: 'business-goal', name: '响应承诺', target: project, owner: { type, id: 'C7' },
  link: { semantic: 'goal.applies', related: project, role: 'scope', attributes: { requirement, result } },
})

function mount(t, api, entries = []) {
  const stubs = {
    'vue-i18n': { useI18n: () => ({ t: key => key, locale: ref('en') }) },
    './api': { objectCapabilitiesApi: () => api },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    './useObjectPresentationRegistry': { useObjectPresentationRegistry: () => shallowRef(new Map(entries)) },
    '@ant-design/icons-vue': {},
  }
  const load = createDashboardLoader(stubs)
  const component = name => load('components/ObjectOverview/' + name + '.vue').default
  for (const name of ['ObjectGoalSource', 'ObjectGoals']) stubs['./' + name + '.vue'] = { __esModule: true, default: component(name) }
  const Entry = component('ObjectGoalEntry')
  const { renderer, root } = createComponentRenderer()
  const object = ref(project)
  const app = renderer.createApp({ setup: () => () => h(Entry, { object: object.value }) })
  for (const name of ['a-button', 'a-tag', 'a-empty', 'a-skeleton', 'a-alert']) app.component(name, passthrough(name))
  app.config.warnHandler = () => {}
  app.mount(root)
  t.after(() => app.unmount())
  const buttons = name => walk(root, node => node.type === 'a-button' && textContent(node).includes(name))
  return { object, text: () => textContent(root), buttons, click: async name => {
    buttons(name)[0].props.onClick()
    await flush()
  } }
}

test('entry is lazy, standalone agreements have no rule actions and keep owner-scoped keys', async t => {
  const calls = []
  const api = {
    associationEndpoints: async () => [source('contract'), { ...source('other'), usageId: 'other' }],
    associationReferences: async q => {
      calls.push(q)
      return q.cursor ? { data: [clause('contract', 'B', '当日办结')] }
        : { data: [clause('contract', 'A', '30 分钟到场')], nextCursor: 'next' }
    },
  }
  const page = mount(t, api)
  assert.equal(calls.length, 0)
  await page.click('goals')
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].target, { type: 'project', id: 'P1' })
  assert.ok(page.text().includes('termsOnly'))
  assert.equal(page.buttons('newGoal').length, 0)
  assert.equal(page.buttons('openBusinessPage').length, 0)
  await page.click('showMore')
  assert.ok(page.text().includes('30 分钟到场') && page.text().includes('当日办结'))
  assert.equal(calls[1].cursor, 'next')
  assert.equal(calls[1].ownerType, 'contract')
})

test('a failed source cannot erase other commitments, retry uses original owner and navigation', async t => {
  let offline = true
  const visits = []
  const page = mount(t, {
    associationEndpoints: async () => [source('native'), { ...source('configurable'), query: { expands: { snapshotMembership: true } } }],
    associationReferences: async ({ ownerType }) => {
      if (ownerType === 'configurable' && offline) throw new Error('private details')
      return { data: [clause(ownerType, 'one', ownerType + ' term',
        { level: 'scope', phase: 'observing', verdict: 'notApplicable' })] }
    },
  }, [['configurable', { goals: target => ({ open: (owner, key) => visits.push([owner, key]), create: () => visits.push(target) }) }]])
  await page.click('goals')
  assert.match(page.text(), /native term/)
  assert.doesNotMatch(page.text(), /private details/)
  assert.equal(page.buttons('newGoal').length, 0)
  offline = false
  await page.click('retry')
  assert.match(page.text(), /goalSnapshot/)
  assert.match(page.text(), /configurable term/)
  assert.match(page.text(), /goalVerdict_notApplicable/)
  assert.equal(page.buttons('openBusinessPage').length, 1)
  await page.click('openBusinessPage')
  assert.deepEqual(visits, [[{ type: 'configurable', id: 'C7' }, 'one']])
  await page.click('goals')
  await page.click('newGoal')
  assert.deepEqual(visits.at(-1), project)
})

test('changing object cancels in-flight data and closes the previous drawer', async t => {
  let signal, finish
  const page = mount(t, {
    associationEndpoints: async () => [source('native')],
    associationReferences: (_, request) => { signal = request; return new Promise(resolve => { finish = resolve }) },
  })
  await page.click('goals')
  page.object.value = { ...project, id: 'P2' }
  await flush()
  assert.equal(signal.aborted, true)
  finish({ data: [clause('native', 'A', 'old private fact')] })
  await flush()
  assert.doesNotMatch(page.text(), /old private fact/)
})

test('only declared scoped goals count, a pending or unsupported result cannot pass', () => {
  const { goalSummaries } = createDashboardLoader()('object-capability/objectGoals.ts')
  const row = clause('contract', 'A', '要求')
  assert.equal(goalSummaries([row, row], project, 'contract').length, 1)
  for (const other of [{ ...row, usageId: 'metric' }, { ...row, target: { ...project, id: 'other' } },
    clause('contract', 'A', '要求', { level: 'subject', phase: 'observing' }),
    clause('contract', 'A', '要求', { level: 'scope', phase: 'pending', verdict: 'achieved' }),
    clause('contract', 'A', '要求', { level: 'scope', phase: 'confirmed', verdict: 'achieved' })]) {
    assert.throws(() => goalSummaries([other], project, 'contract'))
  }
})

test('roles come from the source, independent of owner type, with translated names and pending membership', async t => {
  const row = clause('agreement', 'A', '当月应及时完成', { level: 'contribution', phase: 'observing', verdict: 'missed' })
  row.link.role = 'subject'
  Object.assign(row.link.attributes, { roles: ['subject', 'contributor'], applicability: 'current' })
  const pending = clause('agreement', 'B', '新成员')
  pending.link.attributes.applicability = 'pending'
  const page = mount(t, {
    associationEndpoints: async () => [{ ...source('agreement'), query: { name: '服务项',
      expands: { i18nMessages: { name: { en: 'Service agreement' } } } } }],
    associationReferences: async () => ({ data: [row, pending] }),
  })
  await page.click('goals')
  assert.match(page.text(), /Service agreement/)
  assert.match(page.text(), /goalRole_contributor/)
  assert.match(page.text(), /contribution_missed/)
  assert.match(page.text(), /goalPendingCheck/)
  assert.doesNotMatch(page.text(), /goalVerdict_missed|goalRole_assessed/)
})

test('merged roles preserve a single commitment and cannot grant an unverified verdict', () => {
  const { goalSummaries, goalRoleLabels } = createDashboardLoader()('object-capability/objectGoals.ts')
  const row = clause('plan', 'A', '限时完成', { level: 'subject', phase: 'observing', verdict: 'achieved' })
  row.link.role = 'subject'
  row.link.attributes.roles = ['subject', 'assessed', 'contributor']
  const goals = goalSummaries([row, row], project, 'plan')
  assert.equal(goals.length, 1)
  assert.deepEqual([...goalRoleLabels(goals[0].roles)], ['goalRole_assessed'])
  row.link.attributes.applicability = 'pending'
  assert.throws(() => goalSummaries([row], project, 'plan'))
  row.link.attributes.roles = ['owner', 'subject']
  assert.throws(() => goalSummaries([row], project, 'plan'))
})

test('structured amount distinguishes a measured zero from missing evidence', () => {
  const { goalSummaries } = createDashboardLoader()('object-capability/objectGoals.ts')
  const row = clause('agreement', 'A', '限时完成', { level: 'scope', phase: 'observing', amount: 0, unit: '%' })
  const summary = () => goalSummaries([row], project, 'agreement')[0]
  assert.equal(summary().result.amount, 0)
  assert.equal(summary().result.unit, '%')
  delete row.link.attributes.result.amount
  assert.throws(summary)
})

test('link and details agree on mixed roles, pending scope cannot carry a previous result', () => {
  const { goalSummaries, goalLinkLabels } = createDashboardLoader()('object-capability/objectGoals.ts')
  const row = clause('contract', 'A', '按约定交付', { level: 'scope', phase: 'observing', amount: 0 })
  const terms = row.link.attributes
  terms.roles = ['scope', 'subject', 'assessed', 'contributor']
  assert.deepEqual([...goalLinkLabels(row.link)], ['goalOverall'])
  terms.result.level = 'subject'
  assert.deepEqual([...goalLinkLabels(row.link)], ['goalRole_assessed'])
  row.link.role = 'subject'
  terms.roles = ['subject', 'contributor']
  terms.result.level = 'contribution'
  assert.deepEqual([...goalLinkLabels(row.link)], ['goalRole_contributor'])
  terms.applicability = 'pending'
  assert.deepEqual([...goalLinkLabels(row.link)], ['goalPendingCheck'])
  assert.throws(() => goalSummaries([row], project, 'contract'))
  terms.result = { level: 'contribution', phase: 'pending', value: '旧结果' }
  assert.throws(() => goalSummaries([row], project, 'contract'))
  assert.deepEqual([...goalLinkLabels({ semantic: row.link.semantic, role: 'unknown' })], ['goalAgreements'])
  assert.equal(goalLinkLabels({ role: 'subject' }), undefined)
})
