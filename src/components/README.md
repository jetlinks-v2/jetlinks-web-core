# JetLinks 公共组件选型与架构

从任务选一行，再打开[基础组件](base/README.md)、[通用业务组件](business/README.md)或[布局](../layout/API.md)中的同名条目；整页装配与布局/弹窗蓝图见[标准页面规范](../../docs/design/标准页面规范.md)。旁边的 `API.md` 给出导入、全局名、Props、Emits、Slots、Expose、最小调用和实际引用。需要追踪使用模块、风险或内部实现时查[逐项治理清单](../../docs/组件治理清单.md)。迁移旧页面先看[兼容与退出清单](../../docs/公共能力迁移清单.md#第二阶段处置与退出条件)。

## 场景选型矩阵

表中写具名导出。默认从 `@jetlinks-web-core/components` 导入。标有“目录”的能力按链接中的公开路径使用。Ant 标签沿用宿主注册。下表同时给出同类组件保留、可合并和不再扩展的理由。

| 开发场景 | 首选 | 可选 | 组合条件与差异 | 避免 |
| --- | --- | --- | --- | --- |
| 标准管理列表 | [ResponsiveToolbar](ResponsiveToolbar/README.md)（目录） + [ConditionFilter](ConditionFilter/API.md) + [ProTable](base/ProTable/API.md#ui-protable) | a-table | 常规单栏分页优先组合，纯表格显式传 `mode="TABLE"`；纯静态少量行直接用 Ant | 新页套用绑定旧权限后缀和弹窗的 CrudTable |
| 大数据与树表 | [VirtualTable](base/VirtualTable/API.md) | ProTable 的 TREE 模式 | 已有数据、稳定行键、确定高度时用窗口渲染，树表复用同一实现 | 为几行数据增加虚拟化，或同时自行切片 |
| 卡片列表 | ProTable 的 CARD 模式 + [CardBox](CardBox/API.md#ui-cardbox) | ResponsiveGrid + EntityCard | 前者共享分页和勾选，后者用槽自排实体摘要 | 在卡片内再次请求整行数据 |
| 无限滚动与展开 | [StreamList](StreamList/API.md) | [VirtualScroll](VirtualScroll/API.md) | 有下一页、失败重试和初次加载时用前者。固定行高及单条展开用后者 | 用 Scrollbar 代替虚拟渲染 |
| 独立分页 | [CorePagination](CorePagination/API.md) | a-pagination | 跨页大小、未知总量和默认值与表格一致。纯局部控件用 Ant | 外层分页与表格同时请求 |
| 表格内编辑 | EditTable + EditTableFormItem | InlineEditForm | 行内多列校验用前者，单对象分组保存用后者 | 复用 Metadata 目录的同名表单项 |
| 树形数据 | [AutoTree](AutoTree/API.md) | a-tree、[NavigationTree](NavigationTree/API.md) | 前者适配可用高度并转发 Tree 能力。需要关键字、路径保留和节点动作时用导航树 | 在每页重复计算树高 |
| 自动执行对象操作 | [ProcessEditor](ProcessEditor/API.md) | ObjectTargetPicker、RelationSelector | 由宿主提供当前对象和可引用值，步骤确认后更新草稿，保存前复核 | 用即时执行弹窗代替配置 |
| 业务对象定位 | [ObjectNavigator](ObjectNavigator/API.md) | ObjectReferenceSelect、RelationSelector | 对象类型与来源驱动导航，字段引用用选择器，关系链需要方向与端点 | 普通树依赖对象查询协议 |
| 通用条件与回显 | [ConditionFilter](ConditionFilter/readme.md) | QuickFilterSidebar、ConditionOptionPanel（目录） | 筛选条统一字段、操作符、远程补值。侧栏同步快捷条件，特殊输入用 value-editor | 用查询态覆盖用户输入，重复拼接 like 通配符 |
| 历史搜索与规则 | 维护旧列协议用 [ProSearch](Search/API.md#ui-prosearch) | AdvancedSearch、TermsCascaderGroup | ProSearch 提供用户历史，AdvancedSearch 接收自定义历史回调。规则用 TermsCascader 编辑操作符和值来源 | 直接互换历史分组、筛选草稿和规则表达式 |
| 资产归属 | AssetOwnershipCondition 或 createAssetOwnershipField | AssetDimensionPicker | 查询上下文由模块声明，维护绑定需显式注册 assetRelationMaintainer | 把可读范围推断成可维护范围 |
| 业务详情 | [DetailWorkspace](business/DetailWorkspace/README.md) + [DetailActionMenu](business/DetailWorkspace/README.md) + [DetailHeader](DetailHeader/API.md#ui-detailheader) + SectionCard + KvGrid | ObjectOverview、TabsCard、createDetailAsyncTab | 标准顶栏页签详情页统一用 `DetailWorkspace` 承载返回、加载/404/错误态、页签与离开守卫，动作收口用 `DetailActionMenu`，异步分包页签用 `createDetailAsyncTab` | 重复手写详情外壳、在弹窗外直接堆叠多个破坏性按钮、或用实体列表卡片代替全部区块 |
| 摘要和统计 | CardSummary、CardStatus、CardStatistic | CardSuggestion、CardToggle、MetricCards | 明确的数据结构复用 CardBox 子族，推荐动作、开关各有事件。并排数值用 MetricCards | 用一个大卡片的模式开关容纳所有结构 |
| 描述与容量 | [SectionCard](SectionCard/API.md)、ContentPanel | AmbientCard、BasisSection | 有标题和操作用 SectionCard，填充滚动容器用 ContentPanel，纯背景或表单分段用其余两者 | 多层嵌套带背景的卡片 |
| 新增编辑 | `a-modal` + `a-form` 或 [EditDialog](EditDialog/API.md) | [JlDrawerShell](JlDrawerShell/API.md)、FormRenderer | 复合表单与异步回填优先 `a-modal + a-form`（详见[标准页面规范](../../docs/design/标准页面规范.md)）；短 schema 弹窗核验 `EditDialog` 提交锁与会话契约 | 只为包一层 a-modal 新建组件 |
| 单字段编辑 | [InputEditable](Editable/API.md#ui-inputeditable) | Editable、FormItemEditable、InlineEditForm | 文本用前者，选择或时间用 Editable，FormItemEditable 提供 Form 校验。分组逐项异步保存用 InlineEditForm | 取消和失焦都触发写入 |
| 多语言输入 | I18nTextField、I18nTextEditable | I18nTextDialog + I18nInputTrigger | 主值和翻译集合同时受控，独立翻译入口用弹窗 | 切换语言时丢掉其他语言 |
| 权限与操作 | [PermissionButton](PermissionButton/API.md) | [TableActions](TableActions/API.md)、PageActions、BatchDropdown | 权限与确认在按钮。行菜单用 TableActionsItem.common 控制常驻，页头用 PageActions，批量按选行状态处理 | 仅隐藏按钮就视为后端已授权，或给容器重复配权限 |
| 确认与弹层 | JlConfirmDialog 或 PermissionButton.popConfirm | a-popconfirm、DragModal、ConfirmModal | 统一受控确认、单次按钮确认、局部轻确认、可拖窗口分别使用。ConfirmModal 限旧触发器 | 双重确认、在展示层直接执行删除 API |
| 图文选择 | [CardSelect](base/CardSelect/API.md) | [IconCardSelect](CardSelect/API.md#ui-iconcardselect)、SelectableListCard | 通用卡片用 itemRender，需图标、副标题、方向与可清空用网格。受控单行用 SelectableListCard | 认定两个卡片的 select 参数相同 |
| 按钮与复选 | `a-segmented`、CheckButton、GuardedCheckButton | SwitchGroup、ChipGroup、a-checkbox-group | 带「全部」项的列表状态分段优先 `a-segmented`（继承项目壳胶囊视觉）；可取消单选、异步拦截、计数切换、多选分别处理。CheckboxGroup 限默认含 view 的授权表单 | 把全局 CheckButton 当成具名 CheckButton |
| 状态与枚举 | [StatusTag](StatusTag/API.md) | BadgeStatus、StatusPill | status 传展示语义，徽点按 statusNames 映射，固定发布生命周期才用 StatusPill。后端枚举展示 text，比较和提交 value | 直接渲染枚举对象，按翻译文案判色 |
| 元信息和文本 | [EntityNameLink](base/EntityNameLink/API.md)、MetaChip、Ellipsis | AppTag、SelectionSummary、AutoFitText | 表格/卡片可下钻主名称用 EntityNameLink（悬停字色不变、底部左起等宽下划线）；单属性、截断文本、应用名、溢出计数和字号缩放分别使用对应组件 | 为静态标签新增业务状态枚举，或手写列表主名称悬停变蓝样式 |
| 加载、失败与空态 | a-spin、a-alert、[CloudEmpty](CloudEmpty/README.md)、[DetailWorkspaceSkeleton](business/DetailWorkspace/README.md) | PageRouteSkeleton、SkeletonText（目录）、[CardGridSkeleton](CardGridSkeleton/README.md)（目录）、Empty | 异步失败保留重试；成功后按已提交搜索决定新增槽；列表进详情骨架复用 `DetailWorkspaceSkeleton`（路由 `meta.routeLoadingComponent` 需配 `routeLoadingOnQueryChange: false`）；卡片网格列表加载复用 `CardGridSkeleton` | 加载或失败时显示空数据和新增 |
| 页面、标题与布局 | [FullPage](../layout/API.md) + PageHeader | PageChrome、PageContainer、PageBack | FullPage 管可用高度。标题投放宿主用 PageChrome。PageContainer 依赖 ProLayout 路由上下文。区块短标题用 TitleComponent | 重复套壳、两个返回键、多个整页滚动容器 |
| 主从工作区 | ResponsiveSplitter + SplitterPane | EqualHeightColumns、Splitter、SegmentPanel、SlantedTabs | 窄屏折叠、等高工具栏、固定分栏、分段、工作区页签按需组合 | 仅切换内容就创建新的全局布局 |
| 图标与图片 | AIcon、SvgIcon | IconValueView、IconValueEditor（目录）、IconLibrary、Image | 字体、打包 SVG、持久化图标值、图标选择、普通图片各有不同输入 | 将任意外部 URL 当作字体脚本加载 |
| 文件与图片上传 | [FileUpload](Upload/API.md#ui-fileupload)、ImageUpload | ProUpload、a-upload | 文件列表与下载、图片裁剪分别保留。旧单图 modelValue 用 ProUpload，两条裁剪路径共享上传 hook | 绕过项目、边端请求头和上传进度机制 |
| 批量导入导出 | [BatchImport](BatchImport/API.md) | downloadBlob、downloadFileByUrl、downloadJson | CSV/XLSX 模板和流式进度用导入弹窗。导出由模块服务准备文件，utils 触发下载 | 把导出也塞进上传控件，复制 Blob 生命周期 |
| Markdown 与代码 | [MarkdownPreview](MarkdownPreview/API.md) | MarkdownEditor（目录）、Markdown、CodeBlock、MonacoEditor | 只读正文经清洗。编辑器含附件上传。依赖 source 插件时保留 Markdown。代码阅读与编辑分开 | 把不可信 HTML 直接交给展示槽 |
| 图表、时间与数值 | Echarts、DashboardTimeSelect、ObjectDataView | a-date-picker、v-time-format、ValueItem、MetadataValueItem | Echarts 已管理尺寸与销毁。时间范围、单日期与时间戳显示分开。对象值依元数据处理精度、单位和枚举 | 引入未迁入的 TimeFormat，或把 0 和 false 当空值 |
| 动态表单与运行时扩展 | FormRenderer、[entity-form](../entity-form/README.md) | RegistryComponent、RemoteComponent、DashBoardCanvas（目录） | 声明式表单、模块贡献字段、本地插槽、远端组件、仪表盘目录各有注册协议 | 直接导入其他模块的私有组件、API 或 store |

## 一个管理页如何接线

页面从自己的 hook 获取下列值。权限码、请求、固定归属条件、路由 q 和错误重试均由该模块提供。完整分型、工具栏槽位（如单栏刷新须放 `#actions`）与弹窗规范见[标准页面规范](../../docs/design/标准页面规范.md)。示例用具名导入，`ResponsiveToolbar` 按公开目录路径导入，已全局安装的模板可用 `JProTable`、`JPermissionButton`。宿主列表有标题槽时将标题放在自己的 `PageHeader` 中。

```vue
<script setup lang="ts">
import { FullPage, ConditionFilter, ProTable, PermissionButton, CloudEmpty } from '@jetlinks-web-core/components'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import { useList } from './useList'

const { tableRef, fields, draft, query, fixedScope, submittedTerms, apply, columns, loadPage, loadedSuccessfully, error, failed, retry, create, canCreate, labels } = useList()
</script>

<template>
  <FullPage flex>
    <ResponsiveToolbar>
      <template #search>
        <ConditionFilter v-model="draft" :fields="fields" @change="apply" />
      </template>
      <template #actions>
        <PermissionButton type="primary" :has-permission="canCreate" @click="create">{{ labels.create }}</PermissionButton>
      </template>
    </ResponsiveToolbar>
    <a-alert v-if="error" type="error" show-icon :message="labels.failed">
      <template #action><a-button size="small" @click="retry">{{ labels.retry }}</a-button></template>
    </a-alert>
    <div class="management-list__results">
      <ProTable
        ref="tableRef"
        mode="TABLE"
        row-key="id"
        :columns="columns"
        :request="loadPage"
        :params="query"
        :default-params="fixedScope"
        :body-style="{ padding: 0, background: 'transparent' }"
        @request-error="failed"
      >
        <template #emptyText>
          <div>
            <CloudEmpty v-if="loadedSuccessfully && !error" :search="submittedTerms" :search-name="labels.object">
              <!-- 无数据且允许新增时复用同源新增按钮模板（筛选无结果时不渲染） -->
            </CloudEmpty>
          </div>
        </template>
      </ProTable>
    </div>
  </FullPage>
</template>
```

在模块 hook 中用 `ConditionFilterChangePayload` 约束 apply。仅将 `payload.filter.terms` 作为已提交查询，页码复位到 0。URL 用 `encodeConditionFilterQuery` 和 `decodeConditionFilterQuery` 保存与恢复可编辑条件。固定条件放 `defaultParams`，不要计入搜索空态。让 `ProTableRequest` 第二参数中的 `{ signal }` 传至模块 API。结果容器设置 `flex: 1 1 0; min-width: 0; min-height: 0; overflow: hidden;` 将滚动收敛在表体内部；表格已监听参数变化并管理 loading，避免 watch 再请求一次。`#emptyText` 外包一层 `<div>` 防止加载或失败时回退默认空态；失败时只展示一次错误，retry 清理错误后区分当前页刷新（调用 `tableRef.value?.reload()`）与新筛选首页失败重试（重新触发首页查询，避免 `reload()` 沿用上次成功页码）。有勾选与外部批量条时补充 `:row-selection` 与 `:alert-show="false"`；新增入口需要同时出现在空态时用可复用模板共享按钮和权限。

## 公共组件首屏加载

- [ProTable](base/ProTable/ProTable.vue) 合并请求和外部加载态。无数据时默认显示 6 行或 6 张卡片骨架，跳过 `#emptyText`。用 `skeletonRows` 调整数量。已有行或设置 `:skeleton="false"` 时使用单层 Spin。外部传入 Spin 配置时尊重 `spinning: false`。
- [FullCalendar](FullCalendar/useCalendarEvents.ts) 首次加载显示工具栏和七列网格骨架，失败时可重试当前月份。
- [PlatformSettings](PlatformSettings/PlatformSettingsLayout.vue) 的详情与初始化表单共用骨架，地址区跟随 `base-path` 显隐。无编辑权限时，详情页保留禁用的编辑按钮并提示原因。

在 core 运行 `node --test tests/componentLoading.test.mjs tests/platformSettings.test.mjs`，47 项通过。Chromium 配合模拟接口覆盖加载、刷新、空态、重试、权限和项目壳样式，并检查 960px 浅色与 3840px 暗色下的中英日工具栏布局和减少动态效果设置。`pnpm typecheck:shared-ui` 通过，`pnpm test:shared-ui` 的 16 项通过。

`pnpm test:components` 通过 299/300 项，已有文件地址服务跨层依赖导致分层断言失败。`pnpm check:components` 和 `pnpm docs:components` 还受其他组件缺少职责及调用说明影响，以上三个组件的 API 文档已按生成器单独核对。`pnpm exec vue-tsc --noEmit -p tsconfig.json --pretty false` 报告 173 条诊断，未涉及本次改动。core 无独立 lint 脚本。集成构建由协调者统一执行，真实登录及后端联调待验收。

## 文件、依赖和注册边界

| 层 | 当前位置和新代码落点 | 约束 |
| --- | --- | --- |
| 基础组件 | [base/index.ts](base/index.ts) 是轻量控件，[base/controls.ts](base/controls.ts) 收口宿主通用控件。新实现放 base/名称 | 受控输入、槽、状态和语义事件。可组合 Ant、样式、i18n、纯转换和局部 hook，不读业务 API、store、菜单编码或 business |
| 平台业务 | [business/index.ts](business/index.ts) 按平台职责导出，新增放 business/名称 | 可组合基础层。通过 hook、显式回调、上下文或注册表获取平台能力。编辑、权限、历史、资产和对象协议不下放到通用输入 |
| 旧平铺目录 | 现有 CardBox、ConditionFilter、TableActions 等保留原路径，按两层索引唯一归属 | 现有目录有生产深导入、动态注册、测试和异步边界。不复制实现，不增加只转发参数的 Vue 包装。代码内部引用叶子文件，避免回引 components 根 |
| 业务私有 | modules/所属模块/components、hooks、services、api | 单领域规则、权限码、页面数据源、设备接入与产品引导留在模块。跨模块能力在模块入口或注册表发布 |
| hooks | [响应式行为](../hooks/README.md)，单组件 hook 就近维护 | 管理草稿、请求代次、订阅、失活、卸载与 DOM 交互。跨组件通用逻辑才提升到 hooks |
| utils、services、api | [工具](../utils/README.md)、[服务](../services)、[请求](../api) | 纯转换放 utils。用户设置、文件 URL 等有环境依赖的操作归 services，HTTP 端点归 api。旧存储、提示、下载工具保留显式的兼容出口 |
| types、constants、store | [平台协议](../types)、组件同目录 types.ts、局部常量与 @jetlinks-web/constants、[共享状态](../store/README.md) | 类型导入使用 import type。跨应用注入键保持同一 Symbol。没有跨域消费时不建空的 constants 层，页面草稿不写全局 store |
| layout、directive | [布局入口](../layout/index.ts)、[指令](../directive/README.md) | 应用壳负责菜单、路由上下文、可用高度和页头投放。v-time-format 处理时间戳，v-has-menu 沿用编译与运行时限制，按钮鉴权仍由 PermissionButton 负责 |

安装关系以 [main.ts](../main.ts) 的 `app.use(components)` 为准。[根插件](index.ts) 先安装 [base.ts](base.ts) 的兼容集合，再按 [hostGlobals](hostGlobals.ts) 注册宿主标签。独立播放器和旧包根入口只用兼容集合，不拉入宿主插件。业务权限按钮从兼容装配层接入，纯 base/index 不依赖它。既有根具名 install 继续保留轻量语义。每个 Vue 应用按实现身份去重，不缓存跨应用可变状态。

- 具名 `CardSelect` 对应 `JCardSelect`。图标网格明确导入 `IconCardSelect`。同一页面不要把二者都局部命名成 CardSelect。
- 具名 `CheckButton` 对应 `JCheckButton`，具名 `GuardedCheckButton` 对应未加 J 的全局 `CheckButton`。在 script setup 中同名局部导入优先。需要区分时写 `import { CheckButton as ClearableChoice, GuardedCheckButton } from '@jetlinks-web-core/components'`。
- 具名 `Echarts` 对应 `JEcharts`，`DashboardTimeSelect` 对应 `JDashboardTimeSelect`。RegistryComponent 按 pageCode、code 和槽 key 找扩展。RemoteComponent 走联邦加载。保留对象展示、字段渲染器、仪表盘清单、菜单及路由注入点。
- 旧 `@jetlinks-web/components`、hooks、utils 仅为迁移映射。[清单](../../docs/公共能力迁移清单.md)记录精确深路径。SaaS、私有化、边端和微应用都使用宿主请求上下文，禁止组件重新拼项目路径或持久化 Token。

## 何时允许新增

1. 查矩阵、分层索引、组件旁的契约，以及相邻生产用法。能通过已有配置、插槽、字段转换或标准 Ant 控件表达时复用原能力。
2. 写明缺少的交互或数据契约。只有单领域消费者的实现先放模块。两个场景出现同构结构时提取共同视图、hook 或转换函数。若差异是查询模型、提交时机、权限或布局责任，保留独立入口。
3. 使用 TypeScript。超过三个 props 先评估按语义分组，保留既有公开签名。Vue、JSX、TSX 不超过 300 行，按职责拆分，组合深度不超过五层。递归数据交给树、作用域槽或明确的上下文。展示层不发请求、不改输入对象、不写业务 store。
4. 定义 loading、失败与重试、成功空态和禁用。沿用 Ant 与 JetLinks 主题变量、翻译键和可访问交互。先定义实例 API 和返回值，再决定是否确实需要全局名。默认具名导出，重型编辑器保留目录按需或异步入口。
5. 在 [guidance.mjs](../../scripts/components/guidance.mjs) 写职责和边界，为特殊契约在 [examples.mjs](../../scripts/components/examples.mjs) 写接线示例。补单测后执行下方命令。不要手改生成的索引与 API.md。

## 验证与更新

在 core 根执行。完整盘点需要当前工作区的 modules，`--json` 中 refs 按文件给出优先模板位置和命中类型。只检出部分模块时不要把残缺的调用统计回写到主清单。

```sh
pnpm docs:components
pnpm check:components
pnpm typecheck:components
pnpm test:components
node scripts/audit-components.mjs --json
```

严格检查先运行迁移范围 vue-tsc，再按相同 Vue 语言插件建立项目，验证组件目录、共享 hook 和工具、新服务、关联 API 及 FullPage 的语法和语义诊断。架构检查核对全局名、分层、直接 API、模块私有依赖、同步循环、文件行数与生成文档。未迁移的 JS 脚本、服务端动态组件、外部账号权限及任意运行时表达式需额外验证。

## 专题入口

[`Metadata`](Metadata/README.md) 提供 `MetadataEditor`、`MetadataSectionEditor`、`MetadataFieldsEditor`、`MetadataTypeEditor` 和 `MetadataTypeView`：按需启用属性、功能、事件和标签，或单独编辑/展示对象字段与类型。复用原 metadata 结构、原位组件和嵌套字段树；保存、权限、继承及业务扩展由宿主持有。五个组合组件提供根入口具名导出及目录按需入口，不全局注册。实际业务值继续使用 `FormRenderer / createMetadataForm` 或 `MetadataValueItem`。

`ResponsiveSplitter` 与 `useResponsivePanel` 从根入口具名导出，前者组合原位分区、临时抽屉、边缘点击／拖动和内容保留；后者供已有布局组合适配与手动折叠偏好，使用契约见 [响应式收放](Splitter/README.md#响应式收放)。两者不全局注册、不读取或持久化业务偏好。

### 已选名称摘要

[`SelectionSummary`](SelectionSummary/README.md) 将已选名称显示为标签，宽度不足时显示 `+数量`；只处理展示与尺寸变化。提供根入口具名导出及目录默认导出，不全局注册。物联告警、视觉告警的通知对象共用该组件；资源查询及选择由业务模块负责。

### 平台基础配置

[`PlatformSettings`](PlatformSettings/README.md) 通过根入口和目录入口导出共享配置组合、外观设置/预览及地图区块。`detail` 模式逐项保存，`form` 模式仅更新草稿并向宿主暴露统一提交；复用 `ContentPanel`、`InlineEditForm` 和上传裁剪组件。运行时设置页、初始化页共用；SaaS 域名流程归业务模块。

### 运行诊断

[`RuntimeDiagnostics`](RuntimeDiagnostics/README.md) 提供指标趋势、MBean / Buffer、JVM 诊断、线程、实时火焰图、集群链路与日志组件，以及 `registerMBeanRenderer` 和安全 HTML 导出工具。组件有根入口具名导出，类型及纯数据工具通过目录公开入口导入。宿主注入数据、权限、偏好、传输与导航；MBean 共用对象树，已识别对象自动匹配专用内容，未知对象回退属性表。完整 API 与数据语义见目录说明。

### 多语言文本输入

`I18nTextField`、`I18nTextEditable`、`I18nTextDialog`、`I18nInputTrigger` 通过根入口具名导出，不全局注册：

```ts
import { I18nTextField, I18nTextDialog, I18nInputTrigger } from '@jetlinks-web-core/components'
import type { I18nMessages } from '@jetlinks-web-core/components'
```

`I18nTextField` 同时绑定 `v-model:value` 和 `v-model:i18nMessages`，通过 `field` 指定字段键、`label` 设置弹窗标题；`i18nMessages` 的结构为 `{ [field]: { [language]: text } }`。直接输入会同步当前语言翻译，清空时删除该语言值；弹窗确认后回写当前语言的主输入框值，保留其他字段。`textarea` 切换文本域，`i18nMaxLength` 默认 200，其余输入控件属性透传。

`disabled` 和 `readonly` 同时约束主输入与翻译入口；变为禁用、只读或切换 `field` 时关闭当前翻译会话，迟到的输入及确认回调不会更新调用方。

`I18nInputTrigger` 为可聚焦按钮，发出 `configure` 事件，触屏扩展到44px触达。独立使用 `I18nTextDialog` 时绑定 `v-model:visible`，提供 `title`、`data` 和可选的 `displayValue`、`maxLength`、`textarea`，通过 `confirm` 接收单字段语言映射。桌面紧凑弹窗、手机底部面板，以语言页签切换当前译文并即时预览；提供中英文、保留已有额外语言，区域语言优先匹配。切语言保留草稿，校验失败定位超长语言且不关闭，取消不提交，关闭后焦点返回触发入口。缺少翻译时保留以当前显示值初始化当前语言的行为；传入可选`fallbackMessages`时，默认翻译只作占位与预览，不复制为覆盖值，清空后可继承默认。组件不发起请求、不修改全局状态；文案由 core 的 `I18n.*` 翻译键提供。

生产用法：SaaS 设备模板保存页，以及应用模板 `TemplateSummary` 中独立组合的触发器和弹窗。

### 独立仪表盘画布

[`DashBoardCanvas`](DashBoardCanvas/README.md) 从历史 `LoadingBoard` 抽离网格与抽屉交互，按 `@jetlinks-web-core/components/DashBoardCanvas` 目录入口导入。调用方通过 `catalog` 注入符合 BusinessAlarm 协议的业务组件，通过 `v-model` 接收配置；core 使用实例内状态承载渲染与配置，不绑定项目管理或 designer store。接入方式、迁移对应关系与验证限制见组件说明。

### 表格只读预览

`@jetlinks-web-core/components/TablePreviewMapping/index.vue` 供空间和设备导入页复用。传入 `columns` 的键、标签、别名、必选与多选约束以及 `scopeKey`。仅唯一匹配自动选列。用户在本地选 CSV 或 XLSX 文件，首行作表头，最多 5,000 行数据，多工作表仅预览首表。换范围、移除或必选项未齐时 `change` 返回 `undefined`，业务端须撤销旧查询。有效选择返回 `fileName`、`table` 和从零开始的列索引映射，原行号为数据下标加二。组件不提交文件或业务变更。
