import { useI18n } from 'vue-i18n'
import { getTypeMap } from '../components/Type/data'
import type { ThingModelContext } from './types'
import type { MetadataItem, MetadataType } from '../types'

/** 四类物模型共用的阅读摘要，不读取宿主状态或发起请求。 */
export function useReadonlyMetadata(type: () => MetadataType | undefined, context: () => Partial<ThingModelContext> = () => ({})) {
  const { t } = useI18n()

  function readonlyValue(record: MetadataItem, field: string): string {
    const value = record[field]
    switch (field) {
      case 'valueType':
      case 'output':
        return getTypeMap(t)[value?.type] || value?.type || t('ThingModelEditor.typeUnset')
      case 'inputs':
        return (Array.isArray(value) ? value : []).map((item: { name?: string; id?: string }) => item.name || item.id).filter(Boolean).join(', ') || t('ThingModelEditor.functionNoInputs')
      case 'async':
        return t(value === true ? 'ThingModelEditor.responseAsync' : value === false ? 'ThingModelEditor.responseSync' : 'ThingModelEditor.responseUnset')
      case 'expands':
        if (type() === 'events') {
          return (context().eventLevelOptions || []).find(item => item.value === value?.level)?.label || value?.level || t('ThingModelEditor.eventLevelUnset')
        }
        return context().sourceOptions?.find(option=>option.value===value?.source)?.label || value?.source || '-'
      default:
        return value === undefined || value === null || value === '' ? '-' : String(value)
    }
  }

  return { readonlyValue }
}
