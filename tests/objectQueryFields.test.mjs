import assert from 'node:assert/strict'
import test from 'node:test'
import { InputNumber } from 'ant-design-vue'
import { nextTick } from 'vue'
import { createComponentRenderer, walk } from './helpers/componentRuntime.mjs'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

const load = createDashboardLoader({
  '@jetlinks-web-core/locales': { __esModule: true, default: { global: { t: key => key, locale: { value: 'zh' } } } },
  '@jetlinks-web/utils': { randomString: () => 'uid' }
})
const { objectCapabilitiesApi } = load('object-capability/api.ts')
const { conditionValueSearch, querySpecFields, loadObjectQueryFields, rebindQueryTerms } = load('components/ConditionFilter/querySpec.ts')
const { getNestedConditionFields } = load('components/ConditionFilter/schema.ts')
const { buildQueryFilter, encodeConditionFilterQuery, decodeConditionFilterQuery, buildWhereExpression, parseWhereExpression } =
  load('components/ConditionFilter/utils.ts')
globalThis.window = { atob, btoa }

const property = (id, type, operators) => ({ id, valueType: { type }, operators })
const range = { properties: [property('time', 'date', ['btw'])], operands: { btw: 'range' } }
const dynamic = { properties: [], fieldSources: [{ commandId: 'privateToServer' }] }
const member = { kind: 'query', objectType: 'group', providerId: 'source', memberId: 'read' }
const target = { source: { member, arguments: { scope: 0 } }, input: 'criteria' }
const signal = new AbortController().signal

test('numeric comparisons keep thresholds outside member ranges on blur in either source order', async () => {
  const source = max => ({ properties: [{ id: 'temperature', operators: ['gt'],
    expands: { querySemanticKey: 'temperature' }, valueType: { type: 'double', unit: '℃', min: 0, max } }] })
  const a = source(100), b = source(200)
  for (const pair of [[a, b], [b, a]]) {
    const catalog = conditionValueSearch(pair[0].properties[0].valueType, 'zh', {})
    const editors = [catalog, querySpecFields(pair[0])[0].search,
      querySpecFields(pair)[0].search, querySpecFields(pair, 'union')[0].search]
    for (const { componentProps, parseNumber } of editors) {
      const { renderer, root } = createComponentRenderer()
      let threshold
      const app = renderer.createApp(InputNumber, { ...componentProps, onChange: value => { threshold = parseNumber(value) } })
      app.mount(root)
      try {
        const input = walk(root, node => node.type === 'input')[0]
        for (const expected of [150, -1, '9007199254740993']) {
          input.value = String(expected)
          input.props.onInput({ target: input })
          await nextTick()
          input.props.onBlur({ target: input })
          await nextTick()
          assert.equal(threshold, expected)
        }
        assert.deepEqual(componentProps, { addonAfter: '℃', stringMode: true })
      } finally { app.unmount() }
    }
  }
})

test('multiple sources share one set of usable operations and compatible input declarations', () => {
  const source = { properties: [{
    ...property('reading', 'double', ['gt', 'anyOf', 'present', 'match', 'within']),
    expands: { querySemanticKey: 'site.reading' },
    operatorMetadata: [
      { id: 'present', inputs: [] },
      { id: 'match', inputs: [{ id: 'limit', valueType: { type: 'int', unit: 'm' } }] },
      { id: 'within', inputs: [{ id: 'value', valueType: { type: 'array' }, expands: { querySpec: range } }] },
    ],
  }], operands: { anyOf: 'list' } }
  const other = structuredClone(source)
  const metadata = other.properties[0].operatorMetadata
  metadata[1].inputs[0].name = 'Translated'
  const [field] = querySpecFields([source, other])
  const { search } = field
  assert.deepEqual(search.termTypeOptions, source.properties[0].operators)
  assert.deepEqual(search.termOptions.map(option => option.value ?? option), search.termTypeOptions)
  assert.deepEqual(search.operands, { gt: 'single', anyOf: 'list', present: 'none', match: 'single', within: 'single' })
  assert.equal(search.termOptions[3].valueField.valueType.properties[0].id, 'limit')
  assert.equal(getNestedConditionFields(search, 'within')[0].dataIndex, 'time')
  const { convertValue } = load('components/ConditionFilter/termEditing.ts')
  assert.equal(convertValue(field, 'gt', 'within', 32), undefined)
  const terms = [{ column: 'reading', termType: 'anyOf', value: [0, '9007199254740993'] },
    { column: 'reading', termType: 'present', type: 'or' }]
  const restored = decodeConditionFilterQuery(encodeConditionFilterQuery(terms, [field]), [field])
  assert.deepEqual(buildQueryFilter(restored, [field]).terms, terms)

  other.operands.anyOf = 'range'
  metadata[0].inputs = [{ id: 'value', valueType: { type: 'string' } }]
  metadata[1].inputs[0].expands = { required: true }
  metadata[2].inputs[0].expands.querySpec.properties[0].operators = ['eq']
  for (const mode of ['intersection', 'union']) {
    const [common] = querySpecFields([source, other], mode)
    assert.deepEqual(common.search.termTypeOptions, ['gt'])
    assert.deepEqual(common.search.termOptions, ['gt'])
    assert.deepEqual(common.search.operands, { gt: 'single' })
  }
  metadata[1].inputs[0].expands = {}
  metadata[1].inputs[0].valueType.unit = 's'
  assert.deepEqual(querySpecFields([source, other])[0].search.termTypeOptions, ['gt'])
  other.properties[0].id = 'scoped'
  const nested = { column: 'reading', termType: 'within', value: [{ column: 'time', termType: 'btw', value: [1, 2] }] }
  const [unchanged, subquery, rebound] = rebindQueryTerms([terms[0], nested,
    { column: 'reading', termType: 'gt', value: 32 }], [field], querySpecFields(other))
  assert.deepEqual(unchanged, terms[0])
  assert.deepEqual(subquery, nested)
  assert.equal(rebound.column, 'scoped')
})

test('a declared legacy nested operator needs matching subqueries and coexists with other nested inputs', () => {
  const nested = { id: 'value', valueType: { type: 'array' }, expands: { querySpec: range } }
  const spec = { properties: [{ ...property('x', 'double', ['latest', 'within']),
    operatorMetadata: [{ id: 'latest', inputs: [nested] }, { id: 'within', inputs: [nested] }] }] }
  const [field] = querySpecFields(spec)
  assert.equal(field.search.nestedTermType, 'latest')
  assert.equal(field.search.nestedFields, getNestedConditionFields(field.search, 'latest'))
  assert.equal(getNestedConditionFields(field.search, 'within')[0].dataIndex, 'time')
  const { convertValue } = load('components/ConditionFilter/termEditing.ts')
  assert.equal(convertValue(field, 'gt', 'within', 32), undefined)
  for (const inputs of [[], [{ id: 'value', valueType: { type: 'string' } }]]) {
    const other = structuredClone(spec)
    other.properties[0].operatorMetadata[0].inputs = inputs
    for (const input of [other, [other, structuredClone(other)], [spec, other]]) {
      assert.deepEqual(querySpecFields(input)[0].search.termTypeOptions, ['within'])
    }
  }
})

test('explicit route aliases and column names take precedence over historical short aliases', () => {
  const generated = querySpecFields({ properties: [property('reading', 'double', ['in'])] })
  for (const id of ['vkP9', 'explicit']) {
    const manual = { dataIndex: id, search: { type: 'number', routeAlias: 'vkP9' } }
    for (const fields of [[...generated, manual], [manual, ...generated]]) {
      assert.equal(decodeConditionFilterQuery('v3.W1sidmtQOSIsOCxbMzJdXV0', fields)[0].column, id)
      const q = encodeConditionFilterQuery([{ column: 'reading', termType: 'in', value: [32] }], fields)
      assert.equal(decodeConditionFilterQuery(q)[0].column, 'reading')
    }
  }
})

test('QuerySpec limits operators, preserves identifiers, translated choices, units and false values', () => {
  const fields = querySpecFields({
    properties: [
      { ...property('level', 'enum', ['in']), i18nName: '等级',
        valueType: { type: 'enum', elements: [{ value: 0, text: 'Low', textI18n: { zh: '低' } }] } },
      property('enabled', 'boolean', ['eq']),
      { id: 'reading', operators: ['gt'], valueType: { type: 'double', unit: 'm' } },
      { id: 'elapsed', operators: ['gte'], valueType: { type: 'long', unit: 'milliseconds', min: 0 } },
      property('hidden', 'string', []),
    ],
    operands: { eq: 'single', in: 'list', gt: 'single', gte: 'single' },
  })
  assert.deepEqual(fields.map(field => field.dataIndex), ['level', 'enabled', 'reading', 'elapsed'])
  assert.equal(fields[0].title, '等级')
  assert.deepEqual(fields[0].search.options, [{ value: 0, label: '低' }])
  assert.deepEqual(fields[0].search.termOptions, ['in'])
  assert.equal(fields[1].search.options[1].value, false)
  assert.equal(fields[2].search.componentProps.addonAfter, 'm')
  assert.equal(fields[3].search.type, 'duration')
  const terms = [{ column: 'enabled', termType: 'eq', value: false }, { column: 'level', termType: 'in', type: 'or', value: [0] }]
  assert.deepEqual(buildQueryFilter(terms, fields).terms, terms)
})

test('where restores typed choices and durations without reinterpreting string fields or quoted values', () => {
  const fields = querySpecFields({ properties: [
    property('enabled', 'boolean', ['eq']),
    { id: 'level', operators: ['in'], valueType: { type: 'enum', elements: [{ value: 0 }, { value: '01' }] } },
    { id: 'elapsed', operators: ['in'], valueType: { type: 'long', unit: 'milliseconds', min: 0 } },
    property('code', 'string', ['eq']),
  ] })
  const terms = [
    { column: 'enabled', termType: 'eq', value: false },
    { column: 'level', termType: 'in', value: [0, '01'], type: 'and' },
    { column: 'elapsed', termType: 'in', value: [0, 60000], type: 'or' },
    { column: 'code', termType: 'eq', value: 'false', type: 'and' },
  ]
  const where = buildWhereExpression(terms, fields)
  assert.deepEqual(buildQueryFilter(parseWhereExpression(where, fields), fields).terms, terms)
  const quoted = parseWhereExpression('level in ("0", "01")', fields)
  assert.deepEqual(parseWhereExpression(buildWhereExpression(quoted, fields), fields)[0].value, ['0', '01'])
})

test('where preserves punctuation and escaped text without truncating following conditions', () => {
  const fields = querySpecFields({ properties: [
    property('url', 'string', ['eq', 'like']), property('tags[0]', 'string', ['in']), property('enabled', 'boolean', ['eq']),
  ] })
  const terms = [
    { column: 'url', termType: 'eq', value: '/devices?state=active' },
    { column: 'url', termType: 'like', value: 'a<=b>c "quoted"\\%\nnext', type: 'or' },
    { column: 'tags[0]', termType: 'in', value: [',', ')', ']', 'a>b', 'a!=b'], type: 'and' },
    { column: 'enabled', termType: 'eq', value: false, type: 'and' },
  ]
  const where = buildWhereExpression(terms, fields)
  assert.ok(where.startsWith('url = "/devices?state=active" or '))
  assert.deepEqual(buildQueryFilter(parseWhereExpression(where, fields), fields), buildQueryFilter(terms, fields))
})

test('an object comparison preserves the declared input and structured value', () => {
  const field = {
    id: 'owner', operators: ['eq', 'isnull'],
    valueType: { type: 'object', properties: [{ id: 'id', valueType: { type: 'string' } }] },
  }
  const fields = querySpecFields({ properties: [field], operands: { eq: 'single', isnull: 'none' } })
  assert.equal(fields[0].search.termOptions[0].valueField, field)
  assert.equal(fields[0].search.termOptions[1], 'isnull')
  const terms = [{ column: 'owner', termType: 'eq', value: { id: 'a' } }]
  assert.equal(buildWhereExpression(terms, fields), '')
  const restored = decodeConditionFilterQuery(encodeConditionFilterQuery(terms, fields), fields)
  assert.deepEqual(buildQueryFilter(restored, fields).terms, terms)
})

test('where is only emitted for a completely representable tree, including nested groups', () => {
  const fields = querySpecFields({ properties: [
    property('id', 'string', ['eq', 'in']), property('amount', 'int', ['btw', 'gt']),
  ] })
  const terms = [
    { column: 'id', termType: 'in', value: ['A', 'B'] },
    { type: 'and', terms: [
      { column: 'amount', termType: 'btw', value: [0, 5] },
      { column: 'amount', termType: 'gt', value: 10, type: 'or' },
    ] },
  ]
  const where = buildWhereExpression(terms, fields)
  assert.equal(where, 'id in (A, B) and (amount between 0 and 5 or amount > 10)')
  assert.deepEqual(buildQueryFilter(parseWhereExpression(where, fields), fields).terms, terms)
  for (const unsupported of [
    { column: 'owner', termType: 'eq', value: { id: 'a' } },
    { column: 'state', termType: 'matches', value: [{ column: 'level', termType: 'eq', value: 0 }] },
    { column: 'owner', termType: 'in', value: [{ id: 'a' }] },
  ]) {
    const mixed = [terms[0], { type: 'and', terms: [terms[1].terms[0], { ...unsupported, type: 'or' }] }]
    assert.equal(buildWhereExpression(mixed, fields), '')
    const restored = decodeConditionFilterQuery(encodeConditionFilterQuery(mixed, fields), fields)
    assert.deepEqual(buildQueryFilter(restored, fields).terms, mixed)
  }
})

test('operator inputs are field scoped and their native values survive a route round trip', () => {
  const scalar = { id: 'value', valueType: { type: 'string' } }
  const named = [{ id: 'code', valueType: { type: 'int' } }, { id: 'flag', valueType: { type: 'boolean' } }]
  const fields = querySpecFields({ properties: [
    { ...property('a', 'double', ['present', 'within', 'matches', 'other']), operatorMetadata: [
      { id: 'present', inputs: [] },
      { id: 'within', inputs: [{ id: 'value', valueType: { type: 'array' }, expands: { querySpec: range } }] },
      { id: 'matches', inputs: named },
      { id: 'other', inputs: [{ id: 'value', valueType: { type: 'array' },
        expands: { querySpec: { properties: [property('id', 'string', ['eq'])] } } }] },
    ] },
    { ...property('b', 'int', ['present']), operatorMetadata: [{ id: 'present', inputs: [scalar] }] },
  ] })
  const config = fields[0].search
  assert.equal(config.termOptions[1].value, 'within')
  assert.equal(getNestedConditionFields(config, 'within')[0].search.type, 'date')
  assert.equal(getNestedConditionFields(config, 'other')[0].dataIndex, 'id')
  assert.deepEqual(config.termOptions[2].valueField.valueType.properties, named)
  assert.equal(fields[1].search.termOptions[0].valueField, scalar)
  const terms = [
    { column: 'a', termType: 'present' },
    { column: 'b', termType: 'present', value: 'ok', type: 'and' },
    { column: 'a', termType: 'matches', value: { code: 0, flag: false }, type: 'or' },
    { column: 'a', termType: 'within', value: [{ column: 'time', termType: 'btw', value: [1, 2] }], type: 'and' },
  ]
  const restored = decodeConditionFilterQuery(encodeConditionFilterQuery(terms, fields), fields)
  assert.deepEqual(buildQueryFilter(restored, fields).terms, terms)
})

test('root, named, absent and empty declarations stay distinct, with no broader fallback on failure', async () => {
  const api = {
    describeQuery: async () => ({
      expands: { querySpec: range },
      inputs: [{ id: 'criteria', expands: { querySpec: { properties: [] } } }],
    }),
  }
  assert.equal((await loadObjectQueryFields(api, { source: target.source }))[0].dataIndex, 'time')
  assert.deepEqual(await loadObjectQueryFields(api, target), [])
  assert.equal(await loadObjectQueryFields(api, { ...target, input: 'other' }), undefined)
  const denied = objectCapabilitiesApi({ request: { get: async () => ({ status: 403, code: 'denied' }) } })
  await assert.rejects(loadObjectQueryFields(denied, { objectType: 'a' }), { status: 403, code: 'denied' })
  const failed = objectCapabilitiesApi({ request: { post: async () => ({ status: 200, success: false, code: 'failed' }) } })
  await assert.rejects(loadObjectQueryFields(failed, target), { code: 'failed' })
  const aborted = new DOMException('cancelled', 'AbortError')
  await assert.rejects(loadObjectQueryFields({ describeQuery: async () => { throw aborted } }, target), aborted)
})

test('one selector drives dynamic page and batch resolution without guessing column syntax or replaying source commands', async () => {
  const exact = 'x/y~z'
  const group = 'opaque-key'
  const entry = {
    objectName: 'source A',
    metadata: { querySpec: { properties: [exact, group].map(id => ({
      ...property(id, 'double', ['eq']), name: 'Value',
      expands: { catalogFieldReference: { semanticGroup: id === group } },
    })) } },
  }
  const replies = [
    { inputs: [{ id: 'criteria', expands: { querySpec: dynamic } }] },
    Array(20).fill(entry), [entry],
    [{ reference: { column: group }, declaration: entry }, { reference: { column: 'unasked' }, declaration: entry }],
  ]
  const calls = []
  const api = objectCapabilitiesApi({ request: { post: async (url, data, options) => {
    assert.equal(options.signal, signal)
    calls.push([url.replace('/relation/objects/catalog', ''), data])
    return { status: 200, result: replies.shift() }
  } } })
  const [{ search }] = await loadObjectQueryFields(api, target, signal)
  const page = await search.loadSuggestions('', { signal, pageIndex: 0 })
  assert.deepEqual(page.items.map(item => item.key), [exact, group])
  assert.equal(page.items[0].title, 'Value · source A')
  assert.notEqual(page.items[1].title, page.items[0].title)
  assert.equal(page.hasMore, true)
  assert.equal((await search.loadSuggestions('V', { signal, pageIndex: 1 })).hasMore, false)
  const fields = await search.resolveFields([group, group, 'missing'], { signal })
  assert.deepEqual(fields.map(field => field.dataIndex), [group])
  assert.equal(fields[0].title, page.items[1].title)
  assert.deepEqual(await search.resolveFields([], { signal }), [])
  assert.deepEqual(calls, [
    ['/queries/_describe', target.source],
    ...['', 'V'].map((keyword, pageIndex) => ['/queries/fields/_query/no-paging', {
      ...target, query: { pageIndex, firstPageIndex: 0, pageSize: 20, filter: { keyword } },
    }]),
    ['/queries/fields/_describe', { ...target, columns: [group, 'missing'] }],
  ])
})

test('identity, type and bound queries reuse the request client and preserve native arguments and precision', async () => {
  const bound = { ...member, objectId: 'a/b' }
  const metadata = { id: member.memberId }
  const results = [range, { total: 1, data: [] }, 1, [], [{ providerId: 'source', metadata: { functions: [metadata] } }],
    [{ member: bound, metadata }], [1], [2]]
  const calls = []
  const request = async (path, data, options) => {
    assert.equal(options.signal, signal)
    assert.equal(options.transformResponse('{"id":9007199254740993}').id, '9007199254740993')
    calls.push([path.replace('/relation/objects/catalog', ''), data])
    return { status: 200, result: results.shift() }
  }
  const api = objectCapabilitiesApi({ request: { get: request, post: request } })
  const query = { terms: [{ column: 'time', termType: 'btw', value: [0, 1] }] }
  assert.equal((await loadObjectQueryFields(api, { objectType: 'a/b' }, signal))[0].dataIndex, 'time')
  await api.queryInstances('a/b', query, signal)
  await api.countInstances('a/b', query, signal)
  await api.streamInstances('a/b', query, signal)
  assert.deepEqual(await api.typeQueries('group', signal), [{ member, metadata }])
  assert.deepEqual(await api.instanceQueries({ type: 'group', id: 'a/b' }, 'source', signal), [{ member: bound, metadata }])
  const boundQuery = { member: bound, arguments: { scope: 0, criteria: query } }
  assert.deepEqual(await api.queryMember(target.source, signal), [1])
  assert.deepEqual(await api.queryMember(boundQuery, signal), [2])
  assert.deepEqual(calls, [
    ['/a%2Fb/instances/_describe', undefined],
    ...['_query', '_count', '_stream'].map(path => ['/a%2Fb/instances/' + path, query]),
    ['/group/type-queries', undefined], ['/group/instances/a%2Fb/queries', { providerId: 'source' }],
    ['/queries/_query', target.source], ['/queries/_query', boundQuery],
  ])
})
