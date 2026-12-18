import type { ObjectPresentation } from '../types/object-presentation'
import type { ObjectMemberRef, ObjectOperationConfigurationProps, ObjectProviderModel } from './types'
import { objectMemberPresentation } from './presentations'

/** An optional owner description refines the original member; execution still uses its original identity. */
export async function describeObjectOperation(
  providers: ObjectProviderModel[],
  member: ObjectMemberRef,
  context: Omit<ObjectOperationConfigurationProps, 'metadata'>,
  registry: Map<string, ObjectPresentation>,
  signal?: AbortSignal
): Promise<ObjectProviderModel[]> {
  const describe = objectMemberPresentation(member, registry)?.configuration?.describe
  const provider = providers.find((item) => item.providerId === member.providerId)
  const metadata = provider?.metadata.functions?.find((item) => item.id === member.id)
  if (!describe || !metadata) return providers
  const described = await describe({ ...context, metadata }, signal)
  if (!described) return providers
  return providers.map((item) =>
    item !== provider
      ? item
      : {
          ...item,
          metadata: {
            ...item.metadata,
            functions: item.metadata.functions?.map((value) => (value === metadata ? described : value))
          }
        }
  )
}
