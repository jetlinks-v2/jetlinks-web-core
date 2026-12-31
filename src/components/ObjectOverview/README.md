# 对象概览与连续阅读

## 对象引用选择

`ObjectReferenceSelect` 在表单模式下只提交对象 ID。收起时保留本次选中的名称，外部传入的 `valueLabel` 优先。切换引用范围后清除原名称，重新展开时按当前权限获取候选。

`objectCapabilitiesApi(context)` 通过 `/relation` 读取业务类型和用途。共享视图统一使用 `/relation/object-views/shared`。业务调用方无需选择部署模块。动态配置、发现和管理页面保留各自的本体接口。

## 物模型映射

编辑器按模型展示采集数据、事件通知和远程控制。事件来自模型的 `events`，选源遵循关系的 `mappingKinds`。旧配置中的 `deviceEvent` 仍可回显，新增或改选事件写入 `event`。同一标识的属性、事件和动作可独立更改或移除。事件不进入读数和动作选择器，只有更改控制项才需要复核。

同结构事件沿用直接绑定。来源事件字段不同或有额外字段时，选择事件后可按目标字段选取来源，支持对象内的嵌套字段。可选字段可以留空。字段配置随同一成员的 `fields` 保存，键是目标字段 ID，值是相对于事件数据的来源字段 ID 数组。切换事件不会沿用上一个事件的字段选择。

同一次打开映射编辑器时，已保存的监测和控制配置按对象类型与 ID 合并查询名称，同一设备只读取一次模型。各用途分别保留原关系。混用多个来源的分组仅显示可见名称，不预选设备。切换编辑对象或重新打开时重新按当前权限读取。

在采集数据或事件通知中选择来源时，只有 `mappingKinds` 同时声明属性和事件，另一组也尚未配置时才会共用候选。切换来源不会改写已选成员。标识不一致的兼容候选仍可手动选择。宿主在写入关联期间传入 `busy`，可暂时禁用关闭和提交。未传时行为不变。

从托管关系选取来源时，`target.source` 和来源插槽的 `select` 可传入目录声明的 `relationId` 和 `mappingKinds`。选择器只向适用的成员组提供该来源。编辑器保存关系标识，在成员失效时提示重新选择。设备自身和原有直连调用可继续仅传对象引用。

从 `@jetlinks-web-core/components/ObjectOverview` 导入 `ObjectModelMapping`。传入 `target`（含原对象 `subject` 和可选来源 `source`）、已应用的 `types` 列表及支持 GET、POST、PUT 的 `request`。宿主负责授权、项目范围和可见性，收到 `close` 时卸载，收到 `saved` 时卸载并刷新详情。

宿主可在 `MappingType.revision` 传入当前声明修订。只有可编辑、原模型为空且无映射、继承、模板和自定义字段时，才预览新版可配项。取消不写入。显式保存使用新模型修订和原应用修订，冲突时重新核对。未传修订的调用保持原行为。用途目录 `usageTypes(usageId, cursor, signal, limit)` 允许调整页长，默认 50，按返回的游标继续读取。

组件按已应用的模型修订展示采集数据和可选的远程控制。宿主可传入 `target.location`、`readonly` 和 `source` 插槽。插槽接收 `kind`、`source`、`disabled` 与 `select`，宿主按当前权限提供候选，将选中的对象引用交给 `select`。采集和控制可以分别选来源。同组成员引用同一对象、同一关系且来源可读取时，自动选中该来源。多来源按行回显可见名称，不预选整组来源。单位按平台字典显示，字典不可用时显示原单位。

同一类型的多项更改按一个修订保存。提交前仅核对改动过的控制，提交不执行动作。保存冲突时保留选择，核对最新设置后再提交。同一成员经不同关系关联时分别识别，旧版来源类别按标准成员语义比较。只读模式不提供关联或写入操作。

## 模块扩展消费

`ObjectOperationPanel.vue` 实例提供只读的 `dirty` 和 `busy`。活动编辑器草稿、已接收且与初始参数不同的输入都会触发离开保护，恢复上次参数本身不触发。准备和执行期间由宿主拦截关闭与路由离开。可传 `lock-close-while-busy` 同步禁用面板关闭按钮。收到 `completed` 事件即可关闭，无需等待事件流结束。失败时保留离开检查。未接入的宿主沿用原有关闭方式。

业务页面仅需公共 `ObjectMemberValue` 与 `ObjectOperationDialog`：它们根据成员的原 type/providerId/kind/id 自动解析模块的 `objectPresentations.members`，显式 presentation 仍优先。能力 owner 注册内容组件，消费者无需导入其私有实现。`ObjectMemberViewProps/ObjectOperationViewProps` 是公共输入契约；参数使用字段渲染器，执行始终由公共面板沿原 runtime 完成。缺失或撤回注册回落通用组件，展示异常回落原值；自定义展示收到的声明密码字段先递归脱敏，不改写原数据。查询扩展、分区和对象详情继续使用既有 ObjectPresentation 契约。

整页扩展沿 `@jetlinks-web-core/components/ObjectPage` 的注册与生命周期契约，不替代数据能力和原操作协议。

细粒度展示支持 `ObjectPresentation.businessTypes`，只匹配宿主明确选择的业务类别，不改变原对象身份或权限。成员、字段、分区、参数、结果和整页共享 `ObjectValueContext`：包含原对象、当前类别、模型、分段路径、实际读取模式及 active/preview/readonly。关联到另一对象不继承原类别，后代不能放宽宿主的预览、只读或暂停状态。纯呈现组件不额外读取或自行订阅。

业务模块在原注册中心组合原子渲染器与语义选择，例如 `fieldRenderers: { reading: { valueTypes: ['double'], display: Reading, editor: ReadingEditor } }`，以及 `objectPresentations: { meter: { typeId: 'device', businessTypes: ['waterMeter'], fields: [], values: [{ semanticType: 'metering:reading', renderer: 'metering/reading' }] } }`。来源字段必须明确声明语义；字段名和显示名称不参与推断。

`ObjectRecordContent` 提供原 record 扩展的公共宿主及标准回退，保留原记录身份与业务主体，元数据可用时先脱敏。`ObjectPresentation.links` 按规范关系两端类型及关系 ID 注册只读内容，`ObjectLinkView` 保留默认身份、角色、上下文、原记录和有效期；不要求注册关系维护器。图摘要使用同一解析器，失败只回退局部内容。事件声明与发生记录分别展示，这些入口不新增实时订阅、存储或业务状态机。

嵌套字段复用 `objectPresentations.values`：按字段或值类型明确声明的 `semanticTypes` 匹配 `{ semanticType, renderer: 'moduleId/key' }`，值展示和编辑统一使用 `fieldRenderers`。`sections.layout` 可选 auto/fields/readings/table，`sections.component` 只替换正文，外壳、授权读取、失败状态及操作仍由宿主负责。自定义组件收到的值先按原 schema 递归脱敏，未知字段保留在通用详情中。显式编辑器缺失、不兼容或失败时保留草稿并阻止提交；只读内容仍可回退标准展示。

操作配置沿成员的 `configuration` 声明可选组件、输入及 `describe`；`describeObjectOperation` 只细化已选原成员的结果模型，不执行动作、不修改原 Provider 或成员身份。业务模块只注册自己的配置与展示，消费者引用公共对象能力。

文件值沿平台 FileInfo 的 ID、名称和公开元信息保存，以普通 object 的 `semanticTypes: ['file']` 声明；查看时解析授权地址，不持久化访问凭证。公共文件输入复用原上传组件，上传中或失败沿 FormRenderer 自定义编辑槽的 `setError(message?)` 阻止确认，失败替换保留原值；错误不进入数据草稿。

默认结构展示按 schema 保留字段顺序和原始标识；布尔数组用有索引的状态矩阵，对象数组仅在声明公共元素 schema 时用表格，其他集合有界逐批展开。`Presentation` 的 primary/icon/hideWhenZero/attention 沿公共元数据解释，完整详情保留原值；观测时间和质量仅沿已声明字段路径读取，不用刷新时间代替采样时间。

## 对象操作与本次参数

`ObjectParameters` 接收原字段模型和本次 `modelValue`，直接使用 FormRenderer 的阅读、原位编辑及整组校验。普通文本和数字沿 Enter/失焦接受、Esc 取消，不铺整行输入及取消/完成；日期和枚举使用标准选择器。只有引用、数组/结构和密码等真实差异使用原扩展。局部完成通过 `update:modelValue` 接受本次参数；`accept()` 调用公共 collect 接受尚在编辑的值，成功返回原协议参数，失败返回 undefined 并保留错误，宿主必须停止查询或 prepare。组件不执行业务写入。布尔原始值、枚举翻译、时间及高精度数值通过原元数据适配保留；已授权候选仍由来源提供。

`ObjectOperationDialog` 为概览和数据分区提供同一弹层，接收 `entry/object/runtime` 并转发 `close/operation`。页面通过 ObjectContentGroup/ObjectReadingView 的 `openOperation(entry)` 持有当前操作，卡片随断点重排时不会卸载草稿；独立分区未提供宿主时使用本地弹层。复杂结构使用较宽内容区域，切换对象或操作成员时关闭旧确认；特殊参数沿字段渲染器扩展，结果沿成员组件扩展，不替换公共执行面板。独立使用 ObjectOperationPanel 的宿主同样应接入 close。

`ObjectOperationPanel/useObjectOperation` 沿原 prepare/confirm/execute：无本地参数时只自动准备，不自动执行；返回调整保留输入并重新准备。配置中的固定/动态绑定保留，用户填写的同形对象按字面数据传递。实际目标及已解析输入保留到回执展示，再次操作重新求值，不把旧结果变成绑定。回执复用 ObjectMemberValue 的原模型、流输出及脱敏；completed 只表示原操作流结束。关闭释放 UI 观察，不承诺撤销已下发动作。

操作宿主仅在明确确认提交后保存未配置绑定的普通 JSON 参数，按用户、项目/部署、对象和动作隔离。配置或输入模型变化使旧偏好失效；密码及包含密码的结构、只读字段和未声明值不保存。恢复只形成可见草稿，保留原核对流程；支持清除，缺少身份或存储失败不影响原操作。每个作用域至多 32 项、单项 32KiB，无全局内存缓存；查询宿主不自动获得操作记忆。

## 模型查看

`ObjectModelView` 接收原 `ObjectProviderModel[]`，按来源呈现属性、明确查询、明确动作、事件及未分类功能，复用只读 MetadataSectionEditor。事件仅描述类型与载荷，不加入值轮询或动作执行。组件不发请求、不维护另一份模型；宿主可复用 `useObjectCapabilities.models` 的既有模型读取。概况中的值性质只显示原声明的 valueKind，不推断实测、有效或业务完成。

`context` 和 `actions` 插槽将宿主的查看范围、资源选择和刷新放入同一工具区；默认插槽可承载原加载、错误或空态，未提供时保留模型成员正文。单来源直接显示名称，多来源才显示选择器。模型语义使用公共 `MetadataSemantics` 的只读 `compact` 摘要，按需展开原声明，不改变模型或来源选择。

公共入口：`@jetlinks-web-core/components/ObjectOverview`。对象身份、模型、数据和动作沿 `src/object-capability/` 消费原业务来源；展示组件不创建 HTTP 请求或第二份数据权限。

对象引用使用对象图标与名称链接呈现，按原 `open` 事件交给宿主导航，不在字段值末尾混入方向箭头。可访问名称仅为对象名称／标识；悬停和聚焦提示保留完整名称及标识。不可用目标和编辑预览保持禁用，不改变来源授权。`ObjectDataTools.compact` 同时收紧图标入口与控件间距，停靠判断继续按实际宽度进行。

数据概况搜索匹配完整成员集合中的名称、单位和来源，再按阅读批次呈现；搜索与清空不改变成员绑定，筛选期间的滚动不会覆盖原阅读位置。自动更新沿同一实例的按来源批量读取，复用公共采样周期控件；后台页签、隐藏页面、编辑及卸载暂停，更新失败保留上次值并提示失败，查询时刻不冒充采集时间。

阅读分区通过 `visible` 事件上报当前可见批次；公共概览与资源浏览复用 `useObjectReadDemand` 合并当前对象、当前页面的需求。折叠、屏外及预览数据不发起读取。属性若声明 `dataAccess.prepare`，交互宿主先按“来源 + 准备命令”合并执行其无参数 query，再读取原属性；同来源不同产品的准备失败相互隔离，切换对象取消旧请求。模型发现、普通属性和指标调用不自动准备。

来源在 relation 的 `expands.dataAccess` 声明历史／聚合命令及操作、输出类型和条数限额后，数据项才显示“历史与统计”。界面使用原绑定及同来源命令，保留时间、缺值、原始精度与单位，历史翻页和区间统计均由来源执行。`dataAnalysis` 用途声明对象集合分析的原参数角色，界面按声明绑定公共时间范围，其余参数沿原模型；来源可经 `ObjectPresentation.members` 提供结果呈现，`typeId: '*'` 为所有对象类型提供成员级默认呈现，精确类型的呈现优先。

业务展示统一通过 `moduleRegistry.objectPresentations` 注册。`ObjectPresentation.sections` 使用稳定 `id`、本地化 `label`、`members`（同来源／成员种类，可指定成员 ID）及规范关系身份 `relations` 组织分区；可选 `surface: summary/detail/both` 声明紧凑宿主使用的摘要分区，未声明时保持既有行为。不按显示名称或业务字段猜测分组。分区声明只负责分组与绑定，宿主统一呈现外壳和正文。成员级 `members.component/label` 与记录级 `record.component` 仍可独立使用，未注册时无需补组件。

`useObjectPresentationRegistry` 统一投影注册；成员按选择的目标对象类型匹配，精确类型优先于 `typeId: '*'`；同等精确的重复注册记录冲突并回退通用展示，不由模块顺序或引用对象的属性顺序决定。成员精确 ID 绑定优先于同来源分组，等精确分区重叠时保留通用组。组件加载／渲染失败也保留原值及错误反馈，读取失败与缺值不进入业务组件；后台更新失败保留旧值及宿主错误提示。分区外壳、检索、历史、动作与运行时由宿主持有，业务正文不再嵌套另一张外壳卡片。

成员正文组件接收 `{ member, value }`，其中 `value` 是一个目标对象的属性值或查询流的一次输出；查询端点的外层结果集合由公共层展开，属性数组及输出中的数组保持整体；不接收传输层的 `ObjectCapabilityValue` 或加载状态。宿主可显式传入可选 `live` 上下文，说明后续持续采样会到达；有限读取不应永久等待第二个样本。未声明 live 时保持既有参数兼容。概览和查询面板共用 `ObjectMemberValue`，由宿主解包、标识目标并展示限制；业务组件渲染失败时保留原值的通用展示和不可用反馈。可选 `actions` 插槽转交给支持该插槽的成员正文组件，由其布局现有的只读入口；正文组件失败或值为空时，公共回退仍保留该入口，不改变数据查询与授权。

`ObjectCapabilityPicker` 返回原 `ObjectMemberSelection`，用于选择页面中的成员投影。`ObjectContentValue` 公开接受 `ObjectContentEntry`，复用当前/关联值、来源元数据、加载和失败反馈。关联对象名称通过 `open` 交给宿主导航；`preview` 保留静态名称。

仪表盘中的 `sectionId/sectionMembers` 只保存来源绑定，组件与实例值不持久化；未装配展示模块时仍能沿绑定读取并通用呈现。显式查询只在用户绑定后加入分区，不因同来源分组而自动执行全部函数。`ObjectContentGroup appearance="embedded"` 可在已有分区内呈现摘要，保留原状态、引用、历史和动作链，不重复卡片标题与外框。

历史与区间统计使用“图表／表格”切换，数值默认只显示图表，非数值显示表格；不在图表下同时展开全部记录。枚举即使使用数字编码也保留状态语义，不生成数值趋势。两种视图共用已读取样本与来源分页，切换不产生新查询。表格列名沿数据项名称，值、状态与单位复用 `ObjectDataView`；图表单位也沿公共单位登记表解析。

数据查询与参数选项分别复用 `useDiagnosticQuery` 的请求生命周期；查询不会取消选项加载，各自失败在各自入口重试。续页失败保留已读取数据并重试原页，成功提交后才推进页码。对象范围截断提示与历史是否有下一页分别表达。公共时间控件按来源预算调整间隔，数据项切换范围即查询，原参数表单在提交时执行。
自动更新间隔以宿主传入值为准，暂停后保留最后一次有效间隔；宿主恢复或调整间隔时，控件显示与实际更新周期保持一致。
历史面板以选择身份定位当前成员，不保留打开时的成员快照；模型变化同步到已打开面板，移除成员时关闭。`useObjectCapabilities.getRuntime` 保持响应式读取，运行时替换会通知消费它的查询与关联读取；关联读取取消旧请求并隔离旧结果，不要求选择或就绪状态同时变化。

成员呈现可选声明 `isEmpty(value)`，供紧凑宿主判断非空对象是否仍呈现为空态；未声明时按 null/undefined 判断，合法 0 和 false 不视为空。判定由呈现 owner 提供，宿主不识别具体业务字段。

## 标准阅读与保存页面

分区内部沿模型声明或保存的成员顺序呈现；当前值变为可用、缺值或失败时原位更新，不按实例值是否存在重新排序。

`ObjectOverview` 在没有选中保存页面且不编辑时，使用 `ObjectReadingView` 按语义展示默认成员。每个分区先呈现 20 项，滚动接近底部时再追加 20 项直到完整呈现，不需要“查看全部／收起”。已有值、缺值和失败均保留；呈现批次不改变成员选择、属性读取请求或持久化，也不代表属性接口具有分页能力。保存的页面与编辑继续使用原仪表盘和持久化格式。模型加载、保存页面读取失败、单个来源读取失败分别保留对应反馈，外部记录插槽仍可用。

| 公共能力 | 输入与用途 |
| --- | --- |
| `ObjectReadingView` | `entries`、可选分区 `labels`、`preview`、原 `runtime`；优先以观测为主区，没有观测时以资料或状态为主区；其他语义分区位于资料侧区，`context` 插槽全宽放在下方。复用 Ant Design Card 构成明确面板，窄容器纵向排列 |
| `ObjectContentGroup` | 原卡片默认不变；`appearance="section"` 的观测使用平台 Ant List／ListItemMeta，无表头，以名称、当前读数和单位成对呈现，来源为辅助信息；资料仍为字段网格。列表字体、行距和分隔沿平台组件，数值／状态／时间／引用按元数据呈现。两种外观复用 `ObjectContentValue` 的引用、动作、失败重试与展示扩展链；`actions` 插槽承载分区级动作 |
| `ObjectDataView` | `value`、原 `metadata`、`state`、`compact`、可选 `emptyText`；保留合法 0/false/空字符串与缺值的差异 |
| `ObjectDataView.compact` | 标量保持单行，数值优先按 schema.scale 展示，否则最多 2 位小数、整数不补零；绝对值小于 0.01 的非零值保留 2 位有效数字。与通信速率、字节共用 formatCompactNumber；悬停标题保留完整原数值，不改变原值或计算精度。枚举沿声明的 text/textI18n 显示，密码不进入标题 |
| `ObjectDataView.defaultExpanded` | 结构值的初始展开状态。数组与结构按需展开，每次追加 20 项直到完整可见；保留总项数，不静默截断 |
| `ObjectOverview.title` 插槽 | 默认标题的公开替换入口，供当前对象资料等上下文组合复用；不改变数据与动作状态 |
| `ObjectContentEntry` | 与 `ObjectContentGroup`、`ObjectReadingView` 一同公开，消费者不必深导入组件内部文件取得类型 |

连续阅读依据 `objectMemberContentGroup` 的声明语义，不按业务类型 ID、字段名或数值类型猜测分区。卡片之间使用仪表盘间距，内部不使用 Splitter。双列比例为 1.65:1，侧区至少 224px；容器不超过 620px 时纵向排列。默认分区按自然内容与可用高度排版，长内容在分区内滚动。滚动区可通过键盘访问，名称与读数成对呈现；宿主可通过 `layout.positions`／`update:layout` 保存呈现批次和滚动位置，组件自身不存储数据。自定义展示只接收成功且非空的值；加载、失败与缺值由公共组件保留真实状态，不能被自定义内容掩盖。引用优先显示解析后的对象并转发 `open`，动作仍沿原准备、确认和执行回执链路。

本体资源浏览的默认概览直接复用 `DashBoardCanvas`，与保存页面和调整模式使用同一栅格和 `ObjectContentGroup` 卡片。默认资料、状态和引用通过 `contentGroups` 合并到上方的可展开资料带，收起时保留原引用入口；数据概况全宽展示，按容器宽度自动排成一列或两列。用户保存的坐标保持原格式，原 `contentGroup` 与显式 `selections` 继续有效。`appearance="section"` 的卡片以分配高度滚动；可展开资料带只回传不依赖分配高度的自然正文尺寸，避免画布高度反馈。

阅读容器沿用宿主底色，不额外铺灰底；内容卡片与平台 Ant Card 共用 `--bg-trans-8` 表面色。观测列表不添加重复列头或吸顶层。字段说明与来源合并到可聚焦的提示入口，同名字段仍就近显示来源；普通资料卡不再另占底部来源栏，避免小卡片中的字段值被挤出阅读区域。

当前属性读取接口没有投影采集时间，列表底部明确显示“数据时间暂不可用”，多来源时各条仍可辨认来源；不以客户端刷新时钟伪造采集时间，也不添加无来源的趋势或健康结论。默认标题为“数据概况”，用户已保存的自定义标题不被改写。身份来源只有标识、缺少展示名称时，模型 API 使用既有类型目录的 `i18nName/name` 补充本地化名称；原 providerId 与显式来源名称保留，名称查询失败不阻断模型读取。未来来源提供时间契约时，由属性读取 owner 扩展状态投影，再接入展示。

## 类型与结果边界

`ObjectReferenceSelect` 录入单个字符串对象 ID，支持搜索、滚动续页、缺失目标保留与取消；只发出 ID/null，由原表单提交。`ObjectSelectOption` 复用 `SelectOption`、统一对象图标与业务 `ObjectPresentation` 概要，既供引用字段也供关联维护候选使用。`PropertyReferenceMapping.displayProperty` 可声明目标 Provider 和属性；展示读取沿原授权接口，失败时回退对象名称，0/false 保留原语义。它与源对象配套名称字段 `labelProperty` 的含义不同。以上组件不创建关系，不自行写入配置。

- 枚举优先使用原模型标签，兼容序列化的枚举键；布尔保留自定义文本，否则显示“是/否”。数值单位复用共享单位能力，日期沿现有类型格式化。
- 紧凑数值默认最多两位小数，显式 scale 优先。旧来源类型缺失时，仅真实数值使用该回退；声明文本及未知类型的数字串不被猜成数字。已声明数值类型的十进制字符串可用于展示格式化，超安全整数与下溢值保留原文，完整原值仍保留在标题中。
- 空数组和空结构明确显示项数；较大集合展开后有“显示更多”，每次有界追加，所有原值都可查看。
- 密码类型先脱敏，再判断结构或集合，避免对象/数组形态绕过密码掩码。HTML 仍由 Vue 文本插值转义。
- 动作确认参数和结果显式使用 `defaultExpanded`，保证参数、拒绝结果和告警可直接核对；请求完成仍不代表业务成功。
- 组件转发 `open`、`retry`、`operation`，预览模式禁用关联进入及动作。原运行时和业务 owner 继续负责权限、目标快照、取消与执行结果。

原生 `geoPoint` 值使用经纬度文本和按需地图展示，仅接受值类型声明及合法坐标；保留显式业务值展示器的优先级，不从普通对象字段形状推断位置。地图复用平台 AMap 配置。
