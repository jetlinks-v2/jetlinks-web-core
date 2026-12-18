import { provide, reactive, type ExtractPropTypes } from 'vue'
import type { configProps } from './context'
import {
  ComponentsEnum,
  MAPConfig,
  PermissionButtonConfig,
  SearchConfig,
  FullPageConfig,
  TableConfig
} from '../utils/constants'

/** 所有配置键都在插件范围内提供，各个 Vue 应用之间不共用可变配置。 */
export function useComponentConfig(props: Readonly<ExtractPropTypes<ReturnType<typeof configProps>>>) {
  provide(ComponentsEnum.Icon, reactive(props.IconConfig || {}))
  provide(MAPConfig, reactive(props.MapConfig || {}))
  provide(SearchConfig, reactive(props.SearchConfig || {}))
  provide(PermissionButtonConfig, reactive(props.PermissionButtonConfig || {}))
  provide(FullPageConfig, reactive(props.FullPageConfig || {}))
  provide(TableConfig, reactive(props.TableConfig || {}))
}
