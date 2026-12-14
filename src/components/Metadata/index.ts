import {defineAsyncComponent} from 'vue'
export const MetadataEditor=defineAsyncComponent(()=>import('./MetadataEditor.vue'))
export const MetadataSectionEditor=defineAsyncComponent(()=>import('./SectionEditor/index.vue'))
export const MetadataFieldsEditor=defineAsyncComponent(()=>import('./MetadataFieldsEditor.vue'))
export const MetadataTypeEditor=defineAsyncComponent(()=>import('./MetadataTypeEditor.vue'))
export const MetadataTypeView=defineAsyncComponent(()=>import('./SectionEditor/ModelDefinition.vue'))
export {default as TypeSelect} from './components/Type/index.vue'
export {default as BooleanSelect} from './components/BooleanSelect/index.vue'
export {default as EditTableFormItem} from './TableFormItem.vue'
export * from './presentation'
export * from './validation'
export type * from './types'
export type {ThingModelContext as MetadataSectionContext,ThingModelColumn as MetadataColumn} from './SectionEditor/types'

export { metadataMappingErrors } from './semanticValidation'
