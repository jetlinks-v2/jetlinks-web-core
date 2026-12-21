import { concatMap, defer } from 'rxjs'
import type { CapabilityContext, DataCapabilityProvider, DataSourceDefinition, DataSourceRequest, RuntimeContext, OperationDefinition, PreparedOperation } from '../data-capability/types'
import type { VariableObjectSpec } from '../types/relation'
import { getByPath } from '../data-capability/utils'
import { objectCapabilitiesApi } from './api'
import { objectDataAccess } from './dataAccess'
import { objectCapabilityId, objectMembers, objectValueSchema, parseObjectCapabilityId, sameObjectMember } from './metadata'
import type { ObjectCreationModel, ObjectCapabilityValue, ObjectFunctionMetadata, ObjectMember, ObjectReference } from './types'
import type { AggregationQueryParam } from '../types/aggregation'

const owner = { moduleId: 'jetlinks-web-core', providerId: 'object-capabilities' }
const actionPolicy: OperationDefinition['policy'] = {
  risk: 'medium', confirmation: 'always', idempotency: 'none', cancellation: 'before-dispatch',
  retry: 'never', concurrency: 'drop-while-running',
}
interface ObjectBindingConfig { object?: VariableObjectSpec }

export async function resolveObjectTargets(config: unknown, context: CapabilityContext, signal?: AbortSignal) {
  const spec = (config as ObjectBindingConfig | undefined)?.object
  const current = context.attributes?.object as ObjectReference | undefined
  if (!spec) {
    if (!current) throw new Error('请先选择对象')
    return { objects: [current], limited: false }
  }
  let objectId = spec.objectId
  if (spec.objectSource?.source === 'fixed') objectId = spec.objectSource.value
  if (spec.objectSource?.source === 'upper') {
    const key = spec.objectSource.upperKey
    const value = (context.parameters?.[key] ?? getByPath(context.parameters, key.split('.'))) as ObjectReference | string | undefined
    objectId = typeof value === 'string' ? value : value?.id
  }
  if (!objectId) throw new Error('当前对象暂不可用')
  const result = await objectCapabilitiesApi(context).resolve({ objectType: spec.objectType, objectId, related: spec.related }, signal)
  return { ...result, objects: result.objects.map(object => current?.type === object.type && current.id === object.id
    ? { ...object, name: current.name } : object) }
}

function source(member: ObjectMember): DataSourceDefinition {
  const valueSchema = member.schema ? { ...member.schema, title: member.name } : undefined
  return {
    id: objectCapabilityId(member.ref), kind: 'data-source', version: 1, name: member.name,
    description: member.description, owner, modes: objectDataAccess(member)?.history ? ['snapshot', 'page'] : ['snapshot'], facets: { objectMember: member.ref },
    outputSchema: {
      type: 'object',
      properties: {
        values: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              object: {
                type: 'object',
                properties: { type: { type: 'string' }, id: { type: 'string' }, name: { type: 'string' } }
              },
              ...(valueSchema ? { value: valueSchema } : {})
            }
          }
        },
        limited: { type: 'boolean' },
        ...(valueSchema ? { value: valueSchema } : {})
      }
    },
    querySchema: member.ref.kind === 'query' && (member.metadata as ObjectFunctionMetadata).inputs?.length ? inputSchema(member) : undefined,
    create: config => ({
      query<T>(request: DataSourceRequest, context: RuntimeContext) {
        return defer(async () => {
          const api = objectCapabilitiesApi(context)
          const resolved = await resolveObjectTargets(config, context, request.signal)
          const values: ObjectCapabilityValue['values'] = []
          // Resolution is bounded at the original relation service. Sequential reads retain source backpressure.
          for (const object of resolved.objects) {
            if (object.type !== member.ref.type) throw new Error('所选数据不适用于当前对象')
            const actualMembers = objectMembers(object.type, await api.models(object.type, object.id, request.signal))
            const actual = actualMembers.find(value => sameObjectMember(value.ref, member.ref))
            if (!actual) throw new Error('所选数据暂不可用')
            const mode = request.query?.dataMode
            const access = objectDataAccess(actual)
            const command = mode === 'history' ? access?.history : mode === 'aggregate' ? access?.aggregate : undefined
            if (mode && (!command || !actualMembers.some(value => value.ref.providerId === actual.ref.providerId &&
              value.ref.kind === 'query' && value.ref.id === command))) throw new Error('所选数据能力暂不可用')
            const aggregation = request.query?.aggregationQuery as AggregationQueryParam | undefined
            if (mode === 'aggregate' && (!aggregation || aggregation.columns?.length !== 1 || !aggregation.columns[0] ||
              !access?.operations.some(value => value.id === aggregation.columns[0].aggregation))) throw new Error('所选统计方式暂不可用')
            const query = mode === 'aggregate' ? { ...aggregation,
              columns: aggregation!.columns.map(column => ({ ...column, column: actual.ref.id })),
              groupByTime: aggregation!.groupByTime && { ...aggregation!.groupByTime, column: access!.groupByTime!.column },
            } : { from: request.query?.from, to: request.query?.to, pageIndex: request.query?.pageIndex,
              pageSize: request.query?.pageSize, property: actual.ref.id }
            const value = mode
              ? await api.command(object, actual.ref.providerId, command!, { query }, true, request.signal)
              : member.ref.kind === 'property'
              ? (await api.properties(object, member.ref.providerId, [member.ref.id], request.signal))[0]?.value
              : await api.command(object, member.ref.providerId, member.ref.id, request.query || {}, true, request.signal)
            const metadata = mode === 'aggregate' ? { ...actual.metadata,
              valueType: access!.operations.find(operation => operation.id === aggregation!.columns[0].aggregation)!.valueType,
            } : actual.metadata
            values.push({ object, value, metadata })
          }
          return {
            data: {
              values,
              limited: resolved.limited,
              ...(!request.query?.dataMode && values.length === 1 && !resolved.limited ? { value: values[0].value } : {})
            } as T
          }
        })
      },
    }),
  }
}

function inputSchema(member: ObjectMember) {
  return { type: 'object' as const, properties: Object.fromEntries(((member.metadata as ObjectFunctionMetadata).inputs || [])
    .flatMap(input => {
      const schema = objectValueSchema(input.valueType)
      return schema ? [[input.id, { ...schema, title: input.name || input.id }]] : []
    })) }
}

function operation(member: ObjectMember, creation?: ObjectCreationModel): OperationDefinition {
  const id = objectCapabilityId(member.ref)
  return {
    id, kind: 'operation', version: 1, name: member.name, description: member.description,
    owner, action: 'invoke', inputSchema: inputSchema(member), outputSchema: { type: 'array', items: member.schema }, policy: actionPolicy,
    facets: { objectMember: member.ref },
    create: config => ({
      async prepare(request, context): Promise<PreparedOperation> {
        if (creation) {
          return { id: crypto.randomUUID(), capabilityId: id, request, policy: actionPolicy,
            summary: member.name, impacts: [member.sourceName] }
        }
        const result = await resolveObjectTargets(config, context, request.signal)
        if (result.limited || result.objects.length !== 1) throw new Error('请选择一个对象后执行')
        const object = result.objects[0]
        if (object.type !== member.ref.type) throw new Error('所选操作不适用于当前对象')
        return { id: crypto.randomUUID(), capabilityId: id, request: { ...request, config: { target: object } },
          policy: actionPolicy, summary: member.name, impacts: [object] }
      },
      execute(prepared, context) {
        const args = prepared.request.input || {}
        const api = objectCapabilitiesApi(context)
        return defer(() => creation ? api.create(creation, args, context.signal)
          : api.command((prepared.request.config as { target: ObjectReference }).target,
            member.ref.providerId, member.ref.id, args, false, context.signal)).pipe(
            // 单次命令以成功响应为完成依据。异常和取消不会产生完成事件。
            concatMap(result => [{ type: 'result' as const, result }, { type: 'completed' as const }])
          )
      },
    }),
  }
}

/** Only mounted in the selected form's local runtime, never in the instance action catalog. */
export function creationOperation(model: ObjectCreationModel, name: string) {
  const { member: ref, metadata } = model
  const member: ObjectMember = {
    ref: { type: ref.objectType, providerId: ref.providerId, kind: 'action', id: ref.memberId },
    name: metadata.name || metadata.id, description: metadata.description === metadata.id ? undefined : metadata.description,
    metadata, sourceName: name,
    schema: objectValueSchema(metadata.output)
  }
  return { member, definition: operation(member, model) }
}

/** One built-in adapter for every object type; business modules only contribute original semantics and presentations. */
export function createObjectCapabilityProvider(): DataCapabilityProvider {
  const pending = new WeakMap<CapabilityContext, Promise<ObjectMember[]>>()
  const discover = (context: CapabilityContext) => {
    if (pending.has(context)) return pending.get(context)!
    const object = context.attributes?.object as ObjectReference | undefined
    const task = object ? objectCapabilitiesApi(context).models(object.type, object.id).then(models => objectMembers(object.type, models)) : Promise.resolve([])
    pending.set(context, task)
    void task.finally(() => pending.delete(context)).catch(() => {})
    return task
  }
  const resolve = async (id: string, context: CapabilityContext) => {
    const ref = parseObjectCapabilityId(id)
    const object = context.attributes?.object as ObjectReference | undefined
    const models = await objectCapabilitiesApi(context).models(ref.type, object?.type === ref.type ? object.id : undefined)
    return objectMembers(ref.type, models).find(member => sameObjectMember(member.ref, ref))
  }
  return {
    id: owner.providerId, owner, load: () => ({}),
    dynamicSources: { namespace: 'object.read',
      async discover(context) { return { sources: (await discover(context)).filter(m => m.ref.kind !== 'action').map(source) } },
      async resolve(id, context) { const member = await resolve(id, context); return member && member.ref.kind !== 'action' ? source(member) : undefined },
    },
    dynamicOperations: { namespace: 'object.action',
      async discover(context) { return { operations: (await discover(context)).filter(m => m.ref.kind === 'action').map(member => operation(member)) } },
      async resolve(id, context) { const member = await resolve(id, context); return member?.ref.kind === 'action' ? operation(member) : undefined },
    },
  }
}
