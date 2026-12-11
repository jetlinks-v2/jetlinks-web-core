import type { App, Component, Plugin } from 'vue'
export { FormDesigner, FormRenderer } from './Form'
export type * from './Form/types'
export { default as SelectionSummary } from './SelectionSummary'
import TitleComponent from './TitleComponent/index.vue'
import DocumentHelp from './DocumentHelp'
export { default as MarkdownPreview } from './MarkdownPreview'
import ImageUpload from "./Upload/Image/ImageUpload.vue";
import CardBox, {
    CardStatistic,
    CardStatus,
    CardSuggestion,
    CardSummary,
    CardToggle,
} from './CardBox';
import Search from './Search'
import AMapComponent from './AMapComponent/AMap.vue'
import PathSimplifier from './AMapComponent/PathSimplifier.vue'
import { FullPage } from '@jetlinks-web-core/layout'
import ProUpload from './Upload/index.vue'
import FileUpload from './Upload/File/index.vue'
import Player from './Player/index.vue'
import BatchDropdown from './BatchDropdown/index.vue'
import ConfirmModal from './ConfirmModal/index.vue'
import CheckButton from './CheckButton/CheckButton.vue'
import CloudEmpty from './CloudEmpty/index.vue'
import SelectAMap from './SelectAMap/index.vue'
import MonacoEditor from './MonacoEditor/monacoEditor.vue'
import FormItemValue from './FormItem'
import { TimeSelect } from './Dashboard/components'
import FullCalendar from './FullCalendar/index.vue'
import Image from './Image/index.vue'
import EditDialog from './EditDialog/index.vue'
import CorePagination from './CorePagination'
import CrudTable from './CrudTable/index.vue'
import MetadataValueItem from './MetadataValueItem/index.vue'
import VirtualScroll from './VirtualScroll/index.vue'
import StreamList from './StreamList/index.vue'
import TabsCard from './TabsCard/index.vue'
import BatchImport from './BatchImport/index.vue'
import Echarts from './Echarts'
import RemoteComponent from './RemoteComponent/index.vue'
import TitleValue from './TitleComponent/TitleValue.vue'
import TermsCascader, { TermsCascaderGroup, TermsCascaderGroupItem } from './TermsCascader'
import Editable from './Editable/index.vue'
import FormItemEditable from './Editable/FormItemEditable.vue'
import InputEditable from './Editable/InputEditable.vue'
import DesignerPreview from './DesignerPreview/index.vue'
import IconLibrary from './IconLibrary/index.vue'
import ChatTextArea from './ChatTextArea/index.vue'
import Captcha from './Captcha'
import AltchaCaptcha from './AltchaCaptcha/index.vue'
import RegistryComponent from './RegisterComponents'
import { TagManagerSidebar } from './TagManagerSidebar'
import ConditionFilter from './ConditionFilter'
import AssetOwnershipCondition from './AssetOwnershipCondition'
import QuickFilterSidebar from './QuickFilterSidebar'
import Avatar from './Avatar/index.vue'
import IconBadge from './IconBadge/index.vue'
import AppTag from './AppTag/index.vue'
import AmbientCard from './AmbientCard/index.vue'
import ChipGroup from './ChipGroup/index.vue'
import CodeBlock from './CodeBlock/index.vue'
import EntityCard from './EntityCard/index.vue'
import JlConfirmDialog from './JlConfirmDialog/index.vue'
import JlDrawerShell from './JlDrawerShell/index.vue'
import KvGrid from './KvGrid/index.vue'
import MetaChip from './MetaChip/index.vue'
import OutputSchemaEditor from './OutputSchemaEditor/index.vue'
import ResponsiveGrid from './ResponsiveGrid/index.vue'
import SectionCard from './SectionCard/index.vue'
import StickyActionBar from './StickyActionBar/index.vue'
import PageRouteSkeleton from './PageRouteSkeleton/index.vue'
import PageRouteView from './PageRouteView/index.vue'
import EqualHeightColumns from './EqualHeightColumns/index.vue'
import ModelConfig from './ModelConfig/index.vue'
import ModelParameterEditor from './ModelParameterEditor/index.vue'
import MenuAssetPermissionEditor from './MenuAssetPermissionEditor/index.vue'
import StatusTag from './StatusTag/index.vue'
import DetailHeader from './DetailHeader/index.vue'
import DetailMetaItem from './DetailMetaItem'
import PageHeader from './PageHeader/index.vue'
import PageChrome from './PageChrome/index.vue'
import PageBack from './PageBack/index.vue'
import MetricCards from './MetricCards/index.vue'
import MarketplaceInstallStream from './MarketplaceInstallStream/index.vue'
import StatusPill from './StatusPill/index.vue'
import CheckboxGroup from './CheckboxGroup/index.vue'
import PageActions from './PageActions/index.vue'
import MatrixGrid from './MatrixGrid/index.vue'
import SvgIcon from './SvgIcon/index.vue'
import SegmentPanel from './SegmentPanel'
import SlantedTabs from './SlantedTabs'
import SwitchGroup from './SwitchGroup'
import SelectableListCard from './SelectableListCard'
import ContentPanel from './ContentPanel/index.vue'
import { TableActions, TableActionsItem } from './TableActions'
import BasisSection from './BasisSection/index.vue'
import AutoTree from './AutoTree'
import NavigationTree from './NavigationTree'
import ObjectNavigator from './ObjectNavigator'
import PermissionButton from './PermissionButton'

export default {
    install(app: App) {

        app.component('TitleComponent', TitleComponent)
            .component('DocumentHelp', DocumentHelp)
            .component('ImageUpload', ImageUpload)
            .component('CardBox', CardBox)
            .component('CardSuggestion', CardSuggestion)
            .component('CardSummary', CardSummary)
            .component('CardStatus', CardStatus)
            .component('CardStatistic', CardStatistic)
            .component('CardToggle', CardToggle)
            .component('ProSearch', Search)
            .component('FullPage', FullPage)
            .component('AMapComponent', AMapComponent)
            .component('PathSimplifier', PathSimplifier)
            .component('ProUpload', ProUpload)
            .component('Player', Player)
            .component('BatchDropdown', BatchDropdown)
            .component('ConfirmModal',ConfirmModal)
            .component('CheckButton',CheckButton)
            .component('CloudEmpty', CloudEmpty)
            .component('SelectAMap', SelectAMap)
          .component('MonacoEditor', MonacoEditor)
          .component(TimeSelect.name || 'TimeSelect', TimeSelect)
          .component('FullCalendar', FullCalendar)
          .component('Image', Image)
          .component('EditDialog', EditDialog)
          .component('CrudTable', CrudTable)
          .component('CorePagination', CorePagination)
          .component('MetadataValueItem', MetadataValueItem)
          .component('VirtualScroll', VirtualScroll)
          .component('StreamList', StreamList)
          .component('TabsCard', TabsCard)
          .component('BatchImport', BatchImport)
          .component('RemoteComponent', RemoteComponent)
          .component('TitleValue', TitleValue)
          .component('TermsCascader', TermsCascader)
          .component('TermsCascaderGroup', TermsCascaderGroup)
          .component('TermsCascaderGroupItem', TermsCascaderGroupItem)
          .component('Editable', Editable)
          .component('FormItemEditable', FormItemEditable)
          .component('InputEditable', InputEditable)
          .component('DesignerPreview', DesignerPreview)
          .component('IconLibrary', IconLibrary)
          .component('ChatTextArea', ChatTextArea)
          .component('Captcha', Captcha)
          .component('AltchaCaptcha', AltchaCaptcha)
          .component('RegistryComponent', RegistryComponent)
          .component('TagManagerSidebar', TagManagerSidebar)
          .component('ConditionFilter', ConditionFilter)
          .component('AssetOwnershipCondition', AssetOwnershipCondition)
          .component('QuickFilterSidebar', QuickFilterSidebar)
          .component('Avatar', Avatar)
          .component('IconBadge', IconBadge)
          .component('AppTag', AppTag)
          .component('AmbientCard', AmbientCard)
          .component('ChipGroup', ChipGroup)
          .component('CodeBlock', CodeBlock)
          .component('EntityCard', EntityCard)
          .component('JlConfirmDialog', JlConfirmDialog)
          .component('JlDrawerShell', JlDrawerShell)
          .component('KvGrid', KvGrid)
          .component('MetaChip', MetaChip)
          .component('OutputSchemaEditor', OutputSchemaEditor)
          .component('ResponsiveGrid', ResponsiveGrid)
          .component('SectionCard', SectionCard)
          .component('StickyActionBar', StickyActionBar)
          .component('PageRouteSkeleton', PageRouteSkeleton)
          .component('PageRouteView', PageRouteView)
          .component('EqualHeightColumns', EqualHeightColumns)
          .component('ModelConfig', ModelConfig)
          .component('ModelParameterEditor', ModelParameterEditor)
          .component('MenuAssetPermissionEditor', MenuAssetPermissionEditor)
          .component('StatusTag', StatusTag)
          .component('DetailHeader', DetailHeader)
          .component('DetailMetaItem', DetailMetaItem)
          .component('PageHeader', PageHeader)
          .component('PageChrome', PageChrome)
          .component('PageBack', PageBack)
          .component('MetricCards', MetricCards)
          .component('MarketplaceInstallStream', MarketplaceInstallStream)
          .component('StatusPill', StatusPill)
          .component('CheckboxGroup', CheckboxGroup)
          .component('PageActions', PageActions)
          .component('MatrixGrid', MatrixGrid)
          .component('SvgIcon', SvgIcon)
          .component('SegmentPanel', SegmentPanel)
          .component('SlantedTabs', SlantedTabs)
          .component('SwitchGroup', SwitchGroup)
          .component('SelectableListCard', SelectableListCard)
          .component('ContentPanel', ContentPanel)
          .component('TableActions', TableActions)
          .component('TableActionsItem', TableActionsItem)
          .component('BasisSection', BasisSection)
          .component('AutoTree', AutoTree)
          .component('NavigationTree', NavigationTree)
          .component('ObjectNavigator', ObjectNavigator)
          .component('JPermissionButton', PermissionButton)

        Object.entries(FormItemValue as Record<string, Component>).forEach(([key, component]) => {
            app.component(key, component)
        })

        app.use(Echarts as unknown as Plugin)
    }
}

export {
    CorePagination,
    DocumentHelp,
    FileUpload,
    AssetOwnershipCondition,
    CardBox,
    CardStatistic,
    CardStatus,
    CardSuggestion,
    CardSummary,
    CardToggle,
    IconBadge,
    MenuAssetPermissionEditor,
    ModelParameterEditor,
    DetailHeader,
    DetailMetaItem,
    PageHeader,
    PageChrome,
    PageBack,
    MetricCards,
    MarketplaceInstallStream,
    MatrixGrid,
    StatusPill,
    SvgIcon,
    SegmentPanel,
    SlantedTabs,
    SwitchGroup,
    SelectableListCard,
    ContentPanel,
    TableActions,
    TableActionsItem,
    BasisSection
}
export { AutoTree, PermissionButton }
export { NavigationTree }
export { ObjectNavigator }
export { ObjectNavigatorContent, useObjectNavigator } from './ObjectNavigator'
export type { ObjectNavigatorInput, ObjectNavigatorPage, ObjectNavigatorSource, ObjectNavigatorResolution } from './ObjectNavigator'
export type { NavigationTreeProps, NavigationTreeOptions, NavigationTreeKey, NavigationTreeNode } from './NavigationTree'
export { InlineEditSurface } from './InlineEditSurface'
export { VirtualScroll }
export { StreamList }
export { default as VirtualTable } from './VirtualTable'
export { InlineEditForm } from './InlineEditForm'
export type { InlineEditEditorScope, InlineEditFieldDefinition, InlineEditFormLayout, InlineEditGroup, InlineEditMessages, InlineEditResult, InlineEditSubmit } from './InlineEditForm'
export type { AutoTreeProps, AutoTreeInstance } from './AutoTree'
export type { TableActionsItemProps, TableActionsItemSlotScope, TableActionsPlacement } from './TableActions'
export { default as AutoFitText } from './AutoFitText/index.vue'
export { I18nTextField, I18nTextDialog, I18nInputTrigger, I18nTextEditable, i18nText } from './I18n'
export type { I18nMessages, I18nTextMessages, I18nTextFieldProps, I18nTextDialogProps } from './I18n'
export { getSvgIcon, svgIconTypes } from './SvgIcon/icons'
export { RuntimeMetricsPanel, RuntimeMBeanOverview, ThreadViewer, JvmDiagnosticPanel, FlameGraphViewer, MBeanBrowser, TraceViewer, LogViewer, registerMBeanRenderer, createFlameGraphHtml, nanosText, nanosBetween, traceRows } from './RuntimeDiagnostics'
export { useMBeanRendererContext } from './RuntimeDiagnostics'
export { RuntimeMBeanExtensions, mbeanOverviewRenderers } from './RuntimeDiagnostics'
export type { MBeanOverviewSource, MBeanOverviewEntry } from './RuntimeDiagnostics'
export { SamplingIntervalControl } from './RuntimeDiagnostics'
export { DeviceSessionViewer } from './RuntimeDiagnostics'
export type { DeviceSessionInfo, DeviceSessionConnection, DeviceSessionDeviceOption } from './RuntimeDiagnostics'
export type { MBeanDescriptor, MBeanInvocation, MBeanRenderer, MBeanRendererContext, MBeanInvocationOutcome, MBeanQueryId, MBeanQuerySnapshot } from './RuntimeDiagnostics'
export type { SvgIconType } from './SvgIcon/icons'
export { createAssetOwnershipField, toAssetOwnershipFilterTerm, resolveAssetDimensionFilter, onAssetDimensionFiltersChange, AssetDimensionPicker } from './AssetOwnershipCondition'
export type {
    AssetOwnershipOptions, AssetOwnershipTerm, AssetOwnershipSelection, AssetOwnershipDisplay,
    AssetDimensionFilter, AssetDimensionSelector, AssetDimensionOperator, AssetDimensionOption,
    AssetAccessContext, AssetAccessRange,
} from './AssetOwnershipCondition'
export type { SegmentPanelOption, SegmentPanelValue } from './SegmentPanel'
export type { SlantedTabKey, SlantedTabOption, SlantedTabsState } from './SlantedTabs'
export type { DetailMetaKind } from './DetailMetaItem'
export type { SwitchGroupOption, SwitchGroupValue } from './SwitchGroup'
export type {
    CardBoxAction,
    CardBoxActionButtonType,
    CardBoxActionKey,
    CardBoxActionLayout,
    CardBoxActionSlotScope,
    CardAvatarData,
    CardMetaItem,
    CardStatisticData,
    CardStatisticSegment,
    CardStateData,
    CardStatusData,
    CardSuggestionData,
    CardSummaryData,
    CardTagItem,
    CardToggleData,
    CardTone,
    CardValue,
} from './CardBox'
export type {
  ModelParameterFile,
  ModelParameterLocale,
  ModelParameterOption,
  ModelParameterProperty,
  ModelParameterDefinitionSource,
  ModelParameterScene,
  ModelParameterSceneMode
} from './ModelParameterEditor/types'
export type {
    MetricCardIcon,
    MetricCardItem,
    MetricCardValue,
} from './MetricCards/types'
export type {
    MarketplaceInstallStreamRow,
    MarketplaceInstallStreamRowType,
} from './MarketplaceInstallStream/types'
export type {
    MatrixGridCellSlotScope,
    MatrixGridColumn,
    MatrixGridColumnGroup,
    MatrixGridColumnGroupLayout,
    MatrixGridRow,
    MatrixGridRowKind,
    MatrixGridRowSlotScope,
} from './MatrixGrid/types'
export * from './Process'
export { default as SelectOption } from './SelectOption/index.vue'
export { default as PanelResizeHandle } from './PanelResizeHandle/index.vue'
export { default as PanelCollapseButton } from './PanelCollapseButton/index.vue'
export type { PanelResizeDragEvent } from './PanelResizeHandle/types'
export * from './Expression'
export * from './PlatformSettings'
export { default as Splitter } from './Splitter/index.vue'
export { default as ResponsiveSplitter } from './Splitter/ResponsiveSplitter.vue'
export { default as SplitterPane } from './SplitterPane/index.vue'
export { useResponsivePanel } from './Splitter/useResponsivePanel'

export { default as ObjectTypeIcon } from './IconValue/ObjectTypeIcon.vue'
export { getObjectTypeIcon, objectTypeIcons } from './IconValue/objectTypeIcons'
export { getObjectMemberIcon } from './IconValue/objectMemberIcons'
export { RelationSelector } from './RelationSelector'
export type { RelationSelectorOptions, RelationSelectorOrigin, ObjectSpec, VariableObjectSpec, RelationSpec } from './RelationSelector'
export * from './ObjectOverview'
export * from './FeatureTour'
export { default as RuleLine } from './RuleLine/index.vue'

export { MetadataEditor, MetadataSectionEditor, MetadataFieldsEditor, MetadataTypeEditor, MetadataTypeView } from './Metadata'
export type { MetadataDocument, MetadataSection, MetadataItem, MetadataValueType, MetadataSectionContext, MetadataColumn } from './Metadata'
