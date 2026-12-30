/// <reference types="vue/jsx" />
import type { App } from 'vue'
import AutoComplete from './AutoComplete'
import BadgeStatus from './BadgeStatus'
import CardSelect from './CardSelect'
import CheckButton from './CheckButton'
import ConfigProvider from './ConfigProvider'
import DragModal from './DragModal'
import EditTable from './EditTable'
import Ellipsis from './Ellipsis'
import EntityNameLink from './EntityNameLink'
import Empty from './Empty'
import AIcon from './Icon'
import Markdown from './Markdown'
import ProLayout from './ProLayout'
import ProTable from './ProTable'
import Scrollbar from './Scrollbar'
import Title from './Title'
import ValueItem from './ValueItem'
import VirtualTable from './VirtualTable'
import PageContainer from './ProLayout/PageContainer'
import AdvancedSearch from './Search/Advanced/index.vue'
import EditTableFormItem from './EditTable/FormItem.vue'
import { registerComponents } from '../register'

export {
  AIcon,
  AdvancedSearch,
  AutoComplete,
  BadgeStatus,
  CardSelect,
  CheckButton,
  ConfigProvider,
  DragModal,
  EditTable,
  EditTableFormItem,
  Ellipsis,
  EntityNameLink,
  Empty,
  Markdown,
  PageContainer,
  ProLayout,
  ProTable,
  Scrollbar,
  Title,
  ValueItem,
  VirtualTable
}
export type { EntityNameLinkProps } from './EntityNameLink'
export type { ProTableQueryParams, ProTableRequest, ProTableRequestContext } from './ProTable'
export type { VirtualTableProps } from './VirtualTable/Table'

// 仅注册不依赖宿主业务的通用控件。权限按钮由上层兼容入口装配。
const globals = {
  AIcon,
  JAdvancedSearch: AdvancedSearch,
  JAutoComplete: AutoComplete,
  JBadgeStatus: BadgeStatus,
  JCardSelect: CardSelect,
  JCheckButton: CheckButton,
  JConfigProvider: ConfigProvider,
  JDragModal: DragModal,
  JEditTable: EditTable,
  JEditTableFormItem: EditTableFormItem,
  JEllipsis: Ellipsis,
  JEntityNameLink: EntityNameLink,
  JEmpty: Empty,
  JMarkdown: Markdown,
  JPageContainer: PageContainer,
  JProLayout: ProLayout,
  JProTable: ProTable,
  JScrollbar: Scrollbar,
  JTitle: Title,
  JValueItem: ValueItem,
  JVirtualTable: VirtualTable
}

export function install(app: App) {
  return registerComponents(app, globals)
}

export default { install }
