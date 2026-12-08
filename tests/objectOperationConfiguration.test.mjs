import test from 'node:test'
import assert from 'node:assert/strict'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'
const { describeObjectOperation } = createDashboardLoader()('object-capability/configuration.ts')

test('owner configuration describes only the selected operation without changing identity or other members', async () => {
  const member = { type: 'asset', providerId: 'business', kind: 'query', id: 'read' }
  const providers = [
    { providerId: 'business', metadata: { functions: [{ id: 'read', output: { type: 'unknown' } }, { id: 'other' }] } }
  ]
  const context = { object: { type: 'asset', id: 'one' }, parameters: { output: 'temperature' } }
  const registry = new Map([
    [
      'asset',
      {
        typeId: 'asset',
        fields: [],
        members: [
          {
            ref: member,
            configuration: {
              describe: async (args) => {
                assert.deepEqual(args.object, context.object)
                return { ...args.metadata, output: { type: 'double', unit: 'celsius' } }
              }
            }
          }
        ]
      }
    ]
  ])
  const result = await describeObjectOperation(providers, member, context, registry)
  assert.equal(result[0].metadata.functions[0].id, 'read')
  assert.deepEqual(result[0].metadata.functions[0].output, { type: 'double', unit: 'celsius' })
  assert.equal(result[0].metadata.functions[1], providers[0].metadata.functions[1])
  assert.equal(providers[0].metadata.functions[0].output.type, 'unknown')
  assert.equal(await describeObjectOperation(providers, member, context, new Map()), providers)
})
