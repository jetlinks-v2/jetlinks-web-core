<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# 基础组件使用指南

[场景选型与新增条件](../README.md) · [全量清单](../../../docs/组件治理清单.md)

优先选择 Ant Design Vue 原生控件。需要项目样式、窗口渲染或统一交互时选下列控件。输入用 props，动作由 emits 或显式回调交还使用方。列表由容器分别管理加载、错误与成功空态。

点组件名查最小示例、接口和生产引用。根入口指 `@jetlinks-web-core/components`，其他路径相对此入口。全局名只在已安装宿主插件时使用。

| 组件 | 场景 | 导入位置 | 全局名 | 选择边界 | 处理 |
| --- | --- | --- | --- | --- | --- |
| [AdvancedSearch](Search/API.md#ui-advancedsearch) | 按旧列定义编辑分组条件并接收历史回调 | 根入口 | `JAdvancedSearch` | 新筛选用 ConditionFilter，旧历史接线用 ProSearch | 兼容 |
| [AIcon](Icon/API.md#ui-aicon) | 按 type 渲染 Ant 或平台字体图标 | 根入口 | `AIcon` | 受控 SVG 资源用 SvgIcon | 保留 |
| [AmbientCard](../AmbientCard/API.md#ui-ambientcard) | 用背景变体和留白承载一块静态内容 | 根入口 | `AmbientCard` | 交互实体用 EntityCard，详情分区用 SectionCard | 保留 |
| [AppTag](../AppTag/API.md#ui-apptag) | 显示应用名称标签 | 根入口 | `AppTag` | 状态用 StatusTag，计数筛选用 ChipGroup | 保留 |
| [AutoComplete](AutoComplete/API.md#ui-autocomplete) | 带搜索键和多选能力的输入补全 | 根入口 | `JAutoComplete` | 固定枚举用 a-select | 保留 |
| [AutoFitText](../AutoFitText/API.md#ui-autofittext) | 量取宽度后缩放单段文本 | 根入口 | — | 允许截断时用 Ellipsis | 保留 |
| [AutoTree](../AutoTree/API.md#ui-autotree) | 继承 Ant Tree 的节点、事件与实例能力，适配容器高度 | 根入口 | `AutoTree` | 带关键字和节点菜单的侧栏用 NavigationTree | 保留 |
| [Avatar](../Avatar/API.md#ui-avatar) | 展示短标签头像或默认槽图形 | 根入口 | `Avatar` | 人员图片优先 a-avatar，图标底座用 IconBadge | 保留 |
| [BadgeStatus](BadgeStatus/API.md#ui-badgestatus) | 把状态码按 statusNames 映射为徽点和文本 | 根入口 | `JBadgeStatus` | 纯语义色用 StatusTag，枚举的 text 和 value 分开传 | 保留 |
| [BasisSection](../BasisSection/API.md#ui-basissection) | 以标题和 extra 组织基础表单分段 | 根入口 | `BasisSection` | 需要独立卡头和操作区用 SectionCard | 保留 |
| [CardSelect](CardSelect/API.md#ui-cardselect) | 按 options 展示可选的标题和说明卡片 | 根入口 | `JCardSelect` | 图标网格用 IconCardSelect，紧凑按钮用 CheckButton | 合并 |
| [CheckButton](CheckButton/API.md#ui-checkbutton) | 紧凑单选或多选，单选再次点击可清空 | 根入口 | `JCheckButton` | 需要拦截用 GuardedCheckButton | 合并 |
| [ChipGroup](../ChipGroup/API.md#ui-chipgroup) | 按计数与标签单选一个筛选维度 | 根入口 | `ChipGroup` | 无筛选语义的分段视图用 SwitchGroup | 保留 |
| [CloudEmpty](../CloudEmpty/API.md#ui-cloudempty) | 显示列表空态，已搜索时隐藏新增入口 | 根入口 | `CloudEmpty` | 请求中用 a-spin，失败用 a-alert | 保留 |
| [CodeBlock](../CodeBlock/API.md#ui-codeblock) | 显示代码和复制动作 | 根入口 | `CodeBlock` | 编辑代码用 MonacoEditor | 保留 |
| [ConfigProvider](ConfigProvider/API.md#ui-configprovider) | 向当前应用注入语言、图标、分页与空态配置 | 根入口 | `JConfigProvider` | 局部页面通过 props 覆盖，勿重复安装应用插件 | 保留 |
| [ContentPanel](../ContentPanel/API.md#ui-contentpanel) | 提供页面内容区域、标题槽和可选填满高度 | 根入口 | `ContentPanel` | 页级返回标题用 PageHeader | 保留 |
| [CorePagination](../CorePagination/API.md#ui-corepagination) | 把独立页码、总量和未知总量模式统一到表格分页 | 根入口 | `CorePagination` | ProTable 自带分页时不要叠加 | 保留 |
| [DetailMetaItem](../DetailMetaItem/API.md#ui-detailmetaitem) | 按属性语义展示详情头的一项信息 | 根入口 | `DetailMetaItem` | 大块属性表用 KvGrid | 保留 |
| [DragModal](DragModal/API.md#ui-dragmodal) | 显示可拖动、可调尺寸的窗口 | 根入口 | `JDragModal` | 普通确认用 JlConfirmDialog | 保留 |
| [Echarts](../Echarts/API.md#ui-echarts) | 按 option 管理图表渲染、尺寸和销毁 | 根入口 | `JEcharts` | 无需图形的数字用 MetricCards | 保留 |
| [EditTable](EditTable/API.md#ui-edittable) | 用行键跟踪可编辑表格及校验 | 根入口 | `JEditTable` | 只读分页用 ProTable，多区段表单用 FormRenderer | 保留 |
| [EditTableFormItem](EditTable/API.md#ui-edittableformitem) | 在 EditTable 中定位并校验单元格 | 根入口 | `JEditTableFormItem` | 独立表单用 a-form-item | 保留 |
| [Ellipsis](Ellipsis/API.md#ui-ellipsis) | 按行截断长文本并提供完整提示 | 根入口 | `JEllipsis` | 必须全部可读的正文用普通排版，宽度自适应字号用 AutoFitText | 保留 |
| [Empty](Empty/API.md#ui-empty) | 渲染组件级空数据占位 | 根入口 | `JEmpty` | 带新增或搜索文案的列表用 CloudEmpty | 保留 |
| [EntityCard](../EntityCard/API.md#ui-entitycard) | 以插槽布置实体图标、摘要、状态和操作 | 根入口 | `EntityCard` | 固定台账语义用 CardBox | 保留 |
| [EqualHeightColumns](../EqualHeightColumns/API.md#ui-equalheightcolumns) | 组合等高主从栏、可折叠侧栏和各自工具栏 | 根入口 | `EqualHeightColumns` | 自由分割比例用 Splitter | 保留 |
| [GuardedCheckButton](../CheckButton/API.md#ui-guardedcheckbutton) | 在栅格按钮切换前执行异步校验 | 根入口 | `CheckButton` | 需要再次点击取消单选用 CheckButton 的具名导出 | 合并 |
| [IconBadge](../IconBadge/API.md#ui-iconbadge) | 呈现带底色的图标或图片标识 | 根入口 | `IconBadge` | 纯字体图标用 AIcon | 保留 |
| [IconCardSelect](../CardSelect/API.md#ui-iconcardselect) | 图标、副标题和方向可配的选择网格 | 根入口 | — | 普通选择优先 CardSelect 和 itemRender | 合并 |
| [Image](../Image/API.md#ui-image) | 展示带加载和失败处理的图片 | 根入口 | `Image` | 可提交头像用 ImageUpload | 保留 |
| [InlineEditForm](../InlineEditForm/API.md#ui-inlineeditform) | 组织分组字段、异步保存、反馈和失败恢复 | 根入口 | — | 单文本用 InputEditable | 保留 |
| [InlineEditSurface](../InlineEditSurface/API.md#ui-inlineeditsurface) | 管理行内编辑层锚点、定位和焦点 | 根入口 | — | 独立编辑流程用 EditDialog | 保留 |
| [JlConfirmDialog](../JlConfirmDialog/API.md#ui-jlconfirmdialog) | 以 open 和 confirm、cancel 控制确认状态 | 根入口 | `JlConfirmDialog` | 只有一次行操作时优先 PermissionButton.popConfirm | 保留 |
| [JlDrawerShell](../JlDrawerShell/API.md#ui-jldrawershell) | 组织带头部、滚动区和底部的抽屉 | 根入口 | `JlDrawerShell` | 短表单用 EditDialog，普通抽屉用 a-drawer | 保留 |
| [KvGrid](../KvGrid/API.md#ui-kvgrid) | 按列组织详情键值内容 | 根入口 | `KvGrid` | 需要行列交叉分组用 MatrixGrid | 保留 |
| [Markdown](Markdown/API.md#ui-markdown) | 按 source 和 markdown-it 插件处理历史正文 | 根入口 | `JMarkdown` | 新正文优先 MarkdownPreview | 兼容 |
| [MatrixGrid](../MatrixGrid/API.md#ui-matrixgrid) | 按列组和行插槽绘制对照矩阵 | 根入口 | `MatrixGrid` | 管理查询用 ProTable | 保留 |
| [MCarousel](../MCarousel/API.md#ui-mcarousel) | 轮播已有内容 | `MCarousel/index.vue` | — | 交互标签页用 SlantedTabs | 保留 |
| [MetaChip](../MetaChip/API.md#ui-metachip) | 展示一项属性和可选前缀、数值 | 根入口 | `MetaChip` | 可点击过滤用 ChipGroup | 保留 |
| [MetricCards](../MetricCards/API.md#ui-metriccards) | 展示一组带提示和图标的摘要数值 | 根入口 | `MetricCards` | 趋势与采样用 Echarts | 保留 |
| [MonacoEditor](../MonacoEditor/API.md#ui-monacoeditor) | 提供代码、JSON 编辑与格式化 | 根入口 | `MonacoEditor` | 只读代码用 CodeBlock | 保留 |
| [NavigationTree](../NavigationTree/API.md#ui-navigationtree) | 用搜索、路径保留和节点菜单组织树形侧栏 | 根入口 | `NavigationTree` | 原生树事件优先 AutoTree | 保留 |
| [PageActions](../PageActions/API.md#ui-pageactions) | 排列页头默认操作槽 | 根入口 | `PageActions` | 表格行内折叠用 TableActions | 保留 |
| [PageContainer](ProLayout/API.md#ui-pagecontainer) | 在 ProLayout 路由上下文内组织标题、面包屑和内容 | 根入口 | `JPageContainer` | 新页标题用 PageHeader，勿与宿主标题重复 | 保留 |
| [PageRouteSkeleton](../PageRouteSkeleton/API.md#ui-pagerouteskeleton) | 展示路由级内容或布局骨架 | 根入口 | `PageRouteSkeleton` | 局部文字用 SkeletonText，表单加载用 a-spin | 保留 |
| [Pagination](ProTable/API.md#ui-pagination) | 承载 ProTable 内部分页与插槽 | `base/ProTable/Pagination.vue` | — | 页面独立分页用 CorePagination | 兼容 |
| [PanelCollapseButton](../PanelCollapseButton/API.md#ui-panelcollapsebutton) | 控制分栏折叠与展开 | 根入口 | — | 整套面板用 ResponsiveSplitter | 保留 |
| [PanelResizeHandle](../PanelResizeHandle/API.md#ui-panelresizehandle) | 按尺寸限制拖动分隔条 | 根入口 | — | 常规分栏用 Splitter | 保留 |
| [ProLayout](ProLayout/API.md#ui-prolayout) | 组合菜单、页签、头部和路由上下文 | 根入口 | `JProLayout` | 业务页用 FullPage，禁止自建应用壳 | 保留 |
| [ProTable](ProTable/API.md#ui-protable) | 管理分页请求、勾选及表格与卡片切换 | 根入口 | `JProTable` | 简单静态行用 a-table，海量可视行用 VirtualTable | 保留 |
| [RadioButton](../CardSelect/API.md#ui-radiobutton) | 兼容旧区域表单的按钮单选 | `CardSelect/RadioButton.vue` | — | 新交互用 SwitchGroup | 兼容 |
| [ResponsiveGrid](../ResponsiveGrid/API.md#ui-responsivegrid) | 按容器宽度和最小列宽排布卡片 | 根入口 | `ResponsiveGrid` | 等高主从栏用 EqualHeightColumns | 保留 |
| [ResponsiveSplitter](../Splitter/API.md#ui-responsivesplitter) | 窄屏下折叠或浮出分栏内容 | 根入口 | — | 固定桌面分栏用 Splitter | 保留 |
| [ResponsiveToolbar](../ResponsiveToolbar/API.md#ui-responsivetoolbar) | 根据可用宽度收起工具栏动作 | `ResponsiveToolbar` | — | 单行表格用 TableActions | 保留 |
| [RuleLine](../RuleLine/API.md#ui-ruleline) | 排列规则标签、句子、动作和说明 | 根入口 | — | 条件数据编辑用 TermsCascader | 保留 |
| [Scrollbar](Scrollbar/API.md#ui-scrollbar) | 在受限高度内提供滚动条与定位 | 根入口 | `JScrollbar` | 长数据虚拟渲染用 VirtualScroll | 保留 |
| [SectionCard](../SectionCard/API.md#ui-sectioncard) | 展示详情分区标题、说明和操作区 | 根入口 | `SectionCard` | 需要实体卡交互用 EntityCard | 保留 |
| [SegmentPanel](../SegmentPanel/API.md#ui-segmentpanel) | 在内容面板头部用分段选择器切换内容 | 根入口 | `SegmentPanel` | 只需选择值用 SwitchGroup | 保留 |
| [SelectableListCard](../SelectableListCard/API.md#ui-selectablelistcard) | 为已有列表行提供键盘和鼠标选中反馈 | 根入口 | `SelectableListCard` | 管理选项集合用 CardSelect | 保留 |
| [SelectionSummary](../SelectionSummary/API.md#ui-selectionsummary) | 按宽度显示已选名称与剩余数量 | 根入口 | — | 输入多选用 a-select | 保留 |
| [SelectOption](../SelectOption/API.md#ui-selectoption) | 在下拉菜单展示图标、名称和说明 | 根入口 | — | 选择逻辑由 a-select 承担 | 保留 |
| [SkeletonText](../SkeletonText/API.md#ui-skeletontext) | 按文本行宽绘制加载占位 | `SkeletonText` | — | 路由骨架用 PageRouteSkeleton | 保留 |
| [SlantedTabs](../SlantedTabs/API.md#ui-slantedtabs) | 切换工作区标签并展示加载、失败、空态 | 根入口 | `SlantedTabs` | 简单页签用 a-tabs | 保留 |
| [Splitter](../Splitter/API.md#ui-splitter) | 按最小尺寸约束拖动两个面板 | 根入口 | — | 需要窄屏降级用 ResponsiveSplitter | 保留 |
| [SplitterPane](../SplitterPane/API.md#ui-splitterpane) | 组织分栏内的头、工具、滚动正文和页脚 | 根入口 | — | 通用页面块用 ContentPanel | 保留 |
| [StatusTag](../StatusTag/API.md#ui-statustag) | 用已映射的语义色和文本显示业务状态 | 根入口 | `StatusTag` | 状态码到徽点的映射用 BadgeStatus | 保留 |
| [StickyActionBar](../StickyActionBar/API.md#ui-stickyactionbar) | 固定表单底部提示和主操作 | 根入口 | `StickyActionBar` | 页头动作用 PageActions | 保留 |
| [StreamList](../StreamList/API.md#ui-streamlist) | 在虚拟列表末尾按需加载，提供重试与空态 | 根入口 | `StreamList` | 有总数的分页表格用 ProTable | 保留 |
| [SvgIcon](../SvgIcon/API.md#ui-svgicon) | 从构建时收集的 SVG 中按 type 渲染图形 | 根入口 | `SvgIcon` | 字体图标用 AIcon | 保留 |
| [SwitchGroup](../SwitchGroup/API.md#ui-switchgroup) | 以带计数的按钮组切换一个视图 | 根入口 | `SwitchGroup` | 多选用 a-checkbox-group | 保留 |
| [TableActions](../TableActions/API.md#ui-tableactions) | 保留 common 行操作，其余收进更多菜单 | 根入口 | `TableActions` | 批量操作用 BatchDropdown | 保留 |
| [TableActionsItem](../TableActions/API.md#ui-tableactionsitem) | 声明行操作是否常驻和何时收起面板 | 根入口 | `TableActionsItem` | 按钮授权用 PermissionButton | 保留 |
| [TabsCard](../TabsCard/API.md#ui-tabscard) | 在卡片内按 activeKey 切换标签 | 根入口 | `TabsCard` | 工作区导航用 SlantedTabs | 保留 |
| [Title](Title/API.md#ui-title) | 按基础主题呈现简短标题和附加内容 | 根入口 | `JTitle` | 页面导航用 PageHeader，旧版区块标题用 TitleComponent | 兼容 |
| [TitleComponent](../TitleComponent/API.md#ui-titlecomponent) | 展示带 extra 槽的项目区块标题 | 根入口 | `TitleComponent` | 有导航与操作的页头用 PageHeader | 保留 |
| [TitleValue](../TitleComponent/API.md#ui-titlevalue) | 紧凑呈现标题和值 | 根入口 | `TitleValue` | 多项属性用 KvGrid | 保留 |
| [ValueItem](ValueItem/API.md#ui-valueitem) | 按 itemType 切换基础输入和日期等控件 | 根入口 | `JValueItem` | 有物模型枚举、精度和地理位置语义用 MetadataValueItem | 保留 |
| [VirtualScroll](../VirtualScroll/API.md#ui-virtualscroll) | 按行高渲染可视列表并测量展开项 | 根入口 | `VirtualScroll` | 需要表头、列和树展开用 VirtualTable | 保留 |
| [VirtualTable](VirtualTable/API.md#ui-virtualtable) | 对受控行和树表做可视窗口渲染与展开定位 | 根入口 | `JVirtualTable` | 数据请求和页码交给 ProTable 或页面 hook | 保留 |
