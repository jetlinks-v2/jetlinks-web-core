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

/** Neutral command-backed projection; core does not import a business implementation module. */
export const objectBusinessProfilesApi: ObjectBusinessProfileSource = {
  list: (object, signal) => result(request.get(path(object), undefined, { signal })),
  async patch(object, profile, patch) {
    const saved = await result<{ revision: number; customFields: FormValues }>(request.patch(`${path(object)}/${encodeURIComponent(profile.businessTypeId)}`, {
      revision: profile.revision, customFields: patch.customFields,
    }))
    return { revision: saved.revision, values: { customFields: saved.customFields } }
  },
}
