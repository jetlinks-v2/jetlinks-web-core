// 人工核验的职责和选择边界。名称、签名、调用方及依赖另从源码解析。
export const guidance = new Map()
function choices(rows) {
  for (const line of rows.trim().split('\n')) {
    const [name, role, avoid, action = '保留', note = ''] = line.split('|')
    if (guidance.has(name)) throw new Error('重复组件说明 ' + name)
    guidance.set(name, { role, avoid, action, note })
  }
}
choices(`
AIcon|按 type 渲染 Ant 或平台字体图标|受控 SVG 资源用 SvgIcon|保留|scriptUrl 可能加载外部字库，使用宿主已配置的来源
AdvancedSearch|按旧列定义编辑分组条件并接收历史回调|新筛选用 ConditionFilter，旧历史接线用 ProSearch|兼容|useRouteQuery 可能更新路由，target 必须稳定
AutoComplete|带搜索键和多选能力的输入补全|固定枚举用 a-select
BadgeStatus|把状态码按 statusNames 映射为徽点和文本|纯语义色用 StatusTag，枚举的 text 和 value 分开传
CardSelect|按 options 展示可选的标题和说明卡片|图标网格用 IconCardSelect，紧凑按钮用 CheckButton|合并|itemRender 接收 node。单选重复点击保持选中，先 select 再 change 再 update:value
CheckButton|紧凑单选或多选，单选再次点击可清空|需要拦截用 GuardedCheckButton|合并|全局名 JCheckButton。先 update:value 再 change 再 select，清空单选返回 undefined
GuardedCheckButton|在栅格按钮切换前执行异步校验|需要再次点击取消单选用 CheckButton 的具名导出|合并|全局名 CheckButton。beforeChange 返回 false 时阻止变更，禁用不回写 options
IconCardSelect|图标、副标题和方向可配的选择网格|普通选择优先 CardSelect 和 itemRender|合并|单选 allowClear 默认关闭。select 参数依次为当前值、点击键和是否选中
ConfigProvider|向当前应用注入语言、图标、分页与空态配置|局部页面通过 props 覆盖，勿重复安装应用插件|保留|与宿主和播放器共享注入键，各 Vue 应用独立提供
DragModal|显示可拖动、可调尺寸的窗口|普通确认用 JlConfirmDialog
EditTable|用行键跟踪可编辑表格及校验|只读分页用 ProTable，多区段表单用 FormRenderer
EditTableFormItem|在 EditTable 中定位并校验单元格|独立表单用 a-form-item
Ellipsis|按行截断长文本并提供完整提示|必须全部可读的正文用普通排版，宽度自适应字号用 AutoFitText
EntityNameLink|用于表格首列与卡片可下钻主名称，悬停保持正文墨色不变并沿文案真实宽度自左向右展开下划线|普通蓝色操作或重试链接用 a-button type="link"，纯静态截断文本用 Ellipsis
Empty|渲染组件级空数据占位|带新增或搜索文案的列表用 CloudEmpty
Markdown|按 source 和 markdown-it 插件处理历史正文|新正文优先 MarkdownPreview|兼容|html 和自定义插件需调用方保证内容可信
PageContainer|在 ProLayout 路由上下文内组织标题、面包屑和内容|新页标题用 PageHeader，勿与宿主标题重复
PermissionButton|按宿主授权禁用操作并承载提示或二次确认|只做动作排列用 TableActions，不能替代后端鉴权|保留|hasPermission 缺省允许。自定义 button 插槽必须自行落实禁用，确认回调内提交
ProLayout|组合菜单、页签、头部和路由上下文|业务页用 FullPage，禁止自建应用壳
ProTable|管理分页请求、勾选及表格与卡片切换|简单静态行用 a-table，海量可视行用 VirtualTable|保留|无数据加载时默认显示 6 行或 6 张卡片骨架，skeletonRows 可调数量，skeleton=false 或已有数据时使用 Spin。pageIndex 从 0 开始。传递 signal 以取消旧请求，监听 requestError，固定 terms 与查询条件分开
Scrollbar|在受限高度内提供滚动条与定位|长数据虚拟渲染用 VirtualScroll
Title|按基础主题呈现简短标题和附加内容|页面导航用 PageHeader，旧版区块标题用 TitleComponent|兼容
ValueItem|按 itemType 切换基础输入和日期等控件|有物模型枚举、精度和地理位置语义用 MetadataValueItem
VirtualTable|对受控行和树表做可视窗口渲染与展开定位|数据请求和页码交给 ProTable 或页面 hook|保留|需要稳定 rowKey 和有界 scroll.y，virtual 的高度与实际行高匹配
AltchaCaptcha|在打开的验证会话中执行挑战和预验证|传统图形校验用 Captcha|重构|包含 Worker、请求取消和过期隔离，成功 proof 由宿主提交
AMapComponent|初始化高德地图并承载图层和错误引导|单点表单用 SelectAMap|保留|依赖运行配置及地图 SDK
DistrictSearch|按行政区编码加载高德地理边界|自有空间数据用 GeoJson
GeoJson|在地图上展示调用方的 GeoJSON 图层|行政区域查询用 DistrictSearch
PathSimplifier|播放高德路线并控制轨迹导航|单位置用 SelectAMap
AmbientCard|用背景变体和留白承载一块静态内容|交互实体用 EntityCard，详情分区用 SectionCard
AppTag|显示应用名称标签|状态用 StatusTag，计数筛选用 ChipGroup
AssetDimensionPicker|用维度选择器选择授权目标|普通枚举用 a-select
AssetOwnershipCondition|把所属组织等资产维度转换为筛选条件|一般字段用 ConditionFilter|保留|依赖资产上下文与维度注册，范围不等于写权限
AssetRelationEditor|在已声明可维护的维度中变更资产绑定|只读归属用 AssetOwnershipCondition
RelationObjectCandidates|查询绑定关系允许选择的对象|普通对象浏览用 ObjectNavigator
AutoFitText|量取宽度后缩放单段文本|允许截断时用 Ellipsis
AutoTree|继承 Ant Tree 的节点、事件与实例能力，适配容器高度|带关键字和节点菜单的侧栏用 NavigationTree
Avatar|展示短标签头像或默认槽图形|人员图片优先 a-avatar，图标底座用 IconBadge
BasisSection|以标题和 extra 组织基础表单分段|需要独立卡头和操作区用 SectionCard
BatchDropdown|按权限和勾选状态组织批量操作|单行更多菜单用 TableActions|保留|读取授权上下文，执行传入动作，页面维护选中行
BatchImport|下载模板、上传 CSV 或 XLSX 并订阅导入进度|普通文件上传用 FileUpload，导出用 downloadBlob|重构|request 返回 Observable。完成触发 save，失败可重试，卸载取消订阅
Captcha|承载拼图、点选等图形验证|挑战凭证用 AltchaCaptcha 和 useCaptchaVerify
CardBox|展示台账卡片、状态、选中和配套动作|纯槽位卡用 EntityCard，选择控件用 CardSelect
CardAvatar|在 CardBox 卡片中呈现对象头像|通用图片用 a-avatar
CardStatistic|展示统计值、图形和图例|多指标概览用 MetricCards
CardStatus|为一项对象显示头像、状态与描述|行内状态用 StatusTag
CardSuggestion|显示推荐说明和对应操作|通用详情分区用 SectionCard
CardSummary|展示对象标题、标签和补充属性|自由排版用 EntityCard
CardToggle|展示带开关的对象卡片|互斥视图切换用 SwitchGroup
ChatTextArea|组合消息输入、粘贴拖放和分片附件|普通多行文字用 a-textarea|拆分|文件与发送事件由宿主接收，领域会话保留在聊天模块
CheckboxGroup|为默认含 view 的权限项组织复选|普通多选用 a-checkbox-group|兼容|空 value 会回退 view，仅触发 change
ChipGroup|按计数与标签单选一个筛选维度|无筛选语义的分段视图用 SwitchGroup
CloudEmpty|显示列表空态，已搜索时隐藏新增入口|请求中用 a-spin，失败用 a-alert|保留|search 只接收用户已生效条件，空态操作复用原权限入口
CodeBlock|显示代码和复制动作|编辑代码用 MonacoEditor|保留|复制需浏览器剪贴板权限
ComponentLibraryCard|选择或拖拽组件库素材并预取预览|普通台账用 CardBox
ConditionFilter|维护字段驱动的筛选草稿、查询表达式和条件摘要|旧 columns 历史回放保留 ProSearch，规则配置用 TermsCascader|拆分|编辑态 terms、where 与提交 filter.terms 分离。字段解析可重试，输入防抖，路由由调用方编解码
ConditionOptionPanel|在条件中选择可搜索、可分页的选项并补齐已选名称|简单枚举优先配置字段 options
ConditionDateValueEditor|编辑单个条件日期并规范化时间值|范围条件用 ConditionDateRangeValueEditor
ConditionDateRangeValueEditor|编辑起止日期与快捷范围|一般表单用 a-range-picker
ConfirmModal|点击包裹的触发器后命令式确认|新受控对话框用 JlConfirmDialog|兼容|调用 Modal.confirm，避免同时配置 PermissionButton.popConfirm
ContentPanel|提供页面内容区域、标题槽和可选填满高度|页级返回标题用 PageHeader
CorePagination|把独立页码、总量和未知总量模式统一到表格分页|ProTable 自带分页时不要叠加|保留|current 从 1 开始，请求 pageIndex 从 0 开始
CrudTable|按约定权限后缀把列表、编辑和删除接成旧式增删改查|新页面组合 ProTable、ConditionFilter 与 EditDialog|兼容|仅沿用已有 schema 和权限模型，避免追加领域分支
Charts|渲染历史仪表盘 options 并转出副标题点击|新图表用 Echarts|兼容
DashboardTimeSelect|选择快捷时间区间并发出起止时间|单日期用 a-date-picker|保留|初始化触发 change，避免页面同时发起首轮查询
GaugeCard|兼容历史系统监控订阅与手动刷新|新诊断用 RuntimeMetricsPanel|兼容|原模板没有可见图表，勿新增引用
DashboardWidgetRenderer|按卡片定义挂载单个已发现的仪表盘组件|需要编排布局用 DashBoardCanvas
DashBoardCanvas|按目录和网格配置编排仪表盘卡片|固定单卡用 DashboardWidgetRenderer|保留|允许拖动时由宿主区分用户和项目存储键
DesignerPreview|通过模块资源注册表启动设计器预览|普通图表用 Echarts|待下沉|由 visualization-designer-ui 确认资源初始化与远程脚本后迁移
DetailIdentifier|呈现详情对象标识与补充槽|普通元信息用 DetailMetaItem
DetailHeader|承载单对象标题、返回、状态与操作|集合页用 PageHeader
DetailMetaItem|按属性语义展示详情头的一项信息|大块属性表用 KvGrid
DetailWorkspace|承载标准独立详情页的单返回、四态恢复、骨架、页签与未保存离开守卫|轻量只读侧滑查看用 JlDrawerShell|保留|统一方案 A 顶栏摘要加连续页签工作区，子页签通过 useRegisterDetailLeaveGuard 注册未保存拦截
DetailWorkspaceSkeleton|按详情页几何结构展示零跳动加载骨架|局部单行占位用 SkeletonText，工作台路由骨架用 PageRouteSkeleton|保留|可同时作为路由 routeLoadingComponent、Suspense fallback 与首屏接口加载态
DetailActionMenu|呈现详情页头部的纯白浮层溢出管理菜单与权限操作|表格行尾操作用 TableActions|保留|内置 PermissionButton 禁用保留、禁用原因提示、危险项分隔线与 popConfirm 确认
DetailTabErrorFallback|承载详情异步子页签加载失败时的错误提示与重试入口|整页加载失败用 DetailWorkspace 的 error 态|保留|与 createDetailAsyncTab 配合避免异步分包异常静默白屏
createDetailAsyncTab|包装详情异步子页签加载器并提供内置骨架与可重试错误回退|普通同步子组件直接静态导入|保留|返回异步宿主组件，重试时重建加载会话
DocumentHelp|按帮助埋点、文档或正文打开帮助浮层|纯正文用 MarkdownPreview|保留|依赖帮助注册表和当前语言，远程正文统一清洗
Echarts|按 option 管理图表渲染、尺寸和销毁|无需图形的数字用 MetricCards|保留|模板名 JEcharts。按需注册 library，处理 error 与 dispose
Editable|在单字段展示与输入之间切换并发出变更|带远程保存与失败恢复用 InlineEditForm|重构
InputEditable|编辑文本、说明和备注并支持提交|多种字段类型用 Editable
FormItemEditable|为 Editable 补充 Ant Form 标签和校验|独立文本用 InputEditable
EditDialog|用 schema 组织新增编辑弹窗并调用传入的提交函数|复杂多区表单用 JlDrawerShell 配合 FormRenderer
EntityCard|以插槽布置实体图标、摘要、状态和操作|固定台账语义用 CardBox
EqualHeightColumns|组合等高主从栏、可折叠侧栏和各自工具栏|自由分割比例用 Splitter
FeatureTour|按作用域定位页面引导步骤|静态说明用 DocumentHelp
FormDesigner|配置动态表单字段布局和预览|填写既有表单用 FormRenderer
FormRenderer|解释字段和布局并管理校验、差异与提交|简单字段用 a-form，跨模块贡献式表单用 entity-form
FormValue|按字段定义显示遮罩或只读值|编辑表单用 FormRenderer
FormItemOrg|按组织树选择部门，保留不可读的已有值|普通树用 AutoTree|合并|使用部门查询与 system/Department 新增回传
FormItemRole|按角色分组选择授权项|勾选权限动作用 CheckboxGroup|合并|角色组不可选，新增使用 system/Role
FormItemPosition|显示组织路径并选择职位|部门选择用 FormItemOrg|合并|使用职位查询与绑定职位权限
FullCalendar|维护带标签的日历和周期批量操作|只选日期用 a-date-picker|拆分|读取系统标签颜色，保存空日清除原标签，preview 仅预览
HomeView|切换设备、运维等首页视图|通用分段切换用 SwitchGroup|待下沉|首页维护方确认已保存视图键后迁移
I18nInputTrigger|打开已有字段的翻译配置|完整多语字段用 I18nTextField
I18nTextDialog|单独编辑多语言文本并确认|需要外层表单联动用 I18nTextField
I18nTextEditable|在详情中原位编辑多语言字段|普通文本用 InputEditable
I18nTextField|在表单中维护主文案与翻译集合|单语输入用 a-input
IconBadge|呈现带底色的图标或图片标识|纯字体图标用 AIcon
IconLibrary|从图标库选择图标|仅展示已有值用 IconValueView
IconValueEditor|编辑图标类型、颜色或图片值|单个字体图标选择用 IconLibrary
IconValueView|按保存的图标值解析图形和回退文本|固定 SVG 用 SvgIcon
ObjectTypeIcon|按业务对象类型选取预设图标|自由配置图标用 IconValueView
Image|展示带加载和失败处理的图片|可提交头像用 ImageUpload
InlineEditForm|组织分组字段、异步保存、反馈和失败恢复|单文本用 InputEditable
InlineEditSurface|管理行内编辑层锚点、定位和焦点|独立编辑流程用 EditDialog
JlConfirmDialog|以 open 和 confirm、cancel 控制确认状态|只有一次行操作时优先 PermissionButton.popConfirm
JlDrawerShell|组织带头部、滚动区和底部的抽屉|短表单用 EditDialog，普通抽屉用 a-drawer
KvGrid|按列组织详情键值内容|需要行列交叉分组用 MatrixGrid
MarkdownEditor|编辑 Markdown、插入模板和上传附件|只读用 MarkdownPreview|拆分|调用文件接口，宿主决定输入来源与 sanitize
MarkdownPreview|按 content 清洗并展示只读 Markdown|依赖历史插件的 source 内容保留 Markdown
MarketplaceInstallStream|显示市场资源安装步骤与输出|普通日志用 LogViewer
MarketplaceResourcePicker|按分类、标签、资源版本选择市场资源|普通卡片选择用 CardSelect|拆分|默认调用市场服务，可传入查询函数，切换时丢弃过期响应
MarketplacePickerResourceCard|呈现选择器中的资源、版本与发布说明|统一筛选和查询用 MarketplaceResourcePicker|拆分
MarketplaceTagFilterChip|切换资源市场标签筛选|通用带计数标签用 ChipGroup
MatrixGrid|按列组和行插槽绘制对照矩阵|管理查询用 ProTable
MCarousel|轮播已有内容|交互标签页用 SlantedTabs
MenuAssetPermissionEditor|在授权上下文中编辑菜单和资产范围|单个操作授权用 PermissionButton
MetaChip|展示一项属性和可选前缀、数值|可点击过滤用 ChipGroup
MetadataEditor|编辑完整物模型文档|单类型用 MetadataTypeEditor|待下沉|device-manager-ui 有深路径异步桥接，先核验其他对象、表单和注册消费者
MetadataFieldsEditor|维护物模型嵌套字段及校验|完整文档用 MetadataEditor
MetadataSectionEditor|编辑物模型属性、事件或功能分区|单项展示用 MetadataTypeView
MetadataTypeEditor|编辑单个物模型数据类型|只读定义用 MetadataTypeView
MetadataTypeView|只读呈现类型定义和约束|业务值展示用 ObjectDataView
MetadataValueItem|按元数据精度、枚举、布尔映射和类型编辑值|通用类型输入用 ValueItem
MetricCards|展示一组带提示和图标的摘要数值|趋势与采样用 Echarts
ModelConfig|组织模型文件、清单和参数配置工作区|单独参数用 ModelParameterEditor|待下沉|jetlinks-ai-ui 持有业务保存契约，保留其他部署的扩展插槽
ModelParameterEditor|编辑模型参数和推理场景|通用字段用 FormRenderer|待下沉|随模型配置对齐文件与推理契约
MonacoEditor|提供代码、JSON 编辑与格式化|只读代码用 CodeBlock
NavigationTree|用搜索、路径保留和节点菜单组织树形侧栏|原生树事件优先 AutoTree
ObjectNavigator|按对象类型与授权来源浏览、定位和选择对象|本地节点树用 NavigationTree
ObjectNavigatorContent|渲染已创建的对象导航状态|没有已有状态时用 ObjectNavigator
OutputSchemaEditor|维护结构化输出字段定义|完整物模型用 MetadataEditor
PageActions|排列页头默认操作槽|表格行内折叠用 TableActions
PageBack|以应用壳的返回策略触发导航|带标题使用 PageHeader 或 DetailHeader
PageChrome|把局部页头内容投放到宿主预留区|普通标题用 PageHeader
PageHeader|承载页面标题、说明、返回和操作|对象摘要用 DetailHeader
PageRouteSkeleton|展示路由级内容或布局骨架|局部文字用 SkeletonText，表单加载用 a-spin
PageRouteView|协调路由视图、过渡与共享加载状态|业务页用 FullPage
PanelCollapseButton|控制分栏折叠与展开|整套面板用 ResponsiveSplitter
PanelResizeHandle|按尺寸限制拖动分隔条|常规分栏用 Splitter
Player|按协议选择媒体播放器并公开播放控制|画布与仪表盘用 DashBoardCanvas|保留|视频、流和叠加绘制由播放 hooks 释放，接口由模块提供
ProcessPhrase|共用句子中可编辑、可移除的词组，保留词组与连接词的断行关系|需要单独保存字段用 InlineEditForm
ProcessEditor|按对象声明配置动作、条件分支及等待时限，确认后只更新宿主草稿|立即调用单个操作用 ObjectOperationPanel|保留|用 useProcessEditor 管理草稿，保存前先以 finishEditing 接收完整步骤，再以 validate 复核最新对象能力
QuickFilterSidebar|把分组快捷项与 ConditionFilter 条件同步|自由组合条件用 ConditionFilter|拆分
RegistryComponent|按 pageCode 与 code 合并本地注册项和插槽|远程模块加载用 RemoteComponent|保留|依赖路由、注册表和稳定 key，保留扩展顺序
RelationSelector|选择关系起点、方向和关联对象|只选对象用 ObjectNavigator
RemoteComponent|按远程模块名、组件名与超时动态加载|同一运行时插槽扩展用 RegistryComponent
ResponsiveGrid|按容器宽度和最小列宽排布卡片|等高主从栏用 EqualHeightColumns
ResponsiveToolbar|根据可用宽度收起工具栏动作|单行表格用 TableActions
RuleLine|排列规则标签、句子、动作和说明|条件数据编辑用 TermsCascader
SectionCard|展示详情分区标题、说明和操作区|需要实体卡交互用 EntityCard
SegmentPanel|在内容面板头部用分段选择器切换内容|只需选择值用 SwitchGroup
SelectableListCard|为已有列表行提供键盘和鼠标选中反馈|管理选项集合用 CardSelect
SelectAMap|在地图上选择经纬度|只展示地图用 AMapComponent
SelectionSummary|按宽度显示已选名称与剩余数量|输入多选用 a-select
SelectOption|在下拉菜单展示图标、名称和说明|选择逻辑由 a-select 承担
SkeletonText|按文本行宽绘制加载占位|路由骨架用 PageRouteSkeleton
CardGridSkeleton|按卡片网格容器断点绘制加载占位骨架|文本行占位用 SkeletonText，路由骨架用 PageRouteSkeleton|保留|overlay 覆盖模式要求外层容器提供 position: relative 与确定高度，gridColumns 需与 JProTable 对齐
SlantedTabs|切换工作区标签并展示加载、失败、空态|简单页签用 a-tabs
Splitter|按最小尺寸约束拖动两个面板|需要窄屏降级用 ResponsiveSplitter
ResponsiveSplitter|窄屏下折叠或浮出分栏内容|固定桌面分栏用 Splitter
SplitterPane|组织分栏内的头、工具、滚动正文和页脚|通用页面块用 ContentPanel
StatusPill|按草稿、审核、发布等固定生命周期显示状态|任意业务状态用 StatusTag|兼容
StatusTag|用已映射的语义色和文本显示业务状态|状态码到徽点的映射用 BadgeStatus
StickyActionBar|固定表单底部提示和主操作|页头动作用 PageActions
StreamList|在虚拟列表末尾按需加载，提供重试与空态|有总数的分页表格用 ProTable
SvgIcon|从构建时收集的 SVG 中按 type 渲染图形|字体图标用 AIcon|保留|模块仅贡献 icons 目录的资源，不加载模块实现
SwitchGroup|以带计数的按钮组切换一个视图|多选用 a-checkbox-group
TableActions|保留 common 行操作，其余收进更多菜单|批量操作用 BatchDropdown
TableActionsItem|声明行操作是否常驻和何时收起面板|按钮授权用 PermissionButton
TabsCard|在卡片内按 activeKey 切换标签|工作区导航用 SlantedTabs
TagManagerSidebar|按 client 管理标签、分类和拖拽排序|只读筛选用 QuickFilterSidebar|拆分|权限前缀和操作 client 由宿主提供
TermsCascader|编辑规则中的字段、操作符和值来源|列表查询用 ConditionFilter
TermsCascaderGroup|组合多个规则条件组|单条件用 TermsCascader
TermsCascaderGroupItem|维护一组规则条件的增删和逻辑连接|整组编辑用 TermsCascaderGroup
TitleComponent|展示带 extra 槽的项目区块标题|有导航与操作的页头用 PageHeader
TitleValue|紧凑呈现标题和值|多项属性用 KvGrid
FileUpload|管理文件列表、上传进度、移除和下载|单图裁剪用 ImageUpload
ImageUpload|选择图片并按配置裁剪或上传|通用文件用 FileUpload|合并|裁剪共用 useCropUpload，关闭后忽略迟到结果
ProUpload|兼容旧 modelValue 单图上传与裁剪|新单图用 ImageUpload，文件列表用 FileUpload|兼容
VirtualScroll|按行高渲染可视列表并测量展开项|需要表头、列和树展开用 VirtualTable
FullPage|根据祖先间距和视口提供整页可用高度|局部容器用 ContentPanel|保留|由 layout 维护尺寸监听，只让一个容器负责滚动
`)
choices(`
ProSearch|为旧 columns 搜索接入历史记录、删除和重置|新列表用 ConditionFilter，历史弹窗只复用 AdvancedSearch|重构兼容|通过 searchHistory 读写用户设置，切换 target 后按新目标访问
ArithmeticSteps|展开算术求值的逐步过程|结构化求值树用 ExpressionProcess
ExpressionProcess|展示表达式的计算节点与解释|只读数学排版用 MathExpressionView
ExpressionTrial|用样本和 evaluate 回调试算|编辑结构用 MathExpressionEditor
LatexView|静态排版已有 LaTeX 片段|需要变量引用或试算用 MathExpressionView 或 ExpressionTrial
MathExpressionEditor|编辑结构化表达式、变量和函数|只读用 MathExpressionView
MathExpressionView|按上下文展示数学表达式及代入结果|纯 LaTeX 用 LatexView
ObjectActions|展示业务对象可用动作|一般表格行用 TableActions
ObjectAssociationBrowser|浏览对象关联端点及关系记录|配置关系用 RelationSelector
ObjectCapabilityPicker|从上下文提供的能力中选择成员|选对象用 ObjectNavigator
ObjectContentGroup|按节组合对象内容和动作|单值用 ObjectContentValue
ObjectContentValue|渲染对象内容条目及其展示扩展|原始值和元数据用 ObjectDataView
ObjectDataExplorer|在对象运行时中展开数据探索|静态摘要用 ObjectReadingView
ObjectDataTools|设置数据成员的观察间隔和操作|简单采样用 SamplingIntervalControl
ObjectDataView|按类型展示枚举、文件、地理位置和复合值|写入用 ObjectInputValue|重构|递归字段沿用当前渲染器，空值和数值零分别展示
ObjectInputValue|按对象字段协议编辑标量或复合值|只读用 ObjectDataView|重构|数组行编辑使用父级作用域插槽，保留嵌套路径与校验
ObjectLinkView|呈现关联边及端点交互|单端点用 ObjectReferenceDisplay
ObjectMemberValue|按成员展示扩展显示对象值|无成员上下文用 ObjectDataView
ObjectModelMapping|为已应用的业务类型选择属性或动作来源，按修订保存或解除映射|查看对象模型用 ObjectModelView，执行动作用 ObjectOperationPanel
ObjectModelView|按对象模型组织成员视图|编辑模型文档用 MetadataEditor
ObjectOperationDialog|弹出当前对象的操作面板|页内执行用 ObjectOperationPanel
ObjectOperationPanel|组合操作参数、执行状态和结果|独立参数编辑用 ObjectParameters
ObjectOverview|按对象身份装载概览视图和扩展|已有条目只读展示用 ObjectReadingView
ObjectParameters|收集并校验对象操作参数|普通表单用 FormRenderer
ObjectReadingView|按视图布局展示已解析的对象内容|完整对象工作区用 ObjectOverview
ObjectTargetPicker|从当前对象或固定对象选择直接目标或关联对象|只选单一引用用 ObjectReferenceSelect，已有起点只选关系用 RelationSelector
ObjectReferenceDisplay|展示对象引用并按配置允许定位|编辑引用用 ObjectReferenceSelect
ObjectReferenceSelect|编辑类型受限的对象引用|直接导航用 ObjectNavigator
ObjectSelectOption|展示对象选择候选行|普通下拉行用 SelectOption
ObjectPageHost|挂载注册的对象页面并协调保存、离开|普通摘要用 ObjectOverview
ObjectBusinessProfiles|按对象加载可用的业务档案与应用|单页面挂载用 ObjectPageHost
PlatformAddressSection|配置平台访问地址|完整配置用 PlatformSettingsEditor
PlatformAppearancePreview|预览平台外观资源|正式修改用 PlatformAppearanceSection
PlatformAppearanceSection|编辑平台外观和品牌资源|只读预览用 PlatformAppearancePreview
PlatformMapSection|编辑平台地图配置|选点用 SelectAMap
PlatformSettingsEditor|装配平台设置并提交|已有设置状态只需布局用 PlatformSettingsLayout
PlatformSettingsLayout|组合设置分区、错误和提交区|普通配置页用 SectionCard
DeviceSessionViewer|查询或展示设备会话状态及连接明细|通用指标用 RuntimeMetricsPanel
FlameGraphViewer|展示采样快照、调用栈和热点|链路跨度用 TraceViewer
JvmDiagnosticPanel|组合 JVM 线程、采样、内存和报告|仅线程快照用 ThreadViewer
LogViewer|按来源过滤、查看日志条目及堆栈|分布式调用用 TraceViewer
MBeanBrowser|按 MBean 元数据查看属性、查询与调用|摘要监视用 RuntimeMBeanOverview
RuntimeMBeanExtensions|按注册的渲染器挂载诊断扩展|通用浏览用 MBeanBrowser
RuntimeMBeanOverview|展示 MBean 摘要、语义指标与历史|属性及操作明细用 MBeanBrowser
RuntimeMetricsPanel|组合诊断指标、采样时间和历史趋势|静态数值摘要用 MetricCards
SamplingIntervalControl|选择允许的诊断采样周期|绝对时间区间用 DashboardTimeSelect
ThreadViewer|筛选线程状态和堆栈快照|完整 JVM 工作区用 JvmDiagnosticPanel
TraceViewer|展示链路时间线与跨度详情|日志正文用 LogViewer
BufferObservationHistory|绘制缓存队列的观测历史|单队列详情用 BufferQueueDetail
BufferQueueDetail|展示单个队列及其操作|多队列总览用 RuntimeMBeanOverview
DeviceObservationValue|呈现当前设备观测读数|完整会话用 DeviceSessionViewer
DeviceSessionObservation|比较设备会话采样序列|单个数值用 DeviceObservationValue
HistoryMetricCharts|组合多条历史指标图及读数|通用单图用 Echarts
HistoryRangeControl|切换历史观测窗口|调整采样频率用 SamplingIntervalControl
RadioButton|兼容旧区域表单的按钮单选|新交互用 SwitchGroup|兼容
Guide|展示画布卡片配置引导|跨页面引导用 FeatureTour
TimeSelect|在画布运行时选择卡片时间区间|独立页面用 DashboardTimeSelect
SaveFeedback|呈现就地保存反馈|字段草稿用 InlineEditForm
ExpressionExplanation|展示表达式节点说明|求值过程用 ExpressionProcess
ExpressionView|呈现历史表达式文本|数学排版用 MathExpressionView
ExpressionWorkspace|放大表达式编辑或预览工作区|行内编辑用 MathExpressionEditor
FixedAssetScope|展示固定的资产授权范围|完整授权用 MenuAssetPermissionEditor
AddFileModal|编辑模型文件路径、格式和来源|业务入口用 ModelConfig|拆分
ModelConfigActions|排列模型配置的编辑与保存操作|工作区用 ModelConfig
Cropper|裁剪图片后提交文件并返回地址|新上传用 ImageUpload|合并
mediaTool|控制视频窗口播放操作|统一播放用 Player
Pagination|承载 ProTable 内部分页与插槽|页面独立分页用 CorePagination|兼容
`)

// 未独立发布的子视图也逐项说明，避免把文件名或同名标签当成公开契约。
export const internal = {
  'ProcessEditor/StepList': '按层级展示并调整过程步骤，保留分支边界',
  'ProcessEditor/ConditionSentence': '编辑对象属性判断、持续时长和等待上限',
  'ProcessEditor/OperationSentence': '按成员展示声明呈现可逐词编辑的动作语句',
  'ProcessEditor/OperationEditor': '在列表内编辑单步操作的目标、操作和参数',
  'base/EditTable/group': '组织编辑表格分组行',
  GroupLabel: '展示编辑分组标题和校验提示',
  'base/LocaleProvider/index': '提供该应用的组件语言包',
  'base/ProLayout/Basic/Header': '组合顶部导航和头部插槽',
  ProPageHeader: '绘制页面头部标题及副标题',
  BaseMenu: '递归输出布局菜单项',
  SiderMenu: '组织侧栏菜单和折叠行为',
  'base/ProLayout/TopHeader/index': '呈现横向顶部导航',
  'base/ProTable/Alert': '展示已选行提示及取消选择',
  'base/ProTable/Content': '按模式组合表格行、树表和卡片槽',
  'base/ProTable/Header': '组织列表工具区与模式切换',
  Bar: '计算滚动条的轨道与滑块位置',
  Thumb: '处理滚动滑块拖拽',
  History: '回放或删除旧条件历史',
  SaveHistory: '录入查询历史名称并保存',
  'base/Search/Item': '编辑一个旧搜索条件',
  ExpandIcon: '控制树表节点展开',
  SpacerRow: '以占位行保留虚拟滚动高度',
  AssetBindingActions: '展示关系绑定和解绑操作',
  AssetRelationSummary: '显示已绑定关系摘要',
  SliderLine: '呈现滑块轨道',
  Concat: '完成图形拼接验证',
  Slider: '采集滑动验证轨迹',
  WordClick: '采集按序点选坐标',
  CardBoxActions: '排列主操作和附加操作',
  CardShell: '共享卡片外观和交互状态',
  images: '渲染卡片图片',
  ConditionDurationValueEditor: '按单位编辑持续时间并换算毫秒',
  ConditionEditorPanel: '组织条件值草稿和确认',
  ConditionFieldHelp: '显示条件字段帮助并管理触发焦点',
  ConditionInlineComposer: '编辑单条内联条件草稿',
  ConditionTerms: '绘制条件分组、字段、操作符和值并复用编辑会话',
  FieldSelectPanel: '列出本地与远程字段建议',
  OperatorSelectPanel: '选择操作符和查看示例',
  EchartsTime: '兼容历史时间序列图',
  ServerList: '选择旧指标服务器',
  'Dashboard/components/Guide': '展示旧图表引导',
  CanvasConfig: '编辑画布参数',
  ComponentPalette: '选择画布组件',
  ConfigDrawer: '承载卡片配置表单',
  GridCanvas: '定位和缩放网格项',
  UnifiedDrawer: '组合画布配置侧栏',
  WidgetFrame: '呈现卡片头部和布局操作',
  'DocumentHelp/MarkdownPreview': '在帮助浮层展示已清洗正文及关闭入口',
  ComponentItem: '按 schema 选择 Ant 字段控件',
  'EditDialog/Example/index': '演示编辑弹窗接线',
  Test: '演示自定义编辑字段',
  'EditDialog/Form': '维护弹窗表单字段及校验',
  ContinuousExpressionEditor: '编辑连续表达式片段',
  ExpressionCandidateMenu: '检索函数和变量候选',
  ExpressionTokens: '渲染表达式标记序列',
  FormWorkspaceExample: '演示表单配置与渲染',
  FormCanvas: '放置表单区段和字段',
  FormSettings: '维护表单布局设置',
  FormValueEditor: '按字段协议挂载编辑器',
  DirectoryField: '共享目录树、禁用项提示和新增回传',
  I18nTextEditor: '编辑各语言的字段文本',
  SelectModal: '按分类选择图标',
  IconValueColorEditor: '编辑图标颜色',
  InlineEditField: '管理一项编辑提交与错误反馈',
  AssetPermissionPane: '配置资产权限维度',
  MenuPermissionPane: '配置菜单授权树',
  'Metadata/components/Boolean/Item': '编辑布尔真值与假值映射',
  ItemContext: '承载布尔映射输入上下文',
  'Metadata/components/BooleanSelect/index': '选择布尔定义值',
  'Metadata/components/Date/Item': '配置日期格式',
  ScaleItem: '编辑浮点精度',
  EditorLayer: '承载物模型字段的编辑与校验层',
  EditorPath: '定位嵌套字段编辑路径',
  EditorPopover: '组织字段原位编辑浮层',
  'Metadata/components/Enum/Item': '维护枚举项集合',
  ItemContent: '编辑枚举值和文案',
  FieldDescription: '呈现字段说明',
  FieldIdentity: '编辑字段标识和名称',
  FieldSummary: '概括字段类型和约束',
  FieldTree: '递归展示对象子字段',
  InlineFields: '增删、排序并校验嵌套字段',
  StructureLink: '定位复合结构配置',
  'Metadata/components/String/Item': '输入字符串长度约束',
  'Metadata/components/Type/index': '选择物模型数据类型',
  Parameters: '按类型解析参数编辑器',
  'Metadata/components/UnitSelect/index': '选择属性计量单位',
  FunctionSignature: '展示功能签名和输入输出',
  ModelItemControls: '组织物模型项操作',
  ModelItemFields: '编辑属性、事件或功能的字段',
  ThingModelGroup: '按分区组织模型项',
  ThingModelRow: '显示单个物模型条目',
  ThingModelToolbar: '提供分区工具栏',
  Semantics: '编辑物模型语义映射',
  TableFormItem: '校验物模型表格单元格',
  InputMonacoEditor: '用 JSON 编辑复合值',
  AddFormatModal: '新增模型文件格式',
  BatchFileUploadContent: '展示批量文件上传队列',
  ModelFileDirectory: '浏览模型文件树',
  ModelFileWorkspace: '管理文件列表和预览布局',
  ParameterConfigTable: '配置模型参数列表',
  ParameterField: '编辑单个模型参数',
  ParameterOthersPanel: '管理附加参数',
  ParameterScenePanel: '配置参数场景',
  ParameterSceneTable: '排列场景参数行',
  TargetInferenceEditor: '维护目标推理配置',
  TargetInferenceGroup: '分组推理操作',
  TargetInferenceOperation: '组织推理操作头和正文',
  TargetInferenceOperationBody: '编辑推理操作参数',
  TargetInferencePart: '编辑推理组成项',
  NavigationTreeLabel: '高亮树节点名称并展示附加内容',
  ObjectArrayInput: '维护数组行草稿、行号与取消恢复',
  ObjectBooleanMatrix: '用矩阵显示布尔数组和未映射值',
  ObjectFileInput: '校验文件输入状态并发出引用值',
  ObjectFileValue: '展示对象文件与下载操作',
  ObjectGeoPointValue: '显示坐标及地图位置',
  ObjectSectionBody: '挂载对象分区展示扩展',
  ObjectValueFields: '显示复合字段和观测证据',
  ObjectBusinessProfileSection: '挂载业务档案分区',
  ObjectPageHeader: '组合对象页标识和动作',
  ContentSkeleton: '提供路由内容骨架',
  LayoutSkeleton: '提供整页框架骨架',
  PlatformImageSetting: '编辑平台图片',
  PlatformImageTrigger: '选择图片设置入口',
  PlatformLanguageSetting: '切换平台语言设置',
  PlatformLoginPreview: '预览登录外观',
  PlatformSectionActions: '提交或撤销配置分区',
  PlatformSettingRow: '排列配置项和描述',
  PlatformSettingsFields: '组合平台配置扩展字段',
  PlatformSettingsSkeleton: '提供配置加载占位',
  PlatformTextSetting: '维护平台文案',
  PlatformTopbarPreview: '预览顶部导航外观',
  AiOverlayCanvas: '把检测结果绘制在实际视频区域',
  JessibucaPlayer: '处理 FLV 播放与叠加',
  LegacyPlayer: '兼容旧媒体协议、截图和重连',
  ScreenPlayer: '组合多路播放及用户历史',
  'RegisterComponents/index': '兼容旧路由扩展插槽',
  AllocationRanking: '按分配量排列采样对象',
  BufferObservationStats: '汇总队列观测读数',
  BufferOverviewChart: '绘制队列概览趋势',
  BufferQueueDetails: '组织队列明细区',
  BufferQueues: '列出缓存队列',
  DeviceObservationChart: '绘制设备采样趋势',
  DiagnosticsState: '区分诊断等待、无权、失败和空结果',
  FlameHotspots: '按耗时定位火焰图热点',
  HistoryMetricChart: '绘制单项历史趋势',
  LogEntryDetails: '展开日志正文和异常',
  LogEntryLine: '渲染单行日志摘要',
  DeviceSessionSummary: '汇总会话观测',
  EventBusSummary: '展示事件总线读数',
  MBeanOperations: '录入并执行 MBean 操作',
  MBeanQueryResult: '呈现 MBean 查询快照',
  MBeanSemanticMetrics: '按指标语义显示 MBean 数值',
  SpringBrokerSummary: '汇总消息代理状态',
  MBeanAttributes: '显示 MBean 属性',
  MBeanRendererBoundary: '隔离诊断扩展渲染失败',
  MBeanSummary: '概括单项 MBean 状态',
  TraceAttributeGroups: '分组显示跨度属性',
  TraceSpanDetails: '展开一个链路跨度',
  TraceWaterfall: '按耗时绘制链路瀑布图',
  Tree: '在条件中选择树节点',
  'Search/Filter/ValueItem': '按搜索字段类型装载值编辑器',
  ColumnSelect: '选择条件字段',
  DropdownMenu: '选择条件连接符',
  TermTypeSelect: '选择规则操作符',
  BooleanMenu: '选择规则布尔值',
  BuiltInParameters: '定位内置参数节点',
  Fixed: '编辑固定来源的条件值',
  Fulfill: '选择动态取值来源',
  'TermsCascader/Value/index': '切换条件值来源和编辑器',
  Time: '编辑时间或日期常量',
  CropperModal: '裁剪并按配置返回 Blob 或上传地址'
}

choices(`
HelpMarkdownPreview|提供帮助浮窗的文章头和关闭入口|普通正文用 MarkdownPreview|兼容
BooleanSelect|编辑物模型布尔映射的可选值|业务值输入用 MetadataValueItem
TypeSelect|在元数据编辑中选择数据类型|完整类型配置用 MetadataTypeEditor
MetadataTableFormItem|校验元数据表格中的一个字段|普通表格用根导出 EditTableFormItem|兼容
`)
