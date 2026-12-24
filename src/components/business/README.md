<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# 通用业务组件使用指南

[场景选型与新增条件](../README.md) · [全量清单](../../../docs/组件治理清单.md)

由页面 hook 提供权限、国际化文案和已授权数据。请求写在 api，聚合、下载和历史写入归服务，响应式状态与清理由 hook 管理。待下沉与兼容项仅用于维护现有契约。

点组件名查最小示例、接口和生产引用。根入口指 `@jetlinks-web-core/components`，其他路径相对此入口。全局名只在已安装宿主插件时使用。

| 组件 | 场景 | 导入位置 | 全局名 | 选择边界 | 处理 |
| --- | --- | --- | --- | --- | --- |
| [AddFileModal](../ModelConfig/API.md#ui-addfilemodal) | 编辑模型文件路径、格式和来源 | `ModelConfig/AddFileModal.vue` | — | 业务入口用 ModelConfig | 拆分 |
| [AltchaCaptcha](../AltchaCaptcha/API.md#ui-altchacaptcha) | 在打开的验证会话中执行挑战和预验证 | 根入口 | `AltchaCaptcha` | 传统图形校验用 Captcha | 重构 |
| [AMapComponent](../AMapComponent/API.md#ui-amapcomponent) | 初始化高德地图并承载图层和错误引导 | 根入口 | `AMapComponent` | 单点表单用 SelectAMap | 保留 |
| [ArithmeticSteps](../Expression/API.md#ui-arithmeticsteps) | 展开算术求值的逐步过程 | 根入口 | — | 结构化求值树用 ExpressionProcess | 保留 |
| [AssetDimensionPicker](../AssetOwnershipCondition/API.md#ui-assetdimensionpicker) | 用维度选择器选择授权目标 | 根入口 | — | 普通枚举用 a-select | 保留 |
| [AssetOwnershipCondition](../AssetOwnershipCondition/API.md#ui-assetownershipcondition) | 把所属组织等资产维度转换为筛选条件 | 根入口 | `AssetOwnershipCondition` | 一般字段用 ConditionFilter | 保留 |
| [AssetRelationEditor](../AssetRelationEditor/API.md#ui-assetrelationeditor) | 在已声明可维护的维度中变更资产绑定 | `AssetRelationEditor` 注册描述 | — | 只读归属用 AssetOwnershipCondition | 保留 |
| [BatchDropdown](../BatchDropdown/API.md#ui-batchdropdown) | 按权限和勾选状态组织批量操作 | 根入口 | `BatchDropdown` | 单行更多菜单用 TableActions | 保留 |
| [BatchImport](../BatchImport/API.md#ui-batchimport) | 下载模板、上传 CSV 或 XLSX 并订阅导入进度 | 根入口 | `BatchImport` | 普通文件上传用 FileUpload，导出用 downloadBlob | 重构 |
| [BooleanItem](../Metadata/API.md#ui-booleanitem) | 编辑布尔真值与假值映射 | `Metadata/components/Boolean/Item.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [BooleanSelect](../Metadata/API.md#ui-booleanselect) | 编辑物模型布尔映射的可选值 | `Metadata` | — | 业务值输入用 MetadataValueItem | 保留 |
| [BufferObservationHistory](../RuntimeDiagnostics/API.md#ui-bufferobservationhistory) | 绘制缓存队列的观测历史 | `RuntimeDiagnostics` | — | 单队列详情用 BufferQueueDetail | 保留 |
| [BufferQueueDetail](../RuntimeDiagnostics/API.md#ui-bufferqueuedetail) | 展示单个队列及其操作 | `RuntimeDiagnostics` | — | 多队列总览用 RuntimeMBeanOverview | 保留 |
| [Captcha](../Captcha/API.md#ui-captcha) | 承载拼图、点选等图形验证 | 根入口 | `Captcha` | 挑战凭证用 AltchaCaptcha 和 useCaptchaVerify | 保留 |
| [CardAvatar](../CardBox/API.md#ui-cardavatar) | 在 CardBox 卡片中呈现对象头像 | `CardBox/CardAvatar.vue` | — | 通用图片用 a-avatar | 保留 |
| [CardBox](../CardBox/API.md#ui-cardbox) | 展示台账卡片、状态、选中和配套动作 | 根入口 | `CardBox` | 纯槽位卡用 EntityCard，选择控件用 CardSelect | 保留 |
| [CardStatistic](../CardBox/API.md#ui-cardstatistic) | 展示统计值、图形和图例 | 根入口 | `CardStatistic` | 多指标概览用 MetricCards | 保留 |
| [CardStatus](../CardBox/API.md#ui-cardstatus) | 为一项对象显示头像、状态与描述 | 根入口 | `CardStatus` | 行内状态用 StatusTag | 保留 |
| [CardSuggestion](../CardBox/API.md#ui-cardsuggestion) | 显示推荐说明和对应操作 | 根入口 | `CardSuggestion` | 通用详情分区用 SectionCard | 保留 |
| [CardSummary](../CardBox/API.md#ui-cardsummary) | 展示对象标题、标签和补充属性 | 根入口 | `CardSummary` | 自由排版用 EntityCard | 保留 |
| [CardToggle](../CardBox/API.md#ui-cardtoggle) | 展示带开关的对象卡片 | 根入口 | `CardToggle` | 互斥视图切换用 SwitchGroup | 保留 |
| [Charts](../Dashboard/API.md#ui-charts) | 渲染历史仪表盘 options 并转出副标题点击 | `Dashboard` | — | 新图表用 Echarts | 兼容 |
| [ChatTextArea](../ChatTextArea/API.md#ui-chattextarea) | 组合消息输入、粘贴拖放和分片附件 | 根入口 | `ChatTextArea` | 普通多行文字用 a-textarea | 拆分 |
| [CheckboxGroup](../CheckboxGroup/API.md#ui-checkboxgroup) | 为默认含 view 的权限项组织复选 | 根入口 | `CheckboxGroup` | 普通多选用 a-checkbox-group | 兼容 |
| [ComponentLibraryCard](../ComponentLibrary/API.md#ui-componentlibrarycard) | 选择或拖拽组件库素材并预取预览 | `ComponentLibrary/ComponentLibraryCard.vue` | — | 普通台账用 CardBox | 保留 |
| [ConditionDateRangeValueEditor](../Search/API.md#ui-conditiondaterangevalueeditor) | 编辑起止日期与快捷范围 | `ConditionFilter/value-editors` | — | 一般表单用 a-range-picker | 保留 |
| [ConditionDateValueEditor](../Search/API.md#ui-conditiondatevalueeditor) | 编辑单个条件日期并规范化时间值 | `ConditionFilter/value-editors` | — | 范围条件用 ConditionDateRangeValueEditor | 保留 |
| [ConditionFilter](../ConditionFilter/API.md#ui-conditionfilter) | 维护字段驱动的筛选草稿、查询表达式和条件摘要 | 根入口 | `ConditionFilter` | 旧 columns 历史回放保留 ProSearch，规则配置用 TermsCascader | 拆分 |
| [ConditionOptionPanel](../ConditionFilter/API.md#ui-conditionoptionpanel) | 在条件中选择可搜索、可分页的选项并补齐已选名称 | `ConditionFilter` | — | 简单枚举优先配置字段 options | 保留 |
| [ConfirmModal](../ConfirmModal/API.md#ui-confirmmodal) | 点击包裹的触发器后命令式确认 | 根入口 | `ConfirmModal` | 新受控对话框用 JlConfirmDialog | 兼容 |
| [Cropper](../Upload/API.md#ui-cropper) | 裁剪图片后提交文件并返回地址 | `Upload/Cropper.vue` | — | 新上传用 ImageUpload | 合并 |
| [CrudTable](../CrudTable/API.md#ui-crudtable) | 按约定权限后缀把列表、编辑和删除接成旧式增删改查 | 根入口 | `CrudTable` | 新页面组合 ProTable、ConditionFilter 与 EditDialog | 兼容 |
| [DashBoardCanvas](../DashBoardCanvas/API.md#ui-dashboardcanvas) | 按目录和网格配置编排仪表盘卡片 | `DashBoardCanvas` | — | 固定单卡用 DashboardWidgetRenderer | 保留 |
| [DashboardTimeSelect](../Dashboard/API.md#ui-dashboardtimeselect) | 选择快捷时间区间并发出起止时间 | 根入口 | `JDashboardTimeSelect` | 单日期用 a-date-picker | 保留 |
| [DashboardWidgetRenderer](../DashBoardCanvas/API.md#ui-dashboardwidgetrenderer) | 按卡片定义挂载单个已发现的仪表盘组件 | `DashBoardCanvas` | — | 需要编排布局用 DashBoardCanvas | 保留 |
| [DateItem](../Metadata/API.md#ui-dateitem) | 配置日期格式 | `Metadata/components/Date/Item.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [DesignerPreview](../DesignerPreview/API.md#ui-designerpreview) | 通过模块资源注册表启动设计器预览 | 根入口 | `DesignerPreview` | 普通图表用 Echarts | 待下沉 |
| [DetailHeader](../DetailHeader/API.md#ui-detailheader) | 承载单对象标题、返回、状态与操作 | 根入口 | `DetailHeader` | 集合页用 PageHeader | 保留 |
| [DetailIdentifier](../DetailHeader/API.md#ui-detailidentifier) | 呈现详情对象标识与补充槽 | `DetailHeader` | — | 普通元信息用 DetailMetaItem | 保留 |
| [DeviceObservationValue](../RuntimeDiagnostics/API.md#ui-deviceobservationvalue) | 呈现当前设备观测读数 | `RuntimeDiagnostics` | — | 完整会话用 DeviceSessionViewer | 保留 |
| [DeviceSessionObservation](../RuntimeDiagnostics/API.md#ui-devicesessionobservation) | 比较设备会话采样序列 | `RuntimeDiagnostics` | — | 单个数值用 DeviceObservationValue | 保留 |
| [DeviceSessionViewer](../RuntimeDiagnostics/API.md#ui-devicesessionviewer) | 查询或展示设备会话状态及连接明细 | 根入口 | — | 通用指标用 RuntimeMetricsPanel | 保留 |
| [DistrictSearch](../AMapComponent/API.md#ui-districtsearch) | 按行政区编码加载高德地理边界 | `AMapComponent` | — | 自有空间数据用 GeoJson | 保留 |
| [DocumentHelp](../DocumentHelp/API.md#ui-documenthelp) | 按帮助埋点、文档或正文打开帮助浮层 | 根入口 | `DocumentHelp` | 纯正文用 MarkdownPreview | 保留 |
| [Editable](../Editable/API.md#ui-editable) | 在单字段展示与输入之间切换并发出变更 | 根入口 | `Editable` | 带远程保存与失败恢复用 InlineEditForm | 重构 |
| [EditDialog](../EditDialog/API.md#ui-editdialog) | 用 schema 组织新增编辑弹窗并调用传入的提交函数 | 根入口 | `EditDialog` | 复杂多区表单用 JlDrawerShell 配合 FormRenderer | 保留 |
| [EditorLayer](../Metadata/API.md#ui-editorlayer) | 承载物模型字段的编辑与校验层 | `Metadata/components/EditorLayer.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [EditorPath](../Metadata/API.md#ui-editorpath) | 定位嵌套字段编辑路径 | `Metadata/components/EditorPath.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [EditorPopover](../Metadata/API.md#ui-editorpopover) | 组织字段原位编辑浮层 | `Metadata/components/EditorPopover.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [EnumItem](../Metadata/API.md#ui-enumitem) | 维护枚举项集合 | `Metadata/components/Enum/Item.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [ExpressionExplanation](../Expression/API.md#ui-expressionexplanation) | 展示表达式节点说明 | `Expression/ExpressionExplanation.vue` | — | 求值过程用 ExpressionProcess | 保留 |
| [ExpressionProcess](../Expression/API.md#ui-expressionprocess) | 展示表达式的计算节点与解释 | 根入口 | — | 只读数学排版用 MathExpressionView | 保留 |
| [ExpressionTrial](../Expression/API.md#ui-expressiontrial) | 用样本和 evaluate 回调试算 | 根入口 | — | 编辑结构用 MathExpressionEditor | 保留 |
| [ExpressionView](../Expression/API.md#ui-expressionview) | 呈现历史表达式文本 | `Expression/ExpressionView.vue` | — | 数学排版用 MathExpressionView | 保留 |
| [ExpressionWorkspace](../Expression/API.md#ui-expressionworkspace) | 放大表达式编辑或预览工作区 | `Expression/ExpressionWorkspace.vue` | — | 行内编辑用 MathExpressionEditor | 保留 |
| [FeatureTour](../FeatureTour/API.md#ui-featuretour) | 按作用域定位页面引导步骤 | 根入口 | — | 静态说明用 DocumentHelp | 保留 |
| [FieldDescription](../Metadata/API.md#ui-fielddescription) | 呈现字段说明 | `Metadata/components/Object/FieldDescription.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [FieldIdentity](../Metadata/API.md#ui-fieldidentity) | 编辑字段标识和名称 | `Metadata/components/Object/FieldIdentity.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [FieldSummary](../Metadata/API.md#ui-fieldsummary) | 概括字段类型和约束 | `Metadata/components/Object/FieldSummary.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [FieldTree](../Metadata/API.md#ui-fieldtree) | 递归展示对象子字段 | `Metadata/components/Object/FieldTree.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [FileUpload](../Upload/API.md#ui-fileupload) | 管理文件列表、上传进度、移除和下载 | 根入口 | — | 单图裁剪用 ImageUpload | 保留 |
| [FixedAssetScope](../MenuAssetPermissionEditor/API.md#ui-fixedassetscope) | 展示固定的资产授权范围 | `MenuAssetPermissionEditor/FixedAssetScope.vue` | — | 完整授权用 MenuAssetPermissionEditor | 保留 |
| [FlameGraphViewer](../RuntimeDiagnostics/API.md#ui-flamegraphviewer) | 展示采样快照、调用栈和热点 | 根入口 | — | 链路跨度用 TraceViewer | 保留 |
| [FormDesigner](../Form/API.md#ui-formdesigner) | 配置动态表单字段布局和预览 | 根入口 | — | 填写既有表单用 FormRenderer | 保留 |
| [FormItemEditable](../Editable/API.md#ui-formitemeditable) | 为 Editable 补充 Ant Form 标签和校验 | 根入口 | `FormItemEditable` | 独立文本用 InputEditable | 保留 |
| [FormItemOrg](../FormItem/API.md#ui-formitemorg) | 按组织树选择部门，保留不可读的已有值 | 根入口 | `FormItemOrg` | 普通树用 AutoTree | 合并 |
| [FormItemPosition](../FormItem/API.md#ui-formitemposition) | 显示组织路径并选择职位 | 根入口 | `FormItemPosition` | 部门选择用 FormItemOrg | 合并 |
| [FormItemRole](../FormItem/API.md#ui-formitemrole) | 按角色分组选择授权项 | 根入口 | `FormItemRole` | 勾选权限动作用 CheckboxGroup | 合并 |
| [FormRenderer](../Form/API.md#ui-formrenderer) | 解释字段和布局并管理校验、差异与提交 | 根入口 | — | 简单字段用 a-form，跨模块贡献式表单用 entity-form | 保留 |
| [FormValue](../Form/API.md#ui-formvalue) | 按字段定义显示遮罩或只读值 | `Form` | — | 编辑表单用 FormRenderer | 保留 |
| [FullCalendar](../FullCalendar/API.md#ui-fullcalendar) | 维护带标签的日历和周期批量操作 | 根入口 | `FullCalendar` | 只选日期用 a-date-picker | 拆分 |
| [FunctionSignature](../Metadata/API.md#ui-functionsignature) | 展示功能签名和输入输出 | `Metadata/SectionEditor/FunctionSignature.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [GaugeCard](../Dashboard/API.md#ui-gaugecard) | 兼容历史系统监控订阅与手动刷新 | `Dashboard` | — | 新诊断用 RuntimeMetricsPanel | 兼容 |
| [GeoJson](../AMapComponent/API.md#ui-geojson) | 在地图上展示调用方的 GeoJSON 图层 | `AMapComponent` | — | 行政区域查询用 DistrictSearch | 保留 |
| [Guide](../DashBoardCanvas/API.md#ui-guide) | 展示画布卡片配置引导 | `DashBoardCanvas/runtime` | — | 跨页面引导用 FeatureTour | 保留 |
| [HelpMarkdownPreview](../DocumentHelp/API.md#ui-helpmarkdownpreview) | 提供帮助浮窗的文章头和关闭入口 | `DocumentHelp/MarkdownPreview.vue` | — | 普通正文用 MarkdownPreview | 兼容 |
| [HistoryMetricCharts](../RuntimeDiagnostics/API.md#ui-historymetriccharts) | 组合多条历史指标图及读数 | `RuntimeDiagnostics` | — | 通用单图用 Echarts | 保留 |
| [HistoryRangeControl](../RuntimeDiagnostics/API.md#ui-historyrangecontrol) | 切换历史观测窗口 | `RuntimeDiagnostics` | — | 调整采样频率用 SamplingIntervalControl | 保留 |
| [HomeView](../HomeView/API.md#ui-homeview) | 切换设备、运维等首页视图 | `HomeView/index.vue` | — | 通用分段切换用 SwitchGroup | 待下沉 |
| [I18nInputTrigger](../I18n/API.md#ui-i18ninputtrigger) | 打开已有字段的翻译配置 | 根入口 | — | 完整多语字段用 I18nTextField | 保留 |
| [I18nTextDialog](../I18n/API.md#ui-i18ntextdialog) | 单独编辑多语言文本并确认 | 根入口 | — | 需要外层表单联动用 I18nTextField | 保留 |
| [I18nTextEditable](../I18n/API.md#ui-i18ntexteditable) | 在详情中原位编辑多语言字段 | 根入口 | — | 普通文本用 InputEditable | 保留 |
| [I18nTextField](../I18n/API.md#ui-i18ntextfield) | 在表单中维护主文案与翻译集合 | 根入口 | — | 单语输入用 a-input | 保留 |
| [IconLibrary](../IconLibrary/API.md#ui-iconlibrary) | 从图标库选择图标 | 根入口 | `IconLibrary` | 仅展示已有值用 IconValueView | 保留 |
| [IconValueEditor](../IconValue/API.md#ui-iconvalueeditor) | 编辑图标类型、颜色或图片值 | `IconValue` | — | 单个字体图标选择用 IconLibrary | 保留 |
| [IconValueView](../IconValue/API.md#ui-iconvalueview) | 按保存的图标值解析图形和回退文本 | `IconValue` | — | 固定 SVG 用 SvgIcon | 保留 |
| [ImageUpload](../Upload/API.md#ui-imageupload) | 选择图片并按配置裁剪或上传 | 根入口 | `ImageUpload` | 通用文件用 FileUpload | 合并 |
| [InlineFields](../Metadata/API.md#ui-inlinefields) | 增删、排序并校验嵌套字段 | `Metadata/components/Object/InlineFields.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [InputEditable](../Editable/API.md#ui-inputeditable) | 编辑文本、说明和备注并支持提交 | 根入口 | `InputEditable` | 多种字段类型用 Editable | 保留 |
| [ItemContent](../Metadata/API.md#ui-itemcontent) | 编辑枚举值和文案 | `Metadata/components/Enum/ItemContent.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [ItemContext](../Metadata/API.md#ui-itemcontext) | 承载布尔映射输入上下文 | `Metadata/components/Boolean/ItemContext.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [JvmDiagnosticPanel](../RuntimeDiagnostics/API.md#ui-jvmdiagnosticpanel) | 组合 JVM 线程、采样、内存和报告 | 根入口 | — | 仅线程快照用 ThreadViewer | 保留 |
| [LatexView](../Expression/API.md#ui-latexview) | 静态排版已有 LaTeX 片段 | 根入口 | — | 需要变量引用或试算用 MathExpressionView 或 ExpressionTrial | 保留 |
| [LogViewer](../RuntimeDiagnostics/API.md#ui-logviewer) | 按来源过滤、查看日志条目及堆栈 | 根入口 | — | 分布式调用用 TraceViewer | 保留 |
| [MarkdownEditor](../MarkdownEditor/API.md#ui-markdowneditor) | 编辑 Markdown、插入模板和上传附件 | `MarkdownEditor` | — | 只读用 MarkdownPreview | 拆分 |
| [MarkdownPreview](../MarkdownPreview/API.md#ui-markdownpreview) | 按 content 清洗并展示只读 Markdown | 根入口 | — | 依赖历史插件的 source 内容保留 Markdown | 保留 |
| [MarketplaceInstallStream](../MarketplaceInstallStream/API.md#ui-marketplaceinstallstream) | 显示市场资源安装步骤与输出 | 根入口 | `MarketplaceInstallStream` | 普通日志用 LogViewer | 保留 |
| [MarketplacePickerResourceCard](../MarketplaceResourcePicker/API.md#ui-marketplacepickerresourcecard) | 呈现选择器中的资源、版本与发布说明 | `MarketplaceResourcePicker` | — | 统一筛选和查询用 MarketplaceResourcePicker | 拆分 |
| [MarketplaceResourcePicker](../MarketplaceResourcePicker/API.md#ui-marketplaceresourcepicker) | 按分类、标签、资源版本选择市场资源 | `MarketplaceResourcePicker` | — | 普通卡片选择用 CardSelect | 拆分 |
| [MarketplaceTagFilterChip](../MarketplaceResourcePicker/API.md#ui-marketplacetagfilterchip) | 切换资源市场标签筛选 | `MarketplaceResourcePicker` | — | 通用带计数标签用 ChipGroup | 保留 |
| [MathExpressionEditor](../Expression/API.md#ui-mathexpressioneditor) | 编辑结构化表达式、变量和函数 | 根入口 | — | 只读用 MathExpressionView | 保留 |
| [MathExpressionView](../Expression/API.md#ui-mathexpressionview) | 按上下文展示数学表达式及代入结果 | 根入口 | — | 纯 LaTeX 用 LatexView | 保留 |
| [MBeanBrowser](../RuntimeDiagnostics/API.md#ui-mbeanbrowser) | 按 MBean 元数据查看属性、查询与调用 | 根入口 | — | 摘要监视用 RuntimeMBeanOverview | 保留 |
| [mediaTool](../Player/API.md#ui-mediatool) | 控制视频窗口播放操作 | `Player/mediaTool.vue` | — | 统一播放用 Player | 保留 |
| [MenuAssetPermissionEditor](../MenuAssetPermissionEditor/API.md#ui-menuassetpermissioneditor) | 在授权上下文中编辑菜单和资产范围 | 根入口 | `MenuAssetPermissionEditor` | 单个操作授权用 PermissionButton | 保留 |
| [MetadataEditor](../Metadata/API.md#ui-metadataeditor) | 编辑完整物模型文档 | 根入口 | — | 单类型用 MetadataTypeEditor | 待下沉 |
| [MetadataFieldsEditor](../Metadata/API.md#ui-metadatafieldseditor) | 维护物模型嵌套字段及校验 | 根入口 | — | 完整文档用 MetadataEditor | 保留 |
| [MetadataSectionEditor](../Metadata/API.md#ui-metadatasectioneditor) | 编辑物模型属性、事件或功能分区 | 根入口 | — | 单项展示用 MetadataTypeView | 保留 |
| [MetadataTableFormItem](../Metadata/API.md#ui-metadatatableformitem) | 校验元数据表格中的一个字段 | `Metadata` | — | 普通表格用根导出 EditTableFormItem | 兼容 |
| [MetadataTypeEditor](../Metadata/API.md#ui-metadatatypeeditor) | 编辑单个物模型数据类型 | 根入口 | — | 只读定义用 MetadataTypeView | 保留 |
| [MetadataTypeView](../Metadata/API.md#ui-metadatatypeview) | 只读呈现类型定义和约束 | 根入口 | — | 业务值展示用 ObjectDataView | 保留 |
| [MetadataValueItem](../MetadataValueItem/API.md#ui-metadatavalueitem) | 按元数据精度、枚举、布尔映射和类型编辑值 | 根入口 | `MetadataValueItem` | 通用类型输入用 ValueItem | 保留 |
| [ModelConfig](../ModelConfig/API.md#ui-modelconfig) | 组织模型文件、清单和参数配置工作区 | 根入口 | `ModelConfig` | 单独参数用 ModelParameterEditor | 待下沉 |
| [ModelConfigActions](../ModelConfig/API.md#ui-modelconfigactions) | 排列模型配置的编辑与保存操作 | `ModelConfig/workspace/ModelConfigActions.vue` | — | 工作区用 ModelConfig | 保留 |
| [ModelItemControls](../Metadata/API.md#ui-modelitemcontrols) | 组织物模型项操作 | `Metadata/SectionEditor/ModelItemControls.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [ModelItemFields](../Metadata/API.md#ui-modelitemfields) | 编辑属性、事件或功能的字段 | `Metadata/SectionEditor/ModelItemFields.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [ModelParameterEditor](../ModelParameterEditor/API.md#ui-modelparametereditor) | 编辑模型参数和推理场景 | 根入口 | `ModelParameterEditor` | 通用字段用 FormRenderer | 待下沉 |
| [ObjectActions](../ObjectOverview/API.md#ui-objectactions) | 展示业务对象可用动作 | 根入口 | — | 一般表格行用 TableActions | 保留 |
| [ObjectAssociationBrowser](../ObjectOverview/API.md#ui-objectassociationbrowser) | 浏览对象关联端点及关系记录 | 根入口 | — | 配置关系用 RelationSelector | 保留 |
| [ObjectBusinessProfiles](../ObjectPage/API.md#ui-objectbusinessprofiles) | 按对象加载可用的业务档案与应用 | `ObjectPage` | — | 单页面挂载用 ObjectPageHost | 保留 |
| [ObjectCapabilityPicker](../ObjectOverview/API.md#ui-objectcapabilitypicker) | 从上下文提供的能力中选择成员 | 根入口 | — | 选对象用 ObjectNavigator | 保留 |
| [ObjectContentGroup](../ObjectOverview/API.md#ui-objectcontentgroup) | 按节组合对象内容和动作 | 根入口 | — | 单值用 ObjectContentValue | 保留 |
| [ObjectContentValue](../ObjectOverview/API.md#ui-objectcontentvalue) | 渲染对象内容条目及其展示扩展 | 根入口 | — | 原始值和元数据用 ObjectDataView | 保留 |
| [ObjectDataExplorer](../ObjectOverview/API.md#ui-objectdataexplorer) | 在对象运行时中展开数据探索 | 根入口 | — | 静态摘要用 ObjectReadingView | 保留 |
| [ObjectDataTools](../ObjectOverview/API.md#ui-objectdatatools) | 设置数据成员的观察间隔和操作 | 根入口 | — | 简单采样用 SamplingIntervalControl | 保留 |
| [ObjectDataView](../ObjectOverview/API.md#ui-objectdataview) | 按类型展示枚举、文件、地理位置和复合值 | 根入口 | — | 写入用 ObjectInputValue | 重构 |
| [ObjectInputValue](../ObjectOverview/API.md#ui-objectinputvalue) | 按对象字段协议编辑标量或复合值 | 根入口 | — | 只读用 ObjectDataView | 重构 |
| [ObjectLinkView](../ObjectOverview/API.md#ui-objectlinkview) | 呈现关联边及端点交互 | 根入口 | — | 单端点用 ObjectReferenceDisplay | 保留 |
| [ObjectMemberValue](../ObjectOverview/API.md#ui-objectmembervalue) | 按成员展示扩展显示对象值 | 根入口 | — | 无成员上下文用 ObjectDataView | 保留 |
| [ObjectModelView](../ObjectOverview/API.md#ui-objectmodelview) | 按对象模型组织成员视图 | 根入口 | — | 编辑模型文档用 MetadataEditor | 保留 |
| [ObjectNavigator](../ObjectNavigator/API.md#ui-objectnavigator) | 按对象类型与授权来源浏览、定位和选择对象 | 根入口 | `ObjectNavigator` | 本地节点树用 NavigationTree | 保留 |
| [ObjectNavigatorContent](../ObjectNavigator/API.md#ui-objectnavigatorcontent) | 渲染已创建的对象导航状态 | 根入口 | — | 没有已有状态时用 ObjectNavigator | 保留 |
| [ObjectOperationDialog](../ObjectOverview/API.md#ui-objectoperationdialog) | 弹出当前对象的操作面板 | 根入口 | — | 页内执行用 ObjectOperationPanel | 保留 |
| [ObjectOperationPanel](../ObjectOverview/API.md#ui-objectoperationpanel) | 组合操作参数、执行状态和结果 | 根入口 | — | 独立参数编辑用 ObjectParameters | 保留 |
| [ObjectOverview](../ObjectOverview/API.md#ui-objectoverview) | 按对象身份装载概览视图和扩展 | 根入口 | — | 已有条目只读展示用 ObjectReadingView | 保留 |
| [ObjectPageHost](../ObjectPage/API.md#ui-objectpagehost) | 挂载注册的对象页面并协调保存、离开 | `ObjectPage` | — | 普通摘要用 ObjectOverview | 保留 |
| [ObjectParameters](../ObjectOverview/API.md#ui-objectparameters) | 收集并校验对象操作参数 | 根入口 | — | 普通表单用 FormRenderer | 保留 |
| [ObjectReadingView](../ObjectOverview/API.md#ui-objectreadingview) | 按视图布局展示已解析的对象内容 | 根入口 | — | 完整对象工作区用 ObjectOverview | 保留 |
| [ObjectReferenceDisplay](../ObjectOverview/API.md#ui-objectreferencedisplay) | 展示对象引用并按配置允许定位 | 根入口 | — | 编辑引用用 ObjectReferenceSelect | 保留 |
| [ObjectReferenceSelect](../ObjectOverview/API.md#ui-objectreferenceselect) | 编辑类型受限的对象引用 | 根入口 | — | 直接导航用 ObjectNavigator | 保留 |
| [ObjectSelectOption](../ObjectOverview/API.md#ui-objectselectoption) | 展示对象选择候选行 | 根入口 | — | 普通下拉行用 SelectOption | 保留 |
| [ObjectTypeIcon](../IconValue/API.md#ui-objecttypeicon) | 按业务对象类型选取预设图标 | 根入口 | — | 自由配置图标用 IconValueView | 保留 |
| [OutputSchemaEditor](../OutputSchemaEditor/API.md#ui-outputschemaeditor) | 维护结构化输出字段定义 | 根入口 | `OutputSchemaEditor` | 完整物模型用 MetadataEditor | 保留 |
| [PageBack](../PageBack/API.md#ui-pageback) | 以应用壳的返回策略触发导航 | 根入口 | `PageBack` | 带标题使用 PageHeader 或 DetailHeader | 保留 |
| [PageChrome](../PageChrome/API.md#ui-pagechrome) | 把局部页头内容投放到宿主预留区 | 根入口 | `PageChrome` | 普通标题用 PageHeader | 保留 |
| [PageHeader](../PageHeader/API.md#ui-pageheader) | 承载页面标题、说明、返回和操作 | 根入口 | `PageHeader` | 对象摘要用 DetailHeader | 保留 |
| [PageRouteView](../PageRouteView/API.md#ui-pagerouteview) | 协调路由视图、过渡与共享加载状态 | 根入口 | `PageRouteView` | 业务页用 FullPage | 保留 |
| [Parameters](../Metadata/API.md#ui-parameters) | 按类型解析参数编辑器 | `Metadata/components/Type/Parameters.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [PathSimplifier](../AMapComponent/API.md#ui-pathsimplifier) | 播放高德路线并控制轨迹导航 | 根入口 | `PathSimplifier` | 单位置用 SelectAMap | 保留 |
| [PermissionButton](../PermissionButton/API.md#ui-permissionbutton) | 按宿主授权禁用操作并承载提示或二次确认 | 根入口 | `JPermissionButton` | 只做动作排列用 TableActions，不能替代后端鉴权 | 保留 |
| [PlatformAddressSection](../PlatformSettings/API.md#ui-platformaddresssection) | 配置平台访问地址 | 根入口 | — | 完整配置用 PlatformSettingsEditor | 保留 |
| [PlatformAppearancePreview](../PlatformSettings/API.md#ui-platformappearancepreview) | 预览平台外观资源 | 根入口 | — | 正式修改用 PlatformAppearanceSection | 保留 |
| [PlatformAppearanceSection](../PlatformSettings/API.md#ui-platformappearancesection) | 编辑平台外观和品牌资源 | 根入口 | — | 只读预览用 PlatformAppearancePreview | 保留 |
| [PlatformMapSection](../PlatformSettings/API.md#ui-platformmapsection) | 编辑平台地图配置 | 根入口 | — | 选点用 SelectAMap | 保留 |
| [PlatformSettingsEditor](../PlatformSettings/API.md#ui-platformsettingseditor) | 装配平台设置并提交 | 根入口 | — | 已有设置状态只需布局用 PlatformSettingsLayout | 保留 |
| [PlatformSettingsLayout](../PlatformSettings/API.md#ui-platformsettingslayout) | 组合设置分区、错误和提交区 | 根入口 | — | 普通配置页用 SectionCard | 保留 |
| [Player](../Player/API.md#ui-player) | 按协议选择媒体播放器并公开播放控制 | 根入口 | `Player` | 画布与仪表盘用 DashBoardCanvas | 保留 |
| [ProSearch](../Search/API.md#ui-prosearch) | 为旧 columns 搜索接入历史记录、删除和重置 | 根入口 | `ProSearch` | 新列表用 ConditionFilter，历史弹窗只复用 AdvancedSearch | 重构兼容 |
| [ProUpload](../Upload/API.md#ui-proupload) | 兼容旧 modelValue 单图上传与裁剪 | 根入口 | `ProUpload` | 新单图用 ImageUpload，文件列表用 FileUpload | 兼容 |
| [QuickFilterSidebar](../QuickFilterSidebar/API.md#ui-quickfiltersidebar) | 把分组快捷项与 ConditionFilter 条件同步 | 根入口 | `QuickFilterSidebar` | 自由组合条件用 ConditionFilter | 拆分 |
| [RegistryComponent](../RegisterComponents/API.md#ui-registrycomponent) | 按 pageCode 与 code 合并本地注册项和插槽 | 根入口 | `RegistryComponent` | 远程模块加载用 RemoteComponent | 保留 |
| [RelationObjectCandidates](../AssetRelationEditor/API.md#ui-relationobjectcandidates) | 查询绑定关系允许选择的对象 | `AssetRelationEditor/RelationObjectCandidates.vue` | — | 普通对象浏览用 ObjectNavigator | 保留 |
| [RelationSelector](../RelationSelector/API.md#ui-relationselector) | 选择关系起点、方向和关联对象 | 根入口 | — | 只选对象用 ObjectNavigator | 保留 |
| [RemoteComponent](../RemoteComponent/API.md#ui-remotecomponent) | 按远程模块名、组件名与超时动态加载 | 根入口 | `RemoteComponent` | 同一运行时插槽扩展用 RegistryComponent | 保留 |
| [RuntimeMBeanExtensions](../RuntimeDiagnostics/API.md#ui-runtimembeanextensions) | 按注册的渲染器挂载诊断扩展 | 根入口 | — | 通用浏览用 MBeanBrowser | 保留 |
| [RuntimeMBeanOverview](../RuntimeDiagnostics/API.md#ui-runtimembeanoverview) | 展示 MBean 摘要、语义指标与历史 | 根入口 | — | 属性及操作明细用 MBeanBrowser | 保留 |
| [RuntimeMetricsPanel](../RuntimeDiagnostics/API.md#ui-runtimemetricspanel) | 组合诊断指标、采样时间和历史趋势 | 根入口 | — | 静态数值摘要用 MetricCards | 保留 |
| [SamplingIntervalControl](../RuntimeDiagnostics/API.md#ui-samplingintervalcontrol) | 选择允许的诊断采样周期 | 根入口 | — | 绝对时间区间用 DashboardTimeSelect | 保留 |
| [SaveFeedback](../Editable/API.md#ui-savefeedback) | 呈现就地保存反馈 | `Editable/SaveFeedback.vue` | — | 字段草稿用 InlineEditForm | 保留 |
| [ScaleItem](../Metadata/API.md#ui-scaleitem) | 编辑浮点精度 | `Metadata/components/Double/ScaleItem.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [SelectAMap](../SelectAMap/API.md#ui-selectamap) | 在地图上选择经纬度 | 根入口 | `SelectAMap` | 只展示地图用 AMapComponent | 保留 |
| [StatusPill](../StatusPill/API.md#ui-statuspill) | 按草稿、审核、发布等固定生命周期显示状态 | 根入口 | `StatusPill` | 任意业务状态用 StatusTag | 兼容 |
| [StringItem](../Metadata/API.md#ui-stringitem) | 输入字符串长度约束 | `Metadata/components/String/Item.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [StructureLink](../Metadata/API.md#ui-structurelink) | 定位复合结构配置 | `Metadata/components/Object/StructureLink.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [TagManagerSidebar](../TagManagerSidebar/API.md#ui-tagmanagersidebar) | 按 client 管理标签、分类和拖拽排序 | 根入口 | `TagManagerSidebar` | 只读筛选用 QuickFilterSidebar | 拆分 |
| [TermsCascader](../TermsCascader/API.md#ui-termscascader) | 编辑规则中的字段、操作符和值来源 | 根入口 | `TermsCascader` | 列表查询用 ConditionFilter | 保留 |
| [TermsCascaderGroup](../TermsCascader/API.md#ui-termscascadergroup) | 组合多个规则条件组 | 根入口 | `TermsCascaderGroup` | 单条件用 TermsCascader | 保留 |
| [TermsCascaderGroupItem](../TermsCascader/API.md#ui-termscascadergroupitem) | 维护一组规则条件的增删和逻辑连接 | 根入口 | `TermsCascaderGroupItem` | 整组编辑用 TermsCascaderGroup | 保留 |
| [ThingModelGroup](../Metadata/API.md#ui-thingmodelgroup) | 按分区组织模型项 | `Metadata/SectionEditor/ThingModelGroup.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [ThingModelRow](../Metadata/API.md#ui-thingmodelrow) | 显示单个物模型条目 | `Metadata/SectionEditor/ThingModelRow.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [ThingModelToolbar](../Metadata/API.md#ui-thingmodeltoolbar) | 提供分区工具栏 | `Metadata/SectionEditor/ThingModelToolbar.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
| [ThreadViewer](../RuntimeDiagnostics/API.md#ui-threadviewer) | 筛选线程状态和堆栈快照 | 根入口 | — | 完整 JVM 工作区用 JvmDiagnosticPanel | 保留 |
| [TimeSelect](../DashBoardCanvas/API.md#ui-timeselect) | 在画布运行时选择卡片时间区间 | `DashBoardCanvas/runtime` | — | 独立页面用 DashboardTimeSelect | 保留 |
| [TraceViewer](../RuntimeDiagnostics/API.md#ui-traceviewer) | 展示链路时间线与跨度详情 | 根入口 | — | 日志正文用 LogViewer | 保留 |
| [TypeSelect](../Metadata/API.md#ui-typeselect) | 在元数据编辑中选择数据类型 | `Metadata` | — | 完整类型配置用 MetadataTypeEditor | 保留 |
| [UnitSelect](../Metadata/API.md#ui-unitselect) | 选择属性计量单位 | `Metadata/components/UnitSelect/index.vue` | — | 设备模块深路径桥接，新代码用 MetadataEditor 或 MetadataTypeEditor | 兼容 |
