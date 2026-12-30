import assert from 'node:assert/strict'
import { Observable, Subject, firstValueFrom, of } from 'rxjs'

import {
  DefaultDataCapabilityRegistry,
  type CapabilityAvailability,
  type DataConnectionEvent,
  type DataSourceDefinition,
  type DataSourceRequest,
  type OperationDefinition,
  type OperationEvent,
  type PersistedDataBinding,
  type PreparedOperation,
} from '../../src/data-capability'

const available: CapabilityAvailability = {
  discoverable: true,
  configurable: true,
  executable: true,
}

const wait = () => new Promise(resolve => setTimeout(resolve, 0))
const promiseOutcome = <T>(promise: Promise<T>, timeout = 20) => Promise.race([
  promise.then(() => 'resolved', (error: any) => error?.code || error?.message || 'rejected'),
  new Promise<string>(resolve => setTimeout(() => resolve('timeout'), timeout)),
])

const basePolicy: OperationDefinition['policy'] = {
  risk: 'low',
  confirmation: 'none',
  idempotency: 'natural',
  cancellation: 'before-dispatch',
  retry: 'never',
  concurrency: 'parallel',
}

const registry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const source: DataSourceDefinition = {
  id: 'test.source.echo',
  kind: 'data-source',
  version: 1,
  name: 'Echo Source',
  owner: { moduleId: 'test-ui', providerId: 'test-provider' },
  modes: ['snapshot'],
  create: () => ({
    query(request) {
      return of({ data: { config: request.config, query: request.query } }) as any
    },
  }),
}
const operation: OperationDefinition = {
  id: 'test.operation.echo',
  kind: 'operation',
  action: 'invoke',
  version: 1,
  name: 'Echo Operation',
  owner: { moduleId: 'test-ui', providerId: 'test-provider' },
  policy: basePolicy,
  create: () => ({
    execute(prepared) {
      return new Observable((subscriber) => {
        subscriber.next({ type: 'result', result: prepared.request.input })
        subscriber.next({ type: 'completed' })
        subscriber.complete()
      })
    },
  }),
}
registry.sources.register(source)
registry.operations.register(operation)

const catalog = await registry.resolveCatalog({})
assert.equal(catalog.sources.length, 1)
assert.equal(catalog.operations.length, 1)
assert.equal(catalog.sources[0].availability.executable, true)

const runtime = registry.createRuntime({ runtimeId: 'unit-test', parameters: { deviceId: 'd1' } })
const queryResult = await runtime.query({
  version: 1,
  source: { capabilityId: source.id, version: 1, config: { fixed: true } },
  query: { deviceId: { kind: 'parameter', parameterId: 'deviceId' } },
})
assert.deepEqual(queryResult.data, { config: { fixed: true }, query: { deviceId: 'd1' } })

const identitySource: DataSourceDefinition = {
  ...source,
  id: 'test.source.request-identity',
  create: () => ({
    query(_request, context) {
      return of({ data: Boolean(context.request) }) as any
    },
  }),
}
registry.sources.register(identitySource)
const requester = {
  get: async () => ({ success: true }),
  post: async () => ({ success: true }),
} as any
const isolatedRuntime = registry.createRuntime({
  runtimeId: 'unit-test-personal-token',
  request: requester,
})
const isolatedResult = await isolatedRuntime.query({
  version: 1,
  source: { capabilityId: identitySource.id, version: 1, config: {} },
})
assert.equal(isolatedResult.data, true)
const defaultResult = await runtime.query({
  version: 1,
  source: { capabilityId: identitySource.id, version: 1, config: {} },
})
assert.equal(defaultResult.data, false)
await isolatedRuntime.dispose()

registry.sources.register({
  ...source,
  id: 'test.source.filter',
  filterSchema: {
    type: 'object',
    required: ['state'],
    properties: {
      state: {
        type: 'string',
        filter: { operators: ['eq', 'neq'], defaultOperator: 'eq' },
      },
    },
  },
  create: () => ({
    query: request => of({ data: request.filter }) as any,
  }),
})
const filterResult = await runtime.query({
  version: 1,
  source: { capabilityId: 'test.source.filter', version: 1 },
  filter: {
    terms: [{
      field: 'state',
      operator: 'eq',
      value: { kind: 'parameter', parameterId: 'deviceId' },
    }],
  },
})
assert.deepEqual(filterResult.data, {
  terms: [{ field: 'state', operator: 'eq', value: 'd1' }],
})
await assert.rejects(
  () => runtime.query({
    version: 1,
    source: { capabilityId: 'test.source.filter', version: 1 },
    filter: { terms: [{ field: 'state', operator: 'contains', value: 'active' }] },
  }),
  (error: any) => error?.code === 'filter.operator_unsupported',
)

const prepared = await runtime.prepareOperation({
  version: 1,
  operation: { capabilityId: operation.id, version: 1 },
  input: { value: { kind: 'literal', value: 42 } },
})
assert.equal(prepared.capabilityId, operation.id)
assert.deepEqual(prepared.request.input, { value: 42 })
await runtime.dispose()
await assert.rejects(
  () => runtime.query({ version: 1, source: { capabilityId: source.id, version: 1 } }),
  (error: any) => error?.code === 'runtime.disposed',
)

const providerRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let loadCount = 0
let loadArgCount = -1
providerRegistry.registerProvider({
  id: 'neutral-provider',
  owner: { moduleId: 'test-ui', providerId: 'neutral-provider' },
  capabilityIds: ['test.source.neutral'],
  load(...args: any[]) {
    loadCount += 1
    loadArgCount = args.length
    return {
      sources: [{
        id: 'test.source.neutral',
        kind: 'data-source',
        version: 1,
        name: 'Neutral Source',
        owner: { moduleId: 'test-ui', providerId: 'neutral-provider' },
        modes: ['snapshot'],
        create: () => ({ query: () => of({ data: 'neutral' }) as any }),
      }],
    }
  },
})
assert.equal((await providerRegistry.resolveCatalog({ parameters: { feature: 'a' } })).sources[0].definition.name, 'Neutral Source')
assert.equal((await providerRegistry.resolveCatalog({ parameters: { feature: 'b' } })).sources[0].definition.name, 'Neutral Source')
assert.equal(loadCount, 1)
assert.equal(loadArgCount, 0)

const choiceRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let choiceSourceCreateCount = 0
let choiceSourceQueryCount = 0
let choiceOperationCreateCount = 0
choiceRegistry.registerProvider({
  id: 'choice-provider',
  owner: { moduleId: 'choice-ui', providerId: 'choice-provider' },
  capabilityIds: [
    'test.source.choice',
    'test.source.choice-execute-disabled',
    'test.operation.choice-config-disabled',
  ],
  load: () => ({
    sources: [{
      id: 'test.source.choice',
      kind: 'data-source',
      version: 2,
      name: 'Selectable Source',
      description: 'Lists selectable records',
      owner: { moduleId: 'choice-ui', providerId: 'choice-provider' },
      tags: ['selector'],
      facets: { category: 'test' },
      modes: ['snapshot', 'page'],
      configSchema: { type: 'object' },
      querySchema: { type: 'object', properties: { keyword: { type: 'string' } } },
      filterSchema: {
        type: 'object',
        properties: {
          state: { type: 'string', filter: { operators: ['eq'] } },
        },
      },
      outputSchema: { type: 'array', items: { type: 'object' } },
      create: () => {
        choiceSourceCreateCount += 1
        return {
          query: () => {
            choiceSourceQueryCount += 1
            return of({ data: [] }) as any
          },
        }
      },
    }, {
      ...source,
      id: 'test.source.choice-execute-disabled',
      name: 'Execute Disabled Source',
      owner: { moduleId: 'choice-ui', providerId: 'choice-provider' },
      availability: (_context, phase) => ({
        ...available,
        executable: phase !== 'execute',
        reason: phase === 'execute' ? 'execution denied' : undefined,
      }),
    }],
    operations: [{
      ...operation,
      id: 'test.operation.choice-config-disabled',
      name: 'Configure Disabled Operation',
      owner: { moduleId: 'choice-ui', providerId: 'choice-provider' },
      inputSchema: { type: 'object', properties: { value: { type: 'number' } } },
      outputSchema: { type: 'object' },
      availability: (_context, phase) => ({
        ...available,
        configurable: phase !== 'configure',
        reason: phase === 'configure' ? 'configuration denied' : undefined,
      }),
      create: () => {
        choiceOperationCreateCount += 1
        return operation.create(undefined, {})
      },
    }],
  }),
})
choiceRegistry.registerProvider({
  id: 'choice-failed-provider',
  owner: { moduleId: 'choice-ui', providerId: 'choice-failed-provider' },
  capabilityIds: ['test.source.choice-failed'],
  load: () => { throw new Error('raw provider failure') },
})
const choiceDirectory = await choiceRegistry.resolveCapabilityChoices({})
assert.equal(choiceDirectory.partial, true)
assert.equal(choiceDirectory.items.length, 3)
assert.equal(choiceDirectory.items.some(item => item.value === 'test.source.choice-failed'), false)
assert.deepEqual(choiceDirectory.diagnostics, [{
  code: 'provider.load_failed',
  message: 'Some data capabilities could not be loaded',
  capabilityIds: ['test.source.choice-failed'],
  retryable: true,
}])
assert.equal(JSON.stringify(choiceDirectory).includes('raw provider failure'), false)
assert.equal(JSON.stringify(choiceDirectory).includes('manual:'), false)
assert.equal(JSON.stringify(choiceDirectory).includes('"definition"'), false)
assert.equal(JSON.stringify(choiceDirectory).includes('"create"'), false)

const selectableSource = choiceDirectory.items.find(item => item.value === 'test.source.choice')
assert.equal(selectableSource?.disabled, false)
assert.equal(selectableSource?.metadata.moduleId, 'choice-ui')
assert.deepEqual(selectableSource?.metadata.tags, ['selector'])
if (!selectableSource || selectableSource.kind !== 'data-source') throw new Error('missing data-source choice')
assert.deepEqual(selectableSource.contract.modes, ['snapshot', 'page'])
assert.equal(selectableSource.contract.paramsSchema?.properties?.keyword.type, 'string')
assert.deepEqual(selectableSource.contract.filterSchema?.properties?.state.filter?.operators, ['eq'])
assert.equal(selectableSource.contract.resultSchema?.type, 'array')

const configureDisabled = choiceDirectory.items.find(item => item.value === 'test.operation.choice-config-disabled')
assert.equal(configureDisabled?.disabled, true)
assert.equal(configureDisabled?.disabledReason, 'configuration denied')
if (!configureDisabled || configureDisabled.kind !== 'operation') throw new Error('missing operation choice')
assert.equal(configureDisabled.contract.action, 'invoke')
assert.equal(configureDisabled.contract.paramsSchema?.properties?.value.type, 'number')

const executeDisabled = choiceDirectory.items.find(item => item.value === 'test.source.choice-execute-disabled')
assert.equal(executeDisabled?.disabled, true)
assert.equal(executeDisabled?.disabledReason, 'execution denied')
assert.equal(choiceSourceCreateCount, 0)
assert.equal(choiceSourceQueryCount, 0)
assert.equal(choiceOperationCreateCount, 0)
assert.deepEqual(
  { capabilityId: selectableSource.value, version: selectableSource.version },
  { capabilityId: 'test.source.choice', version: 2 },
)

const readinessRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let readinessLoadCount = 0
let releaseReadinessLoader!: () => void
const readinessLoaderReady = new Promise<void>(resolve => { releaseReadinessLoader = resolve })
readinessRegistry.registerProvider({
  id: 'readiness-provider',
  owner: { moduleId: 'test-ui', providerId: 'readiness-provider' },
  capabilityIds: ['test.source.readiness', 'test.operation.readiness'],
  async load() {
    readinessLoadCount += 1
    await readinessLoaderReady
    return {
      sources: [{
        ...source,
        id: 'test.source.readiness',
        owner: { moduleId: 'test-ui', providerId: 'readiness-provider' },
      }],
      operations: [{
        ...operation,
        id: 'test.operation.readiness',
        owner: { moduleId: 'test-ui', providerId: 'readiness-provider' },
      }],
    }
  },
})
const readinessRuntime = readinessRegistry.createRuntime({ runtimeId: 'readiness' })
const readinessConnectionEvents: DataConnectionEvent[] = []
const readinessConnection = readinessRuntime.connect({
  consumerId: 'readiness-connect',
  binding: { version: 1, source: { capabilityId: 'test.source.readiness', version: 1 } },
})
readinessConnection.events$.subscribe(event => readinessConnectionEvents.push(event))
const readinessQueries = [
  readinessRuntime.query({ version: 1, source: { capabilityId: 'test.source.readiness', version: 1 } }),
  readinessRuntime.query({ version: 1, source: { capabilityId: 'test.source.readiness', version: 1 } }),
]
const readinessPrepare = readinessRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.readiness', version: 1 },
})
await wait()
assert.equal(readinessLoadCount, 1)
assert.deepEqual(readinessConnectionEvents, [{ type: 'status', status: 'connecting' }])
releaseReadinessLoader()
assert.deepEqual((await Promise.all(readinessQueries)).map(result => result.data), [
  { config: undefined, query: undefined },
  { config: undefined, query: undefined },
])
assert.equal((await readinessPrepare).capabilityId, 'test.operation.readiness')
await wait()
assert.equal(readinessConnectionEvents.some(event => event.type === 'data'), true)
readinessConnection.unsubscribe()
await readinessRuntime.dispose()

const cancelledReadinessRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
cancelledReadinessRegistry.registerProvider({
  id: 'cancelled-readiness-provider',
  owner: { moduleId: 'test-ui', providerId: 'cancelled-readiness-provider' },
  capabilityIds: ['test.source.cancelled-readiness', 'test.operation.cancelled-readiness'],
  load: () => new Promise(() => undefined),
})
const cancelledReadinessRuntime = cancelledReadinessRegistry.createRuntime({ runtimeId: 'cancelled-readiness' })
const cancelledReadinessQuery = cancelledReadinessRuntime.query({
  version: 1,
  source: { capabilityId: 'test.source.cancelled-readiness', version: 1 },
})
const cancelledReadinessPrepare = cancelledReadinessRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.cancelled-readiness', version: 1 },
})
await wait()
await cancelledReadinessRuntime.dispose()
assert.equal(await promiseOutcome(cancelledReadinessQuery), 'runtime.disposed')
assert.equal(await promiseOutcome(cancelledReadinessPrepare), 'runtime.disposed')

const unavailableRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let unavailableCreateCount = 0
unavailableRegistry.sources.register({
  ...source,
  id: 'test.source.unavailable',
  availability: (_context, phase) => ({ ...available, executable: phase !== 'execute', reason: 'source denied' }),
  create: () => {
    unavailableCreateCount += 1
    return { query: () => of({ data: 'denied' }) as any }
  },
})
await assert.rejects(
  () => unavailableRegistry.createRuntime({ runtimeId: 'unavailable' }).query({
    version: 1,
    source: { capabilityId: 'test.source.unavailable', version: 1 },
  }),
  (error: any) => error?.message === 'source denied',
)
assert.equal(unavailableCreateCount, 0)

const abortRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let abortCount = 0
let teardownCount = 0
let disposeCount = 0
abortRegistry.sources.register({
  ...source,
  id: 'test.source.abort',
  modes: ['stream'],
  create: () => ({
    query(request) {
      request.signal?.addEventListener('abort', () => { abortCount += 1 }, { once: true })
      return new Observable(() => () => { teardownCount += 1 })
    },
    dispose() { disposeCount += 1 },
  }),
})
const abortRuntime = abortRegistry.createRuntime({ runtimeId: 'abort' })
const abortController = new AbortController()
const abortConnection = abortRuntime.connect({
  consumerId: 'abort-consumer',
  binding: { version: 1, source: { capabilityId: 'test.source.abort', version: 1 } },
  options: { signal: abortController.signal },
})
abortConnection.events$.subscribe(() => undefined)
await wait()
abortController.abort()
await wait()
assert.equal(abortCount, 1)
assert.equal(teardownCount, 1)
assert.equal(disposeCount, 1)
await abortRuntime.dispose()

let executedInput: unknown
let operationDisposeCount = 0
const canonicalRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
canonicalRegistry.operations.register({
  ...operation,
  id: 'test.operation.canonical',
  create: () => ({
    execute(prepared) {
      executedInput = prepared.request.input
      return of({ type: 'completed' })
    },
    dispose() { operationDisposeCount += 1 },
  }),
})
const canonicalRuntime = canonicalRegistry.createRuntime({ runtimeId: 'canonical' })
const canonicalPrepared = await canonicalRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.canonical', version: 1 },
  input: { value: { kind: 'literal', value: 1 } },
})
canonicalPrepared.request.input = { value: 2 }
await firstValueFrom(canonicalRuntime.executeOperation(canonicalPrepared).events$)
assert.deepEqual(executedInput, { value: 1 })
await canonicalRuntime.dispose()
assert.equal(operationDisposeCount, 1)

const unsupportedCancelRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const unsupportedCancelEvents = new Subject<OperationEvent>()
const unsupportedCancelReceived: string[] = []
unsupportedCancelRegistry.operations.register({
  ...operation,
  id: 'test.operation.cancel-unsupported',
  policy: { ...basePolicy, cancellation: 'unsupported' },
  create: () => ({ execute: () => unsupportedCancelEvents }),
})
const unsupportedCancelRuntime = unsupportedCancelRegistry.createRuntime({ runtimeId: 'cancel-unsupported' })
const unsupportedCancelPrepared = await unsupportedCancelRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.cancel-unsupported', version: 1 },
})
const unsupportedCancelExecution = unsupportedCancelRuntime.executeOperation(unsupportedCancelPrepared)
unsupportedCancelExecution.events$.subscribe(event => unsupportedCancelReceived.push(event.type))
assert.equal(unsupportedCancelExecution.cancel, undefined)
await wait()
unsupportedCancelEvents.next({ type: 'result', result: 'device-command-result' })
unsupportedCancelEvents.next({ type: 'completed' })
unsupportedCancelEvents.complete()
await wait()
assert.deepEqual(unsupportedCancelReceived, ['result', 'completed'])
await unsupportedCancelRuntime.dispose()

const runtimeDisposeExecutionRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const runtimeDisposeExecutionEvents = new Subject<OperationEvent>()
runtimeDisposeExecutionRegistry.operations.register({
  ...operation,
  id: 'test.operation.runtime-dispose-events',
  create: () => ({ execute: () => runtimeDisposeExecutionEvents }),
})
const runtimeDisposeExecutionRuntime = runtimeDisposeExecutionRegistry.createRuntime({ runtimeId: 'runtime-dispose-events' })
const runtimeDisposeExecutionPrepared = await runtimeDisposeExecutionRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.runtime-dispose-events', version: 1 },
})
const runtimeDisposeExecution = runtimeDisposeExecutionRuntime.executeOperation(runtimeDisposeExecutionPrepared)
const runtimeDisposeExecutionSubscription = runtimeDisposeExecution.events$.subscribe(() => undefined)
await wait()
await runtimeDisposeExecutionRuntime.dispose()
assert.equal(runtimeDisposeExecutionSubscription.closed, true)

let releaseBeforeDispatchAvailability!: () => void
const beforeDispatchAvailabilityReady = new Promise<void>(resolve => { releaseBeforeDispatchAvailability = resolve })
let beforeDispatchExecuteCount = 0
const beforeDispatchRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
beforeDispatchRegistry.operations.register({
  ...operation,
  id: 'test.operation.cancel-before-dispatch',
  availability: async (_context, phase) => {
    if (phase === 'execute') await beforeDispatchAvailabilityReady
    return available
  },
  create: () => ({
    execute: () => {
      beforeDispatchExecuteCount += 1
      return of({ type: 'completed' })
    },
  }),
})
const beforeDispatchRuntime = beforeDispatchRegistry.createRuntime({ runtimeId: 'cancel-before-dispatch' })
const beforeDispatchPrepared = await beforeDispatchRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.cancel-before-dispatch', version: 1 },
})
const beforeDispatchExecution = beforeDispatchRuntime.executeOperation(beforeDispatchPrepared)
const beforeDispatchEvents: string[] = []
beforeDispatchExecution.events$.subscribe(event => beforeDispatchEvents.push(event.type))
assert.equal(typeof beforeDispatchExecution.cancel, 'function')
beforeDispatchExecution.cancel!()
releaseBeforeDispatchAvailability()
await wait()
assert.equal(beforeDispatchExecuteCount, 0)
assert.deepEqual(beforeDispatchEvents, ['cancelled'])
await beforeDispatchRuntime.dispose()

const dispatchedCancelRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const dispatchedCancelEvents = new Subject<OperationEvent>()
const dispatchedCancelReceived: string[] = []
dispatchedCancelRegistry.operations.register({
  ...operation,
  id: 'test.operation.cancel-after-dispatch',
  create: () => ({ execute: () => dispatchedCancelEvents }),
})
const dispatchedCancelRuntime = dispatchedCancelRegistry.createRuntime({ runtimeId: 'cancel-after-dispatch' })
const dispatchedCancelPrepared = await dispatchedCancelRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.cancel-after-dispatch', version: 1 },
})
const dispatchedCancelExecution = dispatchedCancelRuntime.executeOperation(dispatchedCancelPrepared)
const capturedBeforeDispatchCancel = dispatchedCancelExecution.cancel!
dispatchedCancelExecution.events$.subscribe(event => dispatchedCancelReceived.push(event.type))
await wait()
assert.equal(dispatchedCancelExecution.cancel, undefined)
assert.throws(
  () => capturedBeforeDispatchCancel(),
  (error: any) => error?.code === 'operation.cancellation_unsupported',
)
dispatchedCancelEvents.next({ type: 'result', result: 'dispatched-result' })
dispatchedCancelEvents.next({ type: 'completed' })
dispatchedCancelEvents.complete()
await wait()
assert.deepEqual(dispatchedCancelReceived, ['result', 'completed'])
await dispatchedCancelRuntime.dispose()

const confirmRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
confirmRegistry.operations.register({
  ...operation,
  id: 'test.operation.confirm',
  policy: { ...basePolicy, risk: 'high', confirmation: 'always' },
})
const confirmRuntime = confirmRegistry.createRuntime({ runtimeId: 'confirm' })
const needConfirm = await confirmRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.confirm', version: 1 },
})
assert.equal(needConfirm.policy.confirmation, 'always')
assert.throws(
  () => confirmRuntime.executeOperation(needConfirm),
  (error: any) => error?.code === 'operation.confirmation_required',
)
const confirmed = confirmRuntime.confirmOperation(needConfirm.id, { method: 'ui', reason: 'unit-test' })
await firstValueFrom(confirmRuntime.executeOperation(confirmed).events$)
await confirmRuntime.dispose()

const groupRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let groupQueryCount = 0
groupRegistry.sources.register({
  ...source,
  id: 'test.source.group',
  optimizer: { getGroupKey: () => 'same-device' },
  create: () => ({
    query(request) {
      groupQueryCount += 1
      return of({ data: request.query }) as any
    },
  }),
})
const groupRuntime = groupRegistry.createRuntime({ runtimeId: 'group' })
const temperatureEvents: DataConnectionEvent[] = []
const humidityEvents: DataConnectionEvent[] = []
groupRuntime.connect({
  consumerId: 'temperature',
  binding: { version: 1, source: { capabilityId: 'test.source.group', version: 1 }, query: { property: 'temperature' } },
}).events$.subscribe(event => temperatureEvents.push(event))
groupRuntime.connect({
  consumerId: 'humidity',
  binding: { version: 1, source: { capabilityId: 'test.source.group', version: 1 }, query: { property: 'humidity' } },
}).events$.subscribe(event => humidityEvents.push(event))
await wait()
assert.equal(groupQueryCount, 2)
assert.deepEqual((temperatureEvents.find(event => event.type === 'data') as any).result.data, { property: 'temperature' })
assert.deepEqual((humidityEvents.find(event => event.type === 'data') as any).result.data, { property: 'humidity' })
await groupRuntime.dispose()

const policyRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
policyRegistry.operations.register({
  ...operation,
  id: 'test.operation.policy',
  policy: {
    ...basePolicy,
    risk: 'medium',
    confirmation: 'destructive',
    cancellation: 'best-effort',
    retry: 'provider',
    batch: true,
    audit: false,
  },
})
const policyRuntime = policyRegistry.createRuntime({ runtimeId: 'policy' })
const policyPrepared = await policyRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.policy', version: 1 },
  policyOverride: {
    risk: 'low',
    confirmation: 'none',
    cancellation: 'compensatable',
    retry: 'idempotent-only',
    batch: false,
    audit: true,
    concurrency: 'queue',
    idempotency: 'none',
  } as any,
})
assert.equal(policyPrepared.policy.risk, 'medium')
assert.equal(policyPrepared.policy.confirmation, 'destructive')
assert.equal(policyPrepared.policy.cancellation, 'best-effort')
assert.equal(policyPrepared.policy.retry, 'idempotent-only')
assert.equal(policyPrepared.policy.batch, false)
assert.equal(policyPrepared.policy.audit, true)
assert.equal(policyPrepared.policy.concurrency, 'parallel')
assert.equal(policyPrepared.policy.idempotency, 'natural')
const noEscalationPolicy = await policyRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.policy', version: 1 },
  policyOverride: { batch: true, audit: false },
})
assert.equal(noEscalationPolicy.policy.batch, true)
assert.equal(noEscalationPolicy.policy.audit, false)
await assert.rejects(
  () => policyRuntime.prepareOperation({
    version: 1,
    operation: { capabilityId: 'test.operation.policy', version: 1 },
    policyOverride: { batch: 'yes' } as any,
  }),
  (error: any) => error?.code === 'operation.policy_invalid',
)
await assert.rejects(
  () => policyRuntime.prepareOperation({
    version: 1,
    operation: { capabilityId: 'test.operation.policy', version: 1 },
    policyOverride: { audit: 'yes' } as any,
  }),
  (error: any) => error?.code === 'operation.policy_invalid',
)
await policyRuntime.dispose()

const previewRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let passedLimit: number | undefined
previewRegistry.sources.register({
  ...source,
  id: 'test.source.preview-limit',
  create: () => ({
    query(request) {
      passedLimit = request.limit
      return of({ data: Array.from({ length: 100 }, (_, index) => index) }) as any
    },
  }),
})
const preview = await previewRegistry.createRuntime({ runtimeId: 'preview' }).preview({
  binding: { version: 1, source: { capabilityId: 'test.source.preview-limit', version: 1 } },
  limit: 1,
})
assert.equal(passedLimit, 1)
assert.deepEqual(preview.data, [0])

const replayRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const upstream = new Subject<{ data: number[] }>()
replayRegistry.sources.register({
  ...source,
  id: 'test.source.replay',
  modes: ['stream'],
  create: () => ({ query: () => upstream as any }),
})
const replayRuntime = replayRegistry.createRuntime({ runtimeId: 'replay' })
const replayBinding: PersistedDataBinding = {
  version: 1,
  source: { capabilityId: 'test.source.replay', version: 1 },
}
replayRuntime.connect({ consumerId: 'first', binding: replayBinding }).events$.subscribe(() => undefined)
await wait()
upstream.next({ data: [1] })
upstream.next({ data: [2] })
upstream.next({ data: [3] })
const lateEvents: DataConnectionEvent[] = []
replayRuntime.connect({ consumerId: 'late', binding: replayBinding }).events$.subscribe(event => lateEvents.push(event))
await wait()
assert.equal(lateEvents.filter(event => event.type === 'data').length, 1)
assert.equal(lateEvents.some(event => event.type === 'status' && event.status === 'connected'), true)
assert.deepEqual((lateEvents.find(event => event.type === 'data') as any).result.data, [3])
await replayRuntime.dispose()

const finiteRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
finiteRegistry.sources.register({
  ...source,
  id: 'test.source.finite',
  create: () => ({ query: () => of({ data: [1] }) as any }),
})
const finiteEvents: DataConnectionEvent[] = []
finiteRegistry.createRuntime({ runtimeId: 'finite' }).connect({
  consumerId: 'finite',
  binding: { version: 1, source: { capabilityId: 'test.source.finite', version: 1 } },
}).events$.subscribe(event => finiteEvents.push(event))
await wait()
assert.equal(finiteEvents.some(event => event.type === 'data'), true)
assert.equal(finiteEvents.some(event => event.type === 'status' && event.status === 'completed'), true)

const unregisterRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let providerDisposeCount = 0
let upstreamDisposeCount = 0
let providerAbortCount = 0
const unregisterProvider = unregisterRegistry.registerProvider({
  id: 'unregister-provider',
  owner: { moduleId: 'test-ui', providerId: 'unregister-provider' },
  capabilityIds: ['test.source.unregister'],
  load: () => ({
    sources: [{
      ...source,
      id: 'test.source.unregister',
      modes: ['stream'],
      owner: { moduleId: 'test-ui', providerId: 'unregister-provider' },
      create: () => ({
        query(request) {
          request.signal?.addEventListener('abort', () => { providerAbortCount += 1 }, { once: true })
          return new Observable(() => () => { upstreamDisposeCount += 1 })
        },
        dispose() { providerDisposeCount += 1 },
      }),
    }],
  }),
})
await unregisterRegistry.resolveCatalog({})
const unregisterRuntime = unregisterRegistry.createRuntime({ runtimeId: 'unregister' })
const unregisterEvents: DataConnectionEvent[] = []
unregisterRuntime.connect({
  consumerId: 'unregister',
  binding: { version: 1, source: { capabilityId: 'test.source.unregister', version: 1 } },
}).events$.subscribe(event => unregisterEvents.push(event))
await wait()
unregisterProvider()
await wait()
assert.equal(unregisterEvents.some(event => event.type === 'status' && event.status === 'unavailable'), true)
assert.equal(providerAbortCount, 1)
assert.equal(upstreamDisposeCount, 1)
assert.equal(providerDisposeCount, 1)
await unregisterRuntime.dispose()

const singleFlightRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let singleFlightLoadCount = 0
let releaseSingleFlight!: () => void
const singleFlightReady = new Promise<void>(resolve => { releaseSingleFlight = resolve })
singleFlightRegistry.registerProvider({
  id: 'single-flight-provider',
  owner: { moduleId: 'test-ui', providerId: 'single-flight-provider' },
  capabilityIds: ['test.source.single-flight'],
  async load() {
    singleFlightLoadCount += 1
    await singleFlightReady
    return { sources: [{
      ...source,
      id: 'test.source.single-flight',
      owner: { moduleId: 'test-ui', providerId: 'single-flight-provider' },
    }] }
  },
})
const singleFlightA = singleFlightRegistry.resolveCatalog({})
const singleFlightB = singleFlightRegistry.resolveCatalog({})
await wait()
assert.equal(singleFlightLoadCount, 1)
releaseSingleFlight()
assert.equal((await singleFlightA).sources.length, 1)
assert.equal((await singleFlightB).sources.length, 1)

const ghostRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseGhost!: () => void
const ghostReady = new Promise<void>(resolve => { releaseGhost = resolve })
const unregisterGhost = ghostRegistry.registerProvider({
  id: 'ghost-provider',
  owner: { moduleId: 'test-ui', providerId: 'ghost-provider' },
  capabilityIds: ['test.source.ghost'],
  async load() {
    await ghostReady
    return { sources: [{
      ...source,
      id: 'test.source.ghost',
      owner: { moduleId: 'test-ui', providerId: 'ghost-provider' },
    }] }
  },
})
const ghostRuntime = ghostRegistry.createRuntime({ runtimeId: 'ghost-readiness' })
const ghostQueryOutcome = promiseOutcome(ghostRuntime.query({
  version: 1,
  source: { capabilityId: 'test.source.ghost', version: 1 },
}), 1000)
const ghostCatalog = ghostRegistry.resolveCatalog({})
await wait()
unregisterGhost()
releaseGhost()
assert.equal((await ghostCatalog).sources.length, 0)
assert.equal(await ghostQueryOutcome, 'provider.unregistered')
assert.equal((await ghostRegistry.resolveCatalog({})).sources.length, 0)
await ghostRuntime.dispose()

const lateLoadDisposeRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let lateLoadStarted = false
let releaseLateLoad!: () => void
const lateLoadReady = new Promise<void>(resolve => { releaseLateLoad = resolve })
let lateLoadDisposeCount = 0
let lateLoadResourceActive = false
const unregisterLateLoad = lateLoadDisposeRegistry.registerProvider({
  id: 'late-load-dispose-provider',
  owner: { moduleId: 'test-ui', providerId: 'late-load-dispose-provider' },
  capabilityIds: ['test.source.late-load-dispose'],
  async load() {
    lateLoadStarted = true
    await lateLoadReady
    lateLoadResourceActive = true
    return { sources: [{
      ...source,
      id: 'test.source.late-load-dispose',
      owner: { moduleId: 'test-ui', providerId: 'late-load-dispose-provider' },
    }] }
  },
  dispose() {
    lateLoadDisposeCount += 1
    lateLoadResourceActive = false
  },
})
const lateLoadCatalog = lateLoadDisposeRegistry.resolveCatalog({})
while (!lateLoadStarted) await wait()
unregisterLateLoad()
assert.equal(lateLoadDisposeCount, 1)
releaseLateLoad()
assert.equal((await lateLoadCatalog).sources.length, 0)
assert.equal(lateLoadDisposeCount, 2)
assert.equal(lateLoadResourceActive, false)

const operationUnregisterRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let unregisteredOperationDisposeCount = 0
const unregisterOperationProvider = operationUnregisterRegistry.registerProvider({
  id: 'operation-unregister-provider',
  owner: { moduleId: 'test-ui', providerId: 'operation-unregister-provider' },
  capabilityIds: ['test.operation.unregister'],
  load: () => ({
    operations: [{
      ...operation,
      id: 'test.operation.unregister',
      owner: { moduleId: 'test-ui', providerId: 'operation-unregister-provider' },
      create: () => ({
        execute: () => of({ type: 'completed' }),
        dispose() { unregisteredOperationDisposeCount += 1 },
      }),
    }],
  }),
})
await operationUnregisterRegistry.resolveCatalog({})
const operationUnregisterRuntime = operationUnregisterRegistry.createRuntime({ runtimeId: 'operation-unregister' })
const unregisterPrepared = await operationUnregisterRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.unregister', version: 1 },
})
unregisterOperationProvider()
assert.throws(
  () => operationUnregisterRuntime.executeOperation(unregisterPrepared),
  (error: any) => error?.code === 'operation.not_prepared',
)
assert.equal(unregisteredOperationDisposeCount, 1)
await operationUnregisterRuntime.dispose()

const sameIdRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let disposeA = 0
let disposeB = 0
const unregisterSameA = sameIdRegistry.registerProvider({
  id: 'same-a',
  owner: { moduleId: 'test-ui', providerId: 'same-a' },
  capabilityIds: ['test.source.same-id'],
  load: () => ({
    sources: [{
      ...source,
      id: 'test.source.same-id',
      owner: { moduleId: 'test-ui', providerId: 'same-a' },
      modes: ['stream'],
      create: () => ({ query: () => new Observable(() => () => undefined), dispose() { disposeA += 1 } }),
    }],
  }),
})
assert.throws(
  () => sameIdRegistry.registerProvider({
    id: 'same-b',
    owner: { moduleId: 'test-ui', providerId: 'same-b' },
    capabilityIds: ['test.source.same-id'],
    load: () => ({
      sources: [{
        ...source,
        id: 'test.source.same-id',
        owner: { moduleId: 'test-ui', providerId: 'same-b' },
        modes: ['stream'],
        create: () => ({ query: () => new Observable(() => () => undefined), dispose() { disposeB += 1 } }),
      }],
    }),
  }),
  (error: any) => error?.code === 'capability.id_conflict',
)
await sameIdRegistry.resolveCatalog({})
const sameRuntime = sameIdRegistry.createRuntime({ runtimeId: 'same-id' })
const sameEvents: DataConnectionEvent[] = []
sameRuntime.connect({
  consumerId: 'same-id',
  binding: { version: 1, source: { capabilityId: 'test.source.same-id', version: 1 } },
}).events$.subscribe(event => sameEvents.push(event))
await wait()
unregisterSameA()
await wait()
assert.equal(sameEvents.some(event => event.type === 'status' && event.status === 'unavailable'), true)
assert.equal(disposeA, 1)
assert.equal(disposeB, 0)
await sameRuntime.dispose()
assert.equal(disposeA, 1)

const pendingAvailabilityRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseAvailability!: () => void
const availabilityReady = new Promise<void>(resolve => { releaseAvailability = resolve })
let pendingCreateCount = 0
pendingAvailabilityRegistry.sources.register({
  ...source,
  id: 'test.source.pending-availability',
  availability: async () => {
    await availabilityReady
    return available
  },
  create: () => {
    pendingCreateCount += 1
    return { query: () => of({ data: 'late' }) as any }
  },
})
const pendingRuntime = pendingAvailabilityRegistry.createRuntime({ runtimeId: 'pending' })
const pendingQuery = pendingRuntime.query({ version: 1, source: { capabilityId: 'test.source.pending-availability', version: 1 } })
await wait()
await pendingRuntime.dispose()
releaseAvailability()
await assert.rejects(() => pendingQuery, (error: any) => error?.code === 'runtime.disposed')
assert.equal(pendingCreateCount, 0)

const pendingPrepareRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseOperationCreate!: () => void
const operationCreateReady = new Promise<void>(resolve => { releaseOperationCreate = resolve })
let pendingOperationDisposeCount = 0
pendingPrepareRegistry.operations.register({
  ...operation,
  id: 'test.operation.pending-create',
  create: async () => {
    await operationCreateReady
    return {
      execute: () => of({ type: 'completed' }),
      dispose() { pendingOperationDisposeCount += 1 },
    }
  },
})
const pendingPrepareRuntime = pendingPrepareRegistry.createRuntime({ runtimeId: 'pending-prepare' })
const pendingPrepare = pendingPrepareRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.pending-create', version: 1 },
})
await wait()
await pendingPrepareRuntime.dispose()
releaseOperationCreate()
await assert.rejects(() => pendingPrepare, (error: any) => error?.code === 'runtime.disposed')
assert.equal(pendingOperationDisposeCount, 1)

const neverCreateRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
neverCreateRegistry.operations.register({
  ...operation,
  id: 'test.operation.never-create',
  create: () => new Promise<any>(() => undefined),
})
const neverCreateRuntime = neverCreateRegistry.createRuntime({ runtimeId: 'never-create' })
const neverCreatePrepare = neverCreateRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.never-create', version: 1 },
})
await wait()
await neverCreateRuntime.dispose()
assert.equal(await promiseOutcome(neverCreatePrepare), 'runtime.disposed')

const neverPrepareRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let neverPrepareDispose = 0
neverPrepareRegistry.operations.register({
  ...operation,
  id: 'test.operation.never-prepare',
  create: () => ({
    prepare: () => new Promise<any>(() => undefined),
    execute: () => of({ type: 'completed' }) as any,
    dispose() { neverPrepareDispose += 1 },
  }),
})
const neverPrepareRuntime = neverPrepareRegistry.createRuntime({ runtimeId: 'never-prepare' })
const neverPrepare = neverPrepareRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.never-prepare', version: 1 },
})
await wait()
await neverPrepareRuntime.dispose()
assert.equal(await promiseOutcome(neverPrepare), 'runtime.disposed')
assert.equal(neverPrepareDispose, 1)

const abortAwareQueryRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let abortAwareQueryStarted = false
abortAwareQueryRegistry.sources.register({
  ...source,
  id: 'test.source.abort-error-precedence',
  create: (_config, context) => new Promise<never>((_resolve, reject) => {
    abortAwareQueryStarted = true
    context.signal?.addEventListener('abort', () => reject(new Error('provider query aborted')), { once: true })
  }),
})
const abortAwareQueryRuntime = abortAwareQueryRegistry.createRuntime({ runtimeId: 'abort-error-precedence' })
const abortAwareQueryController = new AbortController()
const abortAwareQuery = abortAwareQueryRuntime.query({
  version: 1,
  source: { capabilityId: 'test.source.abort-error-precedence', version: 1 },
}, { signal: abortAwareQueryController.signal })
while (!abortAwareQueryStarted) await wait()
abortAwareQueryController.abort()
await assert.rejects(() => abortAwareQuery, (error: any) => error?.code === 'runtime.aborted')
await abortAwareQueryRuntime.dispose()

const abortAwarePrepareRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let abortAwarePrepareStarted = false
let abortAwarePrepareDisposeCount = 0
abortAwarePrepareRegistry.operations.register({
  ...operation,
  id: 'test.operation.abort-error-precedence',
  create: () => ({
    prepare: (_request, context) => new Promise<never>((_resolve, reject) => {
      abortAwarePrepareStarted = true
      context.signal?.addEventListener('abort', () => reject(new Error('provider prepare aborted')), { once: true })
    }),
    execute: () => of({ type: 'completed' }),
    dispose() { abortAwarePrepareDisposeCount += 1 },
  }),
})
const abortAwarePrepareRuntime = abortAwarePrepareRegistry.createRuntime({ runtimeId: 'prepare-error-precedence' })
const abortAwarePrepare = abortAwarePrepareRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.abort-error-precedence', version: 1 },
})
while (!abortAwarePrepareStarted) await wait()
await abortAwarePrepareRuntime.dispose()
await assert.rejects(() => abortAwarePrepare, (error: any) => error?.code === 'runtime.disposed')
assert.equal(abortAwarePrepareDisposeCount, 1)

const providerPendingPrepareRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let providerPendingPrepareDispose = 0
const unregisterProviderPendingPrepare = providerPendingPrepareRegistry.registerProvider({
  id: 'pending-prepare-provider',
  owner: { moduleId: 'test-ui', providerId: 'pending-prepare-provider' },
  capabilityIds: ['test.operation.provider-pending-prepare'],
  load: () => ({
    operations: [{
      ...operation,
      id: 'test.operation.provider-pending-prepare',
      owner: { moduleId: 'test-ui', providerId: 'pending-prepare-provider' },
      create: () => ({
        prepare: () => new Promise<any>(() => undefined),
        execute: () => of({ type: 'completed' }) as any,
        dispose() { providerPendingPrepareDispose += 1 },
      }),
    }],
  }),
})
await providerPendingPrepareRegistry.resolveCatalog({})
const providerPendingPrepareRuntime = providerPendingPrepareRegistry.createRuntime({ runtimeId: 'provider-pending-prepare' })
const providerPendingPrepare = providerPendingPrepareRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.provider-pending-prepare', version: 1 },
})
await wait()
unregisterProviderPendingPrepare()
assert.equal(await promiseOutcome(providerPendingPrepare), 'capability.unavailable')
assert.equal(providerPendingPrepareDispose, 1)
await providerPendingPrepareRuntime.dispose()

const concurrentPrepareRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const originalDateNow = Date.now
let executedInputs: unknown[] = []
concurrentPrepareRegistry.operations.register({
  ...operation,
  id: 'test.operation.concurrent-prepare',
  create: () => ({
    execute(prepared) {
      executedInputs.push(prepared.request.input)
      return of({ type: 'result', result: prepared.request.input }, { type: 'completed' }) as any
    },
  }),
})
Date.now = () => 123456
try {
  const concurrentPrepareRuntime = concurrentPrepareRegistry.createRuntime({ runtimeId: 'concurrent-prepare' })
  const [firstPrepared, secondPrepared] = await Promise.all([
    concurrentPrepareRuntime.prepareOperation({
      version: 1,
      operation: { capabilityId: 'test.operation.concurrent-prepare', version: 1 },
      input: { value: { kind: 'literal', value: 'first' } },
    }),
    concurrentPrepareRuntime.prepareOperation({
      version: 1,
      operation: { capabilityId: 'test.operation.concurrent-prepare', version: 1 },
      input: { value: { kind: 'literal', value: 'second' } },
    }),
  ])
  assert.notEqual(firstPrepared.id, secondPrepared.id)
  await firstValueFrom(concurrentPrepareRuntime.executeOperation(firstPrepared).events$)
  assert.deepEqual(executedInputs[0], { value: 'first' })
  await concurrentPrepareRuntime.dispose()
} finally {
  Date.now = originalDateNow
}

const defaultPreparedIdRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let defaultExecutePreparedId: string | undefined
defaultPreparedIdRegistry.operations.register({
  ...operation,
  id: 'test.operation.default-prepared-runtime-id',
  create: () => ({
    execute(prepared) {
      defaultExecutePreparedId = prepared.id
      return of({ type: 'completed' }) as any
    },
  }),
})
const defaultPreparedIdRuntime = defaultPreparedIdRegistry.createRuntime({ runtimeId: 'default-prepared-runtime-id' })
const defaultPrepared = await defaultPreparedIdRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.default-prepared-runtime-id', version: 1 },
})
assert.equal((defaultPrepared.diagnostics as any)?.providerPreparedId, undefined)
await firstValueFrom(defaultPreparedIdRuntime.executeOperation(defaultPrepared).events$)
await wait()
assert.equal(defaultExecutePreparedId, defaultPrepared.id)
await defaultPreparedIdRuntime.dispose()

const providerPreparedIdRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const providerPreparedInputs: unknown[] = []
const providerPreparedExecuteIds: string[] = []
providerPreparedIdRegistry.operations.register({
  ...operation,
  id: 'test.operation.provider-same-prepared-id',
  create: () => ({
    prepare: async request => ({
      id: 'provider-fixed-id',
      capabilityId: 'test.operation.provider-same-prepared-id',
      request,
      policy: basePolicy,
    }),
    execute(prepared) {
      providerPreparedExecuteIds.push(prepared.id)
      providerPreparedInputs.push(prepared.request.input)
      return of({ type: 'result', result: prepared.request.input }, { type: 'completed' }) as any
    },
  }),
})
const providerPreparedRuntime = providerPreparedIdRegistry.createRuntime({ runtimeId: 'provider-same-prepared-id' })
const [providerPreparedFirst, providerPreparedSecond] = await Promise.all([
  providerPreparedRuntime.prepareOperation({
    version: 1,
    operation: { capabilityId: 'test.operation.provider-same-prepared-id', version: 1 },
    input: { value: { kind: 'literal', value: 'provider-first' } },
  }),
  providerPreparedRuntime.prepareOperation({
    version: 1,
    operation: { capabilityId: 'test.operation.provider-same-prepared-id', version: 1 },
    input: { value: { kind: 'literal', value: 'provider-second' } },
  }),
])
assert.notEqual(providerPreparedFirst.id, providerPreparedSecond.id)
assert.equal((providerPreparedFirst.diagnostics as any).providerPreparedId, 'provider-fixed-id')
await firstValueFrom(providerPreparedRuntime.executeOperation(providerPreparedFirst).events$)
await firstValueFrom(providerPreparedRuntime.executeOperation(providerPreparedSecond).events$)
await wait()
assert.deepEqual(providerPreparedInputs, [{ value: 'provider-first' }, { value: 'provider-second' }])
assert.deepEqual(providerPreparedExecuteIds, ['provider-fixed-id', 'provider-fixed-id'])
assert.throws(() => providerPreparedRuntime.confirmOperation(providerPreparedFirst.id, { method: 'ui' }), (error: any) => error?.code === 'operation.not_prepared')
await providerPreparedRuntime.dispose()

const preparedSweepRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let preparedSweepDispose = 0
preparedSweepRegistry.operations.register({
  ...operation,
  id: 'test.operation.prepared-sweep',
  create: () => ({
    execute(prepared) {
      return of({ type: 'result', result: prepared.request.input }, { type: 'completed' }) as any
    },
    dispose() { preparedSweepDispose += 1 },
  }),
})
const preparedSweepRuntime = preparedSweepRegistry.createRuntime({ runtimeId: 'prepared-sweep' })
const preparedSweepHandles: PreparedOperation[] = []
for (let index = 0; index < 105; index += 1) {
  preparedSweepHandles.push(await preparedSweepRuntime.prepareOperation({
    version: 1,
    operation: { capabilityId: 'test.operation.prepared-sweep', version: 1 },
    input: { index: { kind: 'literal', value: index } },
  }))
}
assert.equal(preparedSweepDispose, 5)
assert.throws(() => preparedSweepRuntime.confirmOperation(preparedSweepHandles[0].id, { method: 'ui' }), (error: any) => error?.code === 'operation.not_prepared')
await firstValueFrom(preparedSweepRuntime.executeOperation(preparedSweepHandles[104]).events$)
await wait()
assert.equal(preparedSweepDispose, 6)
await preparedSweepRuntime.dispose()

const activeSweepRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const activeSweepEvents = new Subject<OperationEvent>()
const activeSweepDisposed = new Set<number>()
let activeSweepInstance = 0
activeSweepRegistry.operations.register({
  ...operation,
  id: 'test.operation.active-sweep',
  policy: { ...basePolicy, cancellation: 'unsupported' },
  create: () => {
    const instance = activeSweepInstance++
    return {
      execute: () => instance === 0 ? activeSweepEvents : of({ type: 'completed' }),
      dispose: () => { activeSweepDisposed.add(instance) },
    }
  },
})
const activeSweepRuntime = activeSweepRegistry.createRuntime({ runtimeId: 'active-sweep' })
const activeSweepPrepared = await activeSweepRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.active-sweep', version: 1 },
})
const activeSweepExecution = activeSweepRuntime.executeOperation(activeSweepPrepared)
const activeSweepReceived: string[] = []
activeSweepExecution.events$.subscribe(event => activeSweepReceived.push(event.type))
await wait()
const actualDateNow = Date.now
const activeSweepStartedAt = actualDateNow()
Date.now = () => activeSweepStartedAt + 6 * 60 * 1000
try {
  for (let index = 0; index < 105; index += 1) {
    await activeSweepRuntime.prepareOperation({
      version: 1,
      operation: { capabilityId: 'test.operation.active-sweep', version: 1 },
      input: { index: { kind: 'literal', value: index } },
    })
  }
} finally {
  Date.now = actualDateNow
}
assert.equal(activeSweepDisposed.has(0), false)
activeSweepEvents.next({ type: 'result', result: 'long-running-result' })
activeSweepEvents.next({ type: 'completed' })
activeSweepEvents.complete()
await wait()
assert.deepEqual(activeSweepReceived, ['result', 'completed'])
assert.equal(activeSweepDisposed.has(0), true)
await activeSweepRuntime.dispose()

const operationContextRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let operationCreateRuntimeSignalSeen = false
let operationCreateFlatSignalSeen = false
let operationPrepareRuntimeSignalSeen = false
let operationExecuteRuntimeSignalSeen = false
operationContextRegistry.operations.register({
  ...operation,
  id: 'test.operation.context-signal',
  create: (_config, context: any) => {
    operationCreateRuntimeSignalSeen = !!context.runtime?.signal
    operationCreateFlatSignalSeen = !!context.signal
    return {
      prepare: async (_request, prepareContext: any) => {
        operationPrepareRuntimeSignalSeen = !!prepareContext.runtime?.signal
        return { id: 'operation-context-provider-id', capabilityId: 'test.operation.context-signal', request: _request, policy: basePolicy }
      },
      execute(_prepared, executeContext: any) {
        operationExecuteRuntimeSignalSeen = !!executeContext.runtime
        return of({ type: 'completed' }) as any
      },
    }
  },
})
const operationContextRuntime = operationContextRegistry.createRuntime({ runtimeId: 'operation-context-signal' })
const operationContextPrepared = await operationContextRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.context-signal', version: 1 },
})
await firstValueFrom(operationContextRuntime.executeOperation(operationContextPrepared).events$)
assert.equal(operationCreateRuntimeSignalSeen, true)
assert.equal(operationCreateFlatSignalSeen, true)
assert.equal(operationPrepareRuntimeSignalSeen, true)
assert.equal(operationExecuteRuntimeSignalSeen, true)
await operationContextRuntime.dispose()

const connectingRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
connectingRegistry.sources.register({
  ...source,
  id: 'test.source.connecting-visible',
  modes: ['stream'],
  create: () => ({ query: () => new Observable(() => () => undefined) }),
})
const connectingEvents: DataConnectionEvent[] = []
connectingRegistry.createRuntime({ runtimeId: 'connecting' }).connect({
  consumerId: 'connecting',
  binding: { version: 1, source: { capabilityId: 'test.source.connecting-visible', version: 1 } },
}).events$.subscribe(event => connectingEvents.push(event))
await wait()
assert.equal(connectingEvents.some(event => event.type === 'status' && event.status === 'connecting'), true)

const queryCancelRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let queryCancelTeardown = 0
let queryCancelDispose = 0
queryCancelRegistry.sources.register({
  ...source,
  id: 'test.source.query-cancel',
  create: () => ({
    query: () => new Observable(() => () => { queryCancelTeardown += 1 }) as any,
    dispose() { queryCancelDispose += 1 },
  }),
})
const queryCancelRuntime = queryCancelRegistry.createRuntime({ runtimeId: 'query-cancel' })
const queryCancel = queryCancelRuntime.query({ version: 1, source: { capabilityId: 'test.source.query-cancel', version: 1 } })
await wait()
await queryCancelRuntime.dispose()
await assert.rejects(() => queryCancel, (error: any) => error?.code === 'runtime.disposed')
assert.equal(queryCancelTeardown, 1)
assert.equal(queryCancelDispose, 1)

const disposeErrorRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
disposeErrorRegistry.sources.register({
  ...source,
  id: 'test.source.dispose-error',
  create: () => ({
    query: () => new Observable(() => () => undefined) as any,
    dispose() { throw new Error('dispose failed') },
  }),
})
const originalWarn = console.warn
const disposeWarnings: unknown[] = []
console.warn = (...args: unknown[]) => { disposeWarnings.push(args) }
try {
  const disposeErrorRuntime = disposeErrorRegistry.createRuntime({ runtimeId: 'dispose-error' })
  const disposeErrorQuery = disposeErrorRuntime.query({ version: 1, source: { capabilityId: 'test.source.dispose-error', version: 1 } })
  await wait()
  await disposeErrorRuntime.dispose()
  await assert.rejects(() => disposeErrorQuery, (error: any) => error?.code === 'runtime.disposed')
} finally {
  console.warn = originalWarn
}
assert.equal(disposeWarnings.length, 1)

const queryLateCreateRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseQueryLateCreate!: () => void
const queryLateCreateReady = new Promise<void>(resolve => { releaseQueryLateCreate = resolve })
let queryLateCreateDispose = 0
queryLateCreateRegistry.sources.register({
  ...source,
  id: 'test.source.query-late-create',
  create: async () => {
    await queryLateCreateReady
    return {
      query: () => of({ data: 'late' }) as any,
      dispose() { queryLateCreateDispose += 1 },
    }
  },
})
const queryLateCreateRuntime = queryLateCreateRegistry.createRuntime({ runtimeId: 'query-late-create' })
const queryLateCreate = queryLateCreateRuntime.query({
  version: 1,
  source: { capabilityId: 'test.source.query-late-create', version: 1 },
})
await wait()
await queryLateCreateRuntime.dispose()
await assert.rejects(() => queryLateCreate, (error: any) => error?.code === 'runtime.disposed')
releaseQueryLateCreate()
await wait()
assert.equal(queryLateCreateDispose, 1)

const createContextRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let dataSourceRuntimeSignalSeen = false
let dataSourceFlatSignalSeen = false
let dataSourceRuntimeAbortCount = 0
createContextRegistry.sources.register({
  ...source,
  id: 'test.source.create-context-signal',
  create: (_config, context: any) => {
    dataSourceRuntimeSignalSeen = !!context.runtime?.signal
    dataSourceFlatSignalSeen = !!context.signal
    context.runtime?.signal?.addEventListener('abort', () => { dataSourceRuntimeAbortCount += 1 }, { once: true })
    return { query: () => new Observable(() => () => undefined) as any }
  },
})
const createContextRuntime = createContextRegistry.createRuntime({ runtimeId: 'create-context-signal' })
const createContextQuery = createContextRuntime.query({ version: 1, source: { capabilityId: 'test.source.create-context-signal', version: 1 } })
await wait()
await createContextRuntime.dispose()
await assert.rejects(() => createContextQuery, (error: any) => error?.code === 'runtime.disposed')
assert.equal(dataSourceRuntimeSignalSeen, true)
assert.equal(dataSourceFlatSignalSeen, true)
assert.equal(dataSourceRuntimeAbortCount, 1)

const preAbortRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let preAbortCreateCount = 0
preAbortRegistry.sources.register({
  ...source,
  id: 'test.source.pre-abort',
  create: () => {
    preAbortCreateCount += 1
    return { query: () => of({ data: 'aborted' }) as any }
  },
})
const preAbort = new AbortController()
preAbort.abort()
await assert.rejects(
  () => preAbortRegistry.createRuntime({ runtimeId: 'pre-abort' }).query({
    version: 1,
    source: { capabilityId: 'test.source.pre-abort', version: 1 },
  }, { signal: preAbort.signal }),
  (error: any) => error?.code === 'runtime.aborted',
)
assert.equal(preAbortCreateCount, 0)

const providerGapRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseProviderAvailability!: () => void
const providerAvailabilityReady = new Promise<void>(resolve => { releaseProviderAvailability = resolve })
let providerGapCreateCount = 0
const unregisterProviderGap = providerGapRegistry.registerProvider({
  id: 'provider-gap',
  owner: { moduleId: 'test-ui', providerId: 'provider-gap' },
  capabilityIds: ['test.source.provider-gap'],
  load: () => ({
    sources: [{
      ...source,
      id: 'test.source.provider-gap',
      owner: { moduleId: 'test-ui', providerId: 'provider-gap' },
      availability: async (_context, phase) => {
        if (phase === 'execute') await providerAvailabilityReady
        return available
      },
      create: () => {
        providerGapCreateCount += 1
        return { query: () => of({ data: 'gap' }) as any }
      },
    }],
  }),
})
await providerGapRegistry.resolveCatalog({})
const providerGapQuery = providerGapRegistry.createRuntime({ runtimeId: 'provider-gap' }).query({
  version: 1,
  source: { capabilityId: 'test.source.provider-gap', version: 1 },
})
await wait()
unregisterProviderGap()
releaseProviderAvailability()
await assert.rejects(() => providerGapQuery, (error: any) => ['provider.unregistered', 'capability.unavailable'].includes(error?.code))
assert.equal(providerGapCreateCount, 0)

const executeGapRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseExecuteAvailability!: () => void
const executeAvailabilityReady = new Promise<void>(resolve => { releaseExecuteAvailability = resolve })
let executeGapDispose = 0
let executeGapDispatched = 0
const unregisterExecuteGap = executeGapRegistry.registerProvider({
  id: 'execute-gap',
  owner: { moduleId: 'test-ui', providerId: 'execute-gap' },
  capabilityIds: ['test.operation.execute-gap'],
  load: () => ({
    operations: [{
      ...operation,
      id: 'test.operation.execute-gap',
      owner: { moduleId: 'test-ui', providerId: 'execute-gap' },
      availability: async (_context, phase) => {
        if (phase === 'execute') await executeAvailabilityReady
        return available
      },
      create: () => ({
        execute: () => {
          executeGapDispatched += 1
          return of({ type: 'completed' })
        },
        dispose() { executeGapDispose += 1 },
      }),
    }],
  }),
})
await executeGapRegistry.resolveCatalog({})
const executeGapRuntime = executeGapRegistry.createRuntime({ runtimeId: 'execute-gap' })
const executeGapPrepared = await executeGapRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.execute-gap', version: 1 },
})
const executeGapErrors: unknown[] = []
executeGapRuntime.executeOperation(executeGapPrepared).events$.subscribe({ error: error => executeGapErrors.push(error) })
await wait()
unregisterExecuteGap()
releaseExecuteAvailability()
await wait()
assert.equal(executeGapDispatched, 0)
assert.equal(executeGapDispose, 1)
assert.equal((executeGapErrors[0] as any)?.code, 'capability.unavailable')
await executeGapRuntime.dispose()

const operationRemountRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseOperationRemount!: () => void
const operationRemountReady = new Promise<void>(resolve => { releaseOperationRemount = resolve })
let operationRemountDispatched = 0
let operationRemountDisposed = 0
operationRemountRegistry.operations.register({
  ...operation,
  id: 'test.operation.remount',
  availability: async (_context, phase) => {
    if (phase === 'execute') await operationRemountReady
    return available
  },
  create: () => ({
    execute: () => {
      operationRemountDispatched += 1
      return of({ type: 'completed' })
    },
    dispose() { operationRemountDisposed += 1 },
  }),
})
const operationRemountRuntime = operationRemountRegistry.createRuntime({ runtimeId: 'operation-remount' })
const operationRemountPrepared = await operationRemountRuntime.prepareOperation({
  version: 1,
  operation: { capabilityId: 'test.operation.remount', version: 1 },
})
const operationRemountErrors: unknown[] = []
operationRemountRuntime.executeOperation(operationRemountPrepared).events$.subscribe({ error: error => operationRemountErrors.push(error) })
await wait()
const unregisterOperationRemountOverride = operationRemountRegistry.operations.register({
  ...operation,
  id: 'test.operation.remount',
  create: () => ({ execute: () => of({ type: 'completed' }) }),
}, { override: true })
await wait()
unregisterOperationRemountOverride()
releaseOperationRemount()
await wait()
assert.equal(operationRemountDispatched, 0)
assert.equal(operationRemountDisposed, 1)
assert.equal((operationRemountErrors[0] as any)?.code, 'capability.unavailable')
await operationRemountRuntime.dispose()

const versionRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
versionRegistry.sources.register({ ...source, id: 'test.source.version', version: 2 })
versionRegistry.operations.register({ ...operation, id: 'test.operation.version', version: 2 })
await assert.rejects(
  () => versionRegistry.createRuntime({ runtimeId: 'version-source' }).query({
    version: 1,
    source: { capabilityId: 'test.source.version', version: 1 },
  }),
  (error: any) => error?.code === 'capability.version_mismatch',
)
await assert.rejects(
  () => versionRegistry.createRuntime({ runtimeId: 'version-operation' }).prepareOperation({
    version: 1,
    operation: { capabilityId: 'test.operation.version', version: 1 },
  }),
  (error: any) => error?.code === 'capability.version_mismatch',
)
await assert.rejects(
  () => versionRegistry.createRuntime({ runtimeId: 'operation-binding-version' }).prepareOperation({
    version: 2,
    operation: { capabilityId: 'test.operation.version', version: 2 },
  } as any),
  (error: any) => error?.code === 'operation_binding.version_unsupported',
)

const directRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let directDispose = 0
const unregisterDirect = directRegistry.sources.register({
  ...source,
  id: 'test.source.direct-unregister',
  modes: ['stream'],
  create: () => ({
    query: () => new Observable(() => () => undefined),
    dispose() { directDispose += 1 },
  }),
})
const directEvents: DataConnectionEvent[] = []
const directRuntime = directRegistry.createRuntime({ runtimeId: 'direct-unregister' })
directRuntime.connect({
  consumerId: 'direct-unregister',
  binding: { version: 1, source: { capabilityId: 'test.source.direct-unregister', version: 1 } },
}).events$.subscribe(event => directEvents.push(event))
await wait()
unregisterDirect()
await wait()
assert.equal(directEvents.some(event => event.type === 'status' && event.status === 'unavailable'), true)
assert.equal(directDispose, 1)
await directRuntime.dispose()

const directOverrideRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const directBase = { ...source, id: 'test.source.direct-override', name: 'Direct Base' }
const directOverride = { ...source, id: 'test.source.direct-override', name: 'Direct Override' }
directOverrideRegistry.sources.register(directBase)
assert.throws(
  () => directOverrideRegistry.sources.register(directOverride),
  (error: any) => error?.code === 'capability.id_conflict',
)
const unregisterDirectOverride = directOverrideRegistry.sources.register(directOverride, { override: true })
assert.equal(directOverrideRegistry.sources.get('test.source.direct-override')?.name, 'Direct Override')
unregisterDirectOverride()
assert.equal(directOverrideRegistry.sources.get('test.source.direct-override')?.name, 'Direct Base')

const directStackRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
const directStackA = { ...source, id: 'test.source.direct-stack', name: 'Direct Stack A' }
const directStackB = { ...source, id: 'test.source.direct-stack', name: 'Direct Stack B' }
const directStackC = { ...source, id: 'test.source.direct-stack', name: 'Direct Stack C' }
directStackRegistry.sources.register(directStackA)
const unregisterDirectStackB = directStackRegistry.sources.register(directStackB, { override: true })
directStackRegistry.sources.register(directStackC, { override: true })
unregisterDirectStackB()
assert.equal(directStackRegistry.sources.get('test.source.direct-stack')?.name, 'Direct Stack C')
directStackRegistry.sources.clear()
assert.equal(directStackRegistry.sources.get('test.source.direct-stack'), undefined)

const providerQueryRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let providerQueryDispose = 0
let providerQueryTeardown = 0
const unregisterProviderQuery = providerQueryRegistry.registerProvider({
  id: 'query-pending-provider',
  owner: { moduleId: 'test-ui', providerId: 'query-pending-provider' },
  capabilityIds: ['test.source.provider-query-pending'],
  load: () => ({
    sources: [{
      ...source,
      id: 'test.source.provider-query-pending',
      owner: { moduleId: 'test-ui', providerId: 'query-pending-provider' },
      create: () => ({
        query: () => new Observable(() => () => { providerQueryTeardown += 1 }) as any,
        dispose() { providerQueryDispose += 1 },
      }),
    }],
  }),
})
await providerQueryRegistry.resolveCatalog({})
const providerQuery = providerQueryRegistry.createRuntime({ runtimeId: 'provider-query-pending' }).query({
  version: 1,
  source: { capabilityId: 'test.source.provider-query-pending', version: 1 },
})
await wait()
unregisterProviderQuery()
await assert.rejects(() => providerQuery, (error: any) => error?.code === 'capability.unavailable')
assert.equal(providerQueryTeardown, 1)
assert.equal(providerQueryDispose, 1)

const catalogRaceRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseCatalogAvailability!: () => void
const catalogAvailabilityReady = new Promise<void>(resolve => { releaseCatalogAvailability = resolve })
const unregisterCatalogRace = catalogRaceRegistry.sources.register({
  ...source,
  id: 'test.source.catalog-race',
  availability: async () => {
    await catalogAvailabilityReady
    return available
  },
})
const catalogRace = catalogRaceRegistry.resolveCatalog({})
await wait()
unregisterCatalogRace()
releaseCatalogAvailability()
assert.equal((await catalogRace).sources.length, 0)

const connectLateRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseConnectCreate!: () => void
const connectCreateReady = new Promise<void>(resolve => { releaseConnectCreate = resolve })
let connectLateDispose = 0
connectLateRegistry.sources.register({
  ...source,
  id: 'test.source.connect-late-dispose',
  modes: ['stream'],
  create: async () => {
    await connectCreateReady
    return {
      query: () => new Observable(() => () => undefined),
      dispose() { connectLateDispose += 1 },
    }
  },
})
const connectLateConnection = connectLateRegistry.createRuntime({ runtimeId: 'connect-late-dispose' }).connect({
  consumerId: 'connect-late-dispose',
  binding: { version: 1, source: { capabilityId: 'test.source.connect-late-dispose', version: 1 } },
})
await wait()
connectLateConnection.unsubscribe()
releaseConnectCreate()
await wait()
assert.equal(connectLateDispose, 1)

const connectProviderDisposeRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseProviderConnectCreate!: () => void
const providerConnectCreateReady = new Promise<void>(resolve => { releaseProviderConnectCreate = resolve })
let providerConnectDispose = 0
const unregisterConnectProviderDispose = connectProviderDisposeRegistry.registerProvider({
  id: 'connect-provider-dispose-once',
  owner: { moduleId: 'test-ui', providerId: 'connect-provider-dispose-once' },
  capabilityIds: ['test.source.connect-provider-dispose-once'],
  load: () => ({
    sources: [{
      ...source,
      id: 'test.source.connect-provider-dispose-once',
      modes: ['stream'],
      owner: { moduleId: 'test-ui', providerId: 'connect-provider-dispose-once' },
      create: async () => {
        await providerConnectCreateReady
        return {
          query: () => new Observable(() => () => undefined),
          dispose() { providerConnectDispose += 1 },
        }
      },
    }],
  }),
})
await connectProviderDisposeRegistry.resolveCatalog({})
connectProviderDisposeRegistry.createRuntime({ runtimeId: 'connect-provider-dispose-once' }).connect({
  consumerId: 'connect-provider-dispose-once',
  binding: { version: 1, source: { capabilityId: 'test.source.connect-provider-dispose-once', version: 1 } },
})
await wait()
unregisterConnectProviderDispose()
releaseProviderConnectCreate()
await wait()
assert.equal(providerConnectDispose, 1)

const sharedCancelRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseSharedCreate!: () => void
const sharedCreateReady = new Promise<void>(resolve => { releaseSharedCreate = resolve })
let sharedCancelCreateCount = 0
let sharedCancelDispose = 0
sharedCancelRegistry.sources.register({
  ...source,
  id: 'test.source.shared-cancel',
  modes: ['stream'],
  create: async () => {
    sharedCancelCreateCount += 1
    await sharedCreateReady
    return {
      query: () => new Observable((subscriber) => {
        subscriber.next({ data: 'shared' })
        return () => undefined
      }) as any,
      dispose() { sharedCancelDispose += 1 },
    }
  },
})
const sharedCancelRuntime = sharedCancelRegistry.createRuntime({ runtimeId: 'shared-cancel' })
const firstSharedConnection = sharedCancelRuntime.connect({
  consumerId: 'shared-cancel-first',
  binding: { version: 1, source: { capabilityId: 'test.source.shared-cancel', version: 1 } },
})
const secondSharedEvents: DataConnectionEvent[] = []
const secondSharedConnection = sharedCancelRuntime.connect({
  consumerId: 'shared-cancel-second',
  binding: { version: 1, source: { capabilityId: 'test.source.shared-cancel', version: 1 } },
})
secondSharedConnection.events$.subscribe(event => secondSharedEvents.push(event))
await wait()
firstSharedConnection.unsubscribe()
releaseSharedCreate()
await wait()
assert.equal(sharedCancelCreateCount, 1)
assert.equal(secondSharedEvents.some(event => event.type === 'data'), true)
assert.equal(sharedCancelDispose, 0)
secondSharedConnection.unsubscribe()
assert.equal(sharedCancelDispose, 1)
await sharedCancelRuntime.dispose()

const sharedReverseCancelRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseSharedReverseCreate!: () => void
const sharedReverseCreateReady = new Promise<void>(resolve => { releaseSharedReverseCreate = resolve })
let sharedReverseCreateCount = 0
let sharedReverseDispose = 0
sharedReverseCancelRegistry.sources.register({
  ...source,
  id: 'test.source.shared-reverse-cancel',
  modes: ['stream'],
  create: async () => {
    sharedReverseCreateCount += 1
    await sharedReverseCreateReady
    return {
      query: () => new Observable((subscriber) => {
        subscriber.next({ data: 'reverse-shared' })
        return () => undefined
      }) as any,
      dispose() { sharedReverseDispose += 1 },
    }
  },
})
const sharedReverseRuntime = sharedReverseCancelRegistry.createRuntime({ runtimeId: 'shared-reverse-cancel' })
const firstSharedReverseEvents: DataConnectionEvent[] = []
const firstSharedReverse = sharedReverseRuntime.connect({
  consumerId: 'shared-reverse-first',
  binding: { version: 1, source: { capabilityId: 'test.source.shared-reverse-cancel', version: 1 } },
})
firstSharedReverse.events$.subscribe(event => firstSharedReverseEvents.push(event))
const secondSharedReverse = sharedReverseRuntime.connect({
  consumerId: 'shared-reverse-second',
  binding: { version: 1, source: { capabilityId: 'test.source.shared-reverse-cancel', version: 1 } },
})
await wait()
secondSharedReverse.unsubscribe()
releaseSharedReverseCreate()
await wait()
assert.equal(sharedReverseCreateCount, 1)
assert.equal(firstSharedReverseEvents.some(event => event.type === 'data'), true)
assert.equal(sharedReverseDispose, 0)
firstSharedReverse.unsubscribe()
assert.equal(sharedReverseDispose, 1)
await sharedReverseRuntime.dispose()

const sharedAllCancelRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
let releaseSharedAllCreate!: () => void
const sharedAllCreateReady = new Promise<void>(resolve => { releaseSharedAllCreate = resolve })
let sharedAllDispose = 0
sharedAllCancelRegistry.sources.register({
  ...source,
  id: 'test.source.shared-all-cancel',
  modes: ['stream'],
  create: async () => {
    await sharedAllCreateReady
    return {
      query: () => new Observable(() => () => undefined) as any,
      dispose() { sharedAllDispose += 1 },
    }
  },
})
const sharedAllRuntime = sharedAllCancelRegistry.createRuntime({ runtimeId: 'shared-all-cancel' })
const firstSharedAll = sharedAllRuntime.connect({
  consumerId: 'shared-all-first',
  binding: { version: 1, source: { capabilityId: 'test.source.shared-all-cancel', version: 1 } },
})
const secondSharedAll = sharedAllRuntime.connect({
  consumerId: 'shared-all-second',
  binding: { version: 1, source: { capabilityId: 'test.source.shared-all-cancel', version: 1 } },
})
await wait()
firstSharedAll.unsubscribe()
secondSharedAll.unsubscribe()
releaseSharedAllCreate()
await wait()
assert.equal(sharedAllDispose, 1)
await sharedAllRuntime.dispose()

const providerFailureRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
providerFailureRegistry.registerProvider({
  id: 'failed-provider',
  owner: { moduleId: 'test-ui', providerId: 'failed-provider' },
  capabilityIds: ['test.source.failed-provider'],
  load: () => { throw new Error('provider failed') },
})
providerFailureRegistry.registerProvider({
  id: 'healthy-provider',
  owner: { moduleId: 'test-ui', providerId: 'healthy-provider' },
  capabilityIds: ['test.source.healthy-provider'],
  load: () => ({ sources: [{
    ...source,
    id: 'test.source.healthy-provider',
    owner: { moduleId: 'test-ui', providerId: 'healthy-provider' },
  }] }),
})
const providerFailureRuntime = providerFailureRegistry.createRuntime({ runtimeId: 'provider-failure' })
assert.deepEqual((await providerFailureRuntime.query({
  version: 1,
  source: { capabilityId: 'test.source.healthy-provider', version: 1 },
})).data, { config: undefined, query: undefined })
await providerFailureRuntime.dispose()

const rollbackRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
rollbackRegistry.registerProvider({
  id: 'rollback-provider',
  owner: { moduleId: 'test-ui', providerId: 'rollback-provider' },
  capabilityIds: ['test.source.rollback'],
  load: () => ({
    sources: [
      { ...source, id: 'test.source.rollback', owner: { moduleId: 'test-ui', providerId: 'rollback-provider' } },
      { ...source, id: 'test.source.rollback', owner: { moduleId: 'test-ui', providerId: 'rollback-provider' } },
    ],
  }),
}, { override: false })
assert.equal((await rollbackRegistry.resolveCatalog({})).sources.length, 0)
assert.equal(rollbackRegistry.sources.get('test.source.rollback'), undefined)

const kindKeyRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
assert.throws(
  () => kindKeyRegistry.sources.register({ ...source, id: 'invalid-id' }),
  (error: any) => error?.code === 'capability.id_invalid',
)
assert.throws(
  () => kindKeyRegistry.sources.register({ ...source, id: 'test.source.invalid-version', version: 0 }),
  (error: any) => error?.code === 'capability.version_invalid',
)
const sameId = 'test.capability.same-id'
const unregisterSameOperation = kindKeyRegistry.operations.register({ ...operation, id: sameId })
assert.throws(
  () => kindKeyRegistry.sources.register({ ...source, id: sameId }),
  (error: any) => error?.code === 'capability.id_conflict',
)
unregisterSameOperation()
kindKeyRegistry.sources.register({ ...source, id: sameId })
assert.equal(kindKeyRegistry.sources.get(sameId)?.id, sameId)

await assert.rejects(
  () => registry.createRuntime({ runtimeId: 'plan-test' }).query({
    version: 1,
    source: { capabilityId: source.id, version: 1 },
    plan: { nodes: [{ id: 'node1', source: { capabilityId: source.id, version: 1 } }] },
  }),
  (error: any) => error?.code === 'data_source.plan.unsupported',
)
await assert.rejects(async () => {
  await registry.createRuntime({ runtimeId: 'expression-test' }).prepareOperation({
    version: 1,
    operation: { capabilityId: operation.id, version: 1 },
    input: {
      value: {
        kind: 'expression',
        language: 'cel',
        expression: 'a + b',
        inputs: {},
      },
    },
  })
}, (error: any) => error?.message === 'Expression binding is not supported yet')

// query() 传入 live: false，connect() 传入 live: true，供数据源区分单次快照与长连接流。
const liveFlags: Array<boolean | undefined> = []
const liveRegistry = new DefaultDataCapabilityRegistry({ loadModuleProviders: false })
liveRegistry.sources.register({
  id: 'test.live.flag',
  kind: 'data-source',
  version: 1,
  name: 'Live Flag Source',
  owner: { moduleId: 'test', providerId: 'test:live' },
  modes: ['snapshot', 'stream'],
  create: () => ({
    query: <T = unknown>(req: DataSourceRequest) => {
      liveFlags.push(req.live)
      return of({ data: { live: req.live } as T })
    },
  }),
})
const liveRuntime = liveRegistry.createRuntime({ runtimeId: 'live-flag-test' })
const oneShot = await liveRuntime.query<{ live?: boolean }>({
  version: 1,
  source: { capabilityId: 'test.live.flag', version: 1 },
})
assert.equal(oneShot.data.live, false)
const connectedEvents: unknown[] = []
const conn = liveRuntime.connect<{ live?: boolean }>({
  consumerId: 'consumer-live',
  binding: { version: 1, source: { capabilityId: 'test.live.flag', version: 1 } },
})
await new Promise<void>((resolve) => {
  conn.events$.subscribe({
    next: (event) => {
      if (event.type === 'data') connectedEvents.push(event.result.data)
    },
    complete: () => resolve(),
  })
})
conn.unsubscribe()
await liveRuntime.dispose()
assert.deepEqual(liveFlags, [false, true])
assert.deepEqual(connectedEvents, [{ live: true }])
