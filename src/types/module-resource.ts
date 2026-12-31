import type { Component } from 'vue'
import type { FieldRendererDefinition } from '../field-renderers/types'
import type { EntityFormExtension } from '../entity-form/types'
import type { ObjectPageDefinition } from './object-page'
import type { ObjectPresentation } from './object-presentation'
import type { DataCapabilityProviderManifest } from '../data-capability/types'

export type ModuleResourceRecord<T = unknown> = Record<string, T>
export type KnownModuleResourceType = 'apis' | 'components' | 'hooks' | 'stores' | 'utils' | 'routes' | 'dataCapabilityProviders' | 'agentConversationProviders' | 'assetDimensionFilters' | 'assetRelationBindings' | 'objectPresentations' | 'objectPages' | 'objectRelationMaintainers' | 'fieldRenderers' | 'entityFormExtensions' | 'thirdPartyLinkPoints'
export type ModuleResourceType = KnownModuleResourceType | (string & {})

export interface ThirdPartyPointRegistration {
  code: string
  key: string
  name: () => string
}

/** The registry's portable contract does not pull application pages into field/form consumers. */
export interface ModuleResource {
  moduleId: string
  apis?: ModuleResourceRecord
  components?: ModuleResourceRecord<Component>
  hooks?: ModuleResourceRecord
  stores?: ModuleResourceRecord
  utils?: ModuleResourceRecord
  routes?: ModuleResourceRecord
  fieldRenderers?: ModuleResourceRecord<FieldRendererDefinition>
  entityFormExtensions?: ModuleResourceRecord<EntityFormExtension>
  thirdPartyLinkPoints?: ModuleResourceRecord<ThirdPartyPointRegistration>
  objectPages?: ModuleResourceRecord<ObjectPageDefinition>
  objectPresentations?: ModuleResourceRecord<ObjectPresentation>
  dataCapabilityProviders?: DataCapabilityProviderManifest
  [resourceType: string]: ModuleResourceRecord | string | undefined
}

export type GetResourceType<T extends ModuleResourceType> =
  Extract<ModuleResource[T], ModuleResourceRecord> extends never ? ModuleResourceRecord : Extract<ModuleResource[T], ModuleResourceRecord>

export interface RegisterOptions {
  override?: boolean
  allowPartialFailure?: boolean
}
