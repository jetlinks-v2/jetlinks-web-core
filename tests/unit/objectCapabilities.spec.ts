import assert from 'node:assert/strict'
import { lastValueFrom, tap, toArray } from 'rxjs'
import { DefaultDataCapabilityRegistry } from '../../src/data-capability/internal/provider-registry'
import { CapabilitySchemaValidator } from '../../src/data-capability/validation'
import { createObjectCapabilityProvider } from '../../src/object-capability/provider'
import { objectAccessFailure } from '../../src/object-capability/accessError'
import { objectMembers, objectCapabilityId, objectValueSchema } from '../../src/object-capability/metadata'
import { currentObjectSelection, objectDashboardHeight, objectDefaultDashboard } from '../../src/object-capability/dashboard'
import type { DataCapabilityRequest, PersistedDataBinding, PersistedOperationBinding } from '../../src/data-capability/types'
import type { ObjectPropertyMetadata, ObjectProviderModel } from '../../src/object-capability/types'

const models: ObjectProviderModel[] = [
  { providerId: 'identity', name: 'Identity', identity: true, metadata: { properties: [{ id: 'state', name: 'State', valueType: { type: 'enum', elements: [{ value: 1, text: 'On' }] } }],
    functions: [{ id: 'apply', name: 'Apply', expands: { functionKind: 'action' }, inputs: [{ id: 'value', valueType: { type: 'double', unit: '℃' } }], output: { type: 'boolean' } }] } },
  { providerId: 'monitor', name: 'Monitor', identity: false, metadata: { properties: [{ id: 'state', name: 'Health', valueType: { type: 'boolean' } }], functions: [{ id: 'internal', output: { type: 'string' } }] } },
]
const members = objectMembers('sample', models)
assert.equal(members.length, 3, 'unclassified internal commands are not callable')
assert.notEqual(objectCapabilityId(members[0].ref), objectCapabilityId(members[2].ref))
assert.equal(objectCapabilityId(members[0].ref), objectCapabilityId({ id: members[0].ref.id, kind: members[0].ref.kind,
  providerId: members[0].ref.providerId, type: members[0].ref.type }), 'member identity is independent of JSON field order')
assert.deepEqual(objectValueSchema(models[0].metadata.properties![0].valueType), { type: 'number', enum: [1], description: undefined })
assert.equal(objectDefaultDashboard(members, { data: 'Data', actions: 'Actions' }).components.length, 2)
assert.equal(objectDashboardHeight({ canvas: {}, components: [] }), 0, 'an empty overview reserves no dashboard space')
assert.equal(objectDashboardHeight({ canvas: { gridLayout: { rowHeight: 20, marginVertical: 10 } }, components: [
  { id: 'visible', type: 'object-data', componentProps: { gridItem: { y: 2, h: 3 } } },
  { id: 'hidden', type: 'object-data', visible: false, componentProps: { gridItem: { y: 100, h: 10 } } },
] }), 140, 'height follows normalized visible grid rows, including saved gaps')

const reads: Array<{ caller: string; url: string; data?: unknown; config?: any }> = []
let writes = 0, target = 'A', multiple = false
let commandResult: unknown[] = [true]
let current = { bindingId: 'first', bindingRevision: 4 }
function request(caller: string, result = models): DataCapabilityRequest {
  return {
    async get(url: string) { reads.push({ caller, url }); return { status: 200, result } },
    async post(url: string, data: unknown, config: unknown) {
      reads.push({ caller, url, data, config })
      if (url.endsWith('_resolve')) return { status: 200, result: { objects: multiple ? [{ type: 'sample', id: 'A' }, { type: 'sample', id: 'B' }] : [{ type: 'sample', id: target }], limited: false } }
      if (url.endsWith('properties/_query')) return { status: 200, result: [{ property: 'state', value: caller, providerId: 'monitor' }] }
      if (url.endsWith('/_if-current')) {
        const { bindingId, bindingRevision } = (config as { params: typeof current }).params
        if (bindingId !== current.bindingId || bindingRevision !== current.bindingRevision) {
          return { status: 409, code: 'error.ontology.binding_conflict' }
        }
      }
      writes++; return { status: 200, result: commandResult }
    },
  } as DataCapabilityRequest
}
const inputs: ObjectPropertyMetadata[] = [
  { id: 'items', name: 'Items', expands: { required: true }, valueType: { type: 'array', elementType: {
    type: 'object', properties: [
      { id: 'secret', valueType: { type: 'password', expands: { required: true } } },
      { id: 'optional', valueType: { type: 'boolean' } },
    ],
  } } },
  { id: 'unsupported', expands: { required: true }, valueType: { type: 'custom' } },
]
const provider = createObjectCapabilityProvider()
const context = {
  attributes: { object: { type: 'sample', id: 'A' } },
  request: request('schema', [{ ...models[0], metadata: {
    functions: ['query', 'action'].map(kind => ({ id: kind, expands: { functionKind: kind }, inputs })),
  } }]),
}
const { operations } = await provider.dynamicOperations!.discover(context)
const { sources } = await provider.dynamicSources!.discover(context)
const schema = operations[0].inputSchema!
assert.deepEqual(sources[0].querySchema, schema)
assert.deepEqual(schema.required, ['items'])
assert.equal(schema.properties!.items.title, 'Items')
const item = schema.properties!.items.items!
assert.deepEqual(item.required, ['secret'])
assert.equal(item.properties!.secret.sensitive, true)
assert.equal(item.properties!.optional.sensitive, undefined)
const validator = new CapabilitySchemaValidator()
assert.deepEqual(validator.validate(schema, { items: [{}] }, 'input').map(issue => issue.path), [['items', 0, 'secret']])
assert.deepEqual(validator.validate(schema, { items: [{ secret: 'test', optional: false }] }, 'query'), [])
assert.equal(objectValueSchema(inputs[0].valueType)?.items?.required, undefined, 'partial outputs stay valid')

const registry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
registry.registerProvider(createObjectCapabilityProvider())
const first = registry.createRuntime({ runtimeId: 'first', request: request('alice'), attributes: { object: { type: 'sample', id: 'A' } }, parameters: { object: { type: 'sample', id: 'A' } } })
const second = registry.createRuntime({ runtimeId: 'second', request: request('bob'), attributes: { object: { type: 'sample', id: 'B' } }, parameters: { object: { type: 'sample', id: 'B' } } })
const selection = currentObjectSelection(members[2])
const resultA = await first.query<any>(selection.binding as PersistedDataBinding)
const resultB = await second.query<any>(selection.binding as PersistedDataBinding)
assert.equal(resultA.data.values[0].value, 'alice')
assert.equal(resultB.data.values[0].value, 'bob')
assert.ok(reads.filter(read => read.url.endsWith('properties/_query')).every(read => read.config.params.providerId === 'monitor'))
const action = currentObjectSelection(members[1]).binding as PersistedOperationBinding
const prepared = await first.prepareOperation({ ...action, input: { value: 25 } })
assert.equal(writes, 0, 'preparation and selection are read-only')
target = 'changed-after-confirmation'
const events = await lastValueFrom(first.executeOperation(first.confirmOperation(prepared.id, { method: 'ui' })).events$.pipe(toArray()))
assert.equal(writes, 1)
assert.ok(reads.some(read => read.url === '/relation/objects/sample/A/commands/apply'))
assert.ok(events.some(event => event.type === 'result'))
multiple = true
await assert.rejects(first.prepareOperation({ ...action, input: {} }), error => /请选择一个对象/.test((error as Error).message))
assert.equal(writes, 1, 'multi-target actions are never dispatched implicitly')
multiple = false
target = 'A'
const providerId = 'business-type:actuator'
const fields = Object.entries({
  success: 'boolean', code: 'string', message: 'string', functionId: 'string',
  deviceId: 'string', messageId: 'string', timestamp: 'long',
}).map(([id, type]) => ({ id, valueType: { type } }))
models.push({ providerId, name: 'Actuator', identity: false, metadata: {
  functions: [models[0].metadata.functions![0], { id: 'reset', name: 'Reset', expands: { functionKind: 'action' } },
    { id: 'run', expands: { functionKind: 'action' }, output: { type: 'object', properties: fields } },
    { id: 'ordinary', expands: { functionKind: 'action' }, output: { type: 'object', properties: fields.slice(0, 3) } }],
} })
const mapped = (expectedBinding: unknown, command = 'reset') => {
  const member = objectMembers('sample', models).find(item => item.ref.providerId === providerId && item.ref.id === command)!
  const { object, binding } = currentObjectSelection(member)
  const { operation } = binding as PersistedOperationBinding
  return { version: 1 as const, input: {}, operation: { ...operation, config: { object, expectedBinding } } }
}
const subject = { objectType: 'sample', objectId: 'A' }
const commands = () => reads.filter(read => read.url.includes('/commands/'))
for (const input of [{ value: 0 }, {}]) {
  const expected = { ...subject, ...current }
  const old = { ...current }
  const command = 'value' in input ? 'apply' : 'reset'
  const request = await first.prepareOperation({ ...mapped(expected, command), input })
  const confirmed = first.confirmOperation(request.id, { method: 'ui' })
  const before = commands().length
  // Simulate replacement after confirmation, including delete and recreate at the same revision.
  current = 'value' in input ? { ...current, bindingRevision: 5 } : { ...current, bindingId: 'second' }
  Object.assign(expected, current)
  await assert.rejects(lastValueFrom(first.executeOperation(confirmed).events$.pipe(toArray())),
    error => objectAccessFailure(error).kind === 'conflict')
  const sent = commands().slice(before)
  assert.equal(sent.length, 1, 'never retry or fall back to an unguarded command')
  assert.equal(sent[0].url, `/relation/objects/sample/A/commands/${command}/_if-current`)
  assert.deepEqual(sent[0].config.params, { providerId, ...old })
  assert.deepEqual(sent[0].data, input, 'guard is not an input parameter')
  assert.equal(writes, 1, 'neither old nor new source was invoked')
}
for (const invalid of [{ objectId: 'B' }, { objectType: 'alternative' }, { bindingId: '' }, { bindingRevision: 0 },
  { bindingRevision: undefined }, { bindingRevision: 1.2 }]) {
  await assert.rejects(first.prepareOperation(mapped({ ...subject, ...current, ...invalid })),
    error => objectAccessFailure(error).kind === 'conflict')
}
await assert.rejects(first.prepareOperation(mapped(undefined)), error => objectAccessFailure(error).kind === 'conflict')
assert.equal(commands().length, 3)
const refreshed = await first.prepareOperation(mapped({ ...subject, ...current }))
const accepted = first.confirmOperation(refreshed.id, { method: 'ui' })
const completed = await lastValueFrom(first.executeOperation(accepted).events$.pipe(toArray()))
assert.deepEqual(completed.find(event => event.type === 'result')?.result, [true])
assert.equal(writes, 2, 'a fresh confirmation for the new binding executes exactly once')
assert.equal(commands().length, 4)
const rejected = { deviceId: 'D1', functionId: 'run', success: false, code: 'busy' }
const returned = { deviceId: 'D1', functionId: 'run', success: true, output: false }
for (const [command, replies, fail] of [
  ['run', [rejected], true], ['run', [returned, rejected], true],
  ['run', [returned], false], ['ordinary', [rejected], false],
] as const) {
  commandResult = [...replies]
  const before: number = writes
  const request = await first.prepareOperation(mapped({ ...subject, ...current }, command))
  const execution = first.executeOperation(first.confirmOperation(request.id, { method: 'ui' }))
  const received: unknown[] = []
  const done = lastValueFrom(execution.events$.pipe(tap(event => received.push(event))))
  if (fail) {
    await assert.rejects(done, error => {
      assert.deepEqual(objectAccessFailure(error), { kind: 'rejected', retryable: false })
      return true
    })
  } else await done
  assert.deepEqual(received, [{ type: 'result', result: replies }, ...(fail ? [] : [{ type: 'completed' }])])
  assert.equal(writes, before + 1)
}
await first.dispose(); await second.dispose()
console.log('objectCapabilities: source identity, original value types, caller isolation, saved bindings and confirmed target snapshots passed')
