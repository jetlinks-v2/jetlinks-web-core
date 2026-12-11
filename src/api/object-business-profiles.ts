import { request } from '@jetlinks-web/core'
import type { ObjectBusinessProfileSource } from '../object-capability/business-profiles'
import type { ObjectReference } from '../object-capability/types'
import type { FormValues } from '../components/Form/types'

const path = (object: ObjectReference) => `/relation/objects/${encodeURIComponent(object.type)}/${encodeURIComponent(object.id)}/profiles`
async function result<T>(operation: Promise<unknown>): Promise<T> {
  const response = await operation as { status: number; result: T; message?: string }
  if (response.status !== 200) throw Object.assign(new Error(response.message || String(response.status)), { status: response.status })
  return response.result
}

/** Default adapter for type-application fields; other domain workflows use their owning source/actions. */
export const objectBusinessProfilesApi: ObjectBusinessProfileSource = {
  list: (object, signal) => result(request.get(path(object), undefined, { signal })),
  async patch(object, profile, patch) {
    const fields = profile.typeBinding
    if (profile.providerId !== 'object-type-bindings' || !fields) throw new Error('This profile uses its original business actions')
    const saved = await result<{ revision: number; values: FormValues }>(request.patch(`${path(object)}/${encodeURIComponent(fields.businessTypeId)}`, {
      expectedRevision: fields.revision, changes: patch.customFields,
    }))
    return { revision: saved.revision, values: { customFields: saved.values } }
  },
}
