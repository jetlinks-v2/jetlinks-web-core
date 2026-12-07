# DashBoardCanvas

新增带 `dataEditor` 的组件后直接打开数据设置。外部数据编辑器可接收 `showActions=false`，公开 `apply()`、`canApply`、`applying`，由配置抽屉统一提交校验。普通 `update:widget` 仍只回填草稿；可选 `preview` 事件仅替换正在配置的组件显示，取消、关闭或切换组件即清理，临时预览值不进入持久化配置。宿主的作品保存继续使用 `update:modelValue`。

普通配置表单以 `activeComponent` 和兼容的 `configData` 接收同一份组件草稿，复用设备和视频仪表盘现有表单。

隔离 Chrome 验证新增文本后打开数据页、选择测试来源、画布预览及一次应用保存。标准数据编辑器定向测试验证零值、关联资源、预览清理及旧事件和扩展字段保留。4 项网格状态用例、Vue 脚本/模板/样式解析通过；完整类型检查与构建待验，命令为 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json` 与 runtime-ui 的模块构建入口。

独立仪表盘画布，从 `ui/modules/visualization-dashboard-ui/components/LoadingBoard/index.vue` 抽离。core 负责网格渲染、组件注入和配置面板承载；调用方负责提供业务组件和保存配置。

这是按需导入的公开目录入口，不在 core 组件插件中全局注册。它与 `components/Dashboard` 展示组件族无依赖，也不依赖 visualization 的项目、设计器 store 或模块注册表。

固定排版的页面可从同一入口导入 `DashboardWidgetRenderer`，传入 `widget`、`definition` 与 `previewMode`，复用组件注入、错误隔离和重试，不创建拖拽网格或个人坐标缓存。宿主负责布局，可将渲染器的 `height` 设为 `auto` 以随内容撑高。需要个人拖拽、缩放和本地布局保存的页面应使用 `DashBoardCanvas`；`editable=false`、`layoutEditable=true`、`previewMode=false` 可在保持业务实时取数的同时只开放位置和尺寸调整。

渲染器为异步组件提供独立的 Suspense 边界与即时骨架；单个组件代码加载不会阻塞外层路由或相邻卡片，加载失败和重试继续由当前渲染器承接。可通过 `loading` 插槽替换骨架。标题与卡片外框需要首屏稳定出现时，由宿主同步渲染外框，异步业务组件使用其已有的嵌入模式；业务数据加载仍由组件自身负责。

网格使用容器尺寸观察同步宽度，侧栏、滚动条变化无需触发窗口 resize；相同宽度不重复提交，尺寸变化不重建业务组件或改写个人坐标。KeepAlive 缓存画布重新激活时，在绘制前恢复当前容器宽度，避免从隐藏期间的零宽度过渡。
首次布局完成前关闭卡片位移动画，收到网格 `layout-ready` 后提交最终几何样式。阅读模式与窄区不可拖动投影不播放卡片位移动画，避免响应式坐标切换期间重叠或横向溢出；实际可拖动编辑时保留原动画。

## 页面编辑权限接入计划（待确认）

目标：`/overview`、`/resources/dashboard`、`/alarms/dashboard`、`/infrastructure/dashboard` 和设备详情概览，仅允许拥有当前页面「编辑」按钮权限的用户拖拽、缩放卡片。任务涉及 core 与三个业务模块，按 L 级先确认计划，再实施。

方案：在画布目录的 `composables` 中抽离 `useDashboardPermission`，复用运行时 auth store，按父组件传入的 `pageCode` 精确判断 `${pageCode}:update`。`DashBoardCanvas` 增加可选 `pageCode`，将权限结果与调用方的 `editable` / `layoutEditable` 开关取交集，统一用于交互入口及状态写入。未接入 `pageCode` 的其他调用方继续遵循原有显式开关；明确传入空 code 时拒绝编辑。相比各页面重复调用权限判断，组件内统一接线可避免拖拽入口与写入门禁遗漏；不从画布内部猜测路由归属。

影响范围与 owning module：

| 页面 | 页面 code | owning module / 实现入口 |
| --- | --- | --- |
| 概览（SaaS / 私有化） | `project/Overview` | `modules/authentication-manager-ui/views/project/Overview/` |
| 资源仪表盘 | `resources/Dashboard` | `modules/authentication-manager-ui/views/resources/Dashboard/` |
| 告警仪表盘 | `rule-engine/DashBoard` | `modules/rule-engine-manager-ui/views/DashBoard/` |
| 基础设施仪表盘 | `link/DashBoard` | `modules/device-manager-ui/views/link/DashBoard/` |
| 设备详情概览 | 父页面按现有 `getIotDeviceListMenuCode` 解析入口 code | `modules/device-manager-ui/views/device/list/components/IotDeviceDefaultDetailContent.vue`、`device-detail/IotDeviceOverviewTab.vue` |
| 公共权限与交互 | 接收页面 code | `jetlinks-web-core/src/components/DashBoardCanvas/` |

实施步骤：

1. 在前三个 owning module 的 `baseMenu.json` 中，为四个概览/仪表盘菜单补充 `id=update`、名称为「编辑」的按钮及现有语种文案。设备详情复用设备入口已有的编辑按钮。先核验各部署与入口的真实菜单定义，避免只给菜单容器加权限。
2. 新增公共 hook 并接入画布，使拖拽条、网格移动/缩放及布局提交使用同一个响应式权限结果；授权尚未加载或被撤销时禁止编辑，权限授予后可恢复交互。
3. 父页面显式传入 code，覆盖两种部署的概览与三个仪表盘；设备详情额外叠加现有 `deviceUpdatePermission`，保留设备提供方的附加编辑限制。旧设备菜单的可见性兼容不能替代本次布局编辑按钮授权。
4. 集中验证后，在本说明及相关页面原始文档回填落点与验证结果；同步仓库 `docs/plans/README.md` 的跨模块入口索引。

明确不做：不修改运营端 `ui/`、后端接口或资源动作；不增加页面上的编辑模式切换按钮，不开放组件增删/配置，不调整节点诊断等其他画布调用方，不自动修改真实角色授权。个人布局保留原有 key、格式与账号/项目隔离。

风险与接入约束：菜单初始化 `jetlinks-web-core/src/views/init-home/Menu/index.vue` 会清除 `permissions` 为空的按钮，需为新按钮关联适当的现有查询资源并验证其初始化结果；个人布局仅存本地，不因此授予后端 `save` 权限。存量部署需同步菜单定义、配置新按钮授权并刷新会话后验收。两个目标模块的 `baseMenu.json` 已有其他未提交修改，实施时仅补充本次目标条目。

验证：新增覆盖精确 code 匹配、无权限、迟加载/撤销授权、设备入口差异的定向回归；验证无权限时无拖拽/缩放入口且不提交布局，有权限时布局可调整和保存。复跑现有画布布局/缩放回归，执行相关类型检查与运行时构建，并记录实际 lint 脚本可用性；以可控权限挂载真实画布检查交互，真实受限角色的菜单同步与授权另行记录。当前只完成代码及菜单链路调查，尚未实施或运行验证。

## 自动发现

默认 `scrollMode="canvas"` 由画布承载滚动；嵌入连续阅读页面时设为 `page`，画布按网格自然高度参与页面布局。两种模式均抵消网格自身的四周外间距，首尾卡片与宿主内容边缘对齐；网格宿主通过 `flow-root` 隔离垂直负边距，不向页面传播边距折叠，页面只负责自身内边距。第三方网格向子项暴露初始参数快照，因此仅在行高、列数、边距变化时重建网格，避免切换视图后容器和卡片采用不同边距；内容、布局坐标与窗口宽度变化不重建。

采用 **共享懒加载来源 → 每处按范围取组件 → 生成 catalog → 画布渲染**。复用 `discovery` 的来源整理、加载缓存和 catalog 装配；同目录的 `dashboard-sources.ts` 作为可选宿主目录适配器，保持独立导入，通过 Vite 原生 `import.meta.glob` 发现以下目录：

- `ui/modules/*/visDashboard/*/manifest.json` 与同组的 `*/index.ts`
- `ui/modules/*/packages/component/*/manifest.json` 与同组的 `*/index.ts`

分组清单作为轻量元数据预读，组件入口全部保持懒加载；没有分组清单的入口不参与 catalog。共享来源在适配器导入时只装配一次，不执行组件入口，也不引用业务模块总出口。无需扫描配置文件、构建扫描插件或全局注册。`DashBoardCanvas` 与通用 discovery 不导入适配器，调用方可选择共享来源、自定义来源或直接提供 `catalog`。业务组件继续遵循 `system-resource.md` 的三组导出契约。

以下代码放在调用方页面的 setup 中；`modules` 应取调用方需要且已有 SaaS 过滤允许的模块范围，示例仅演示一个已有组件：

```ts
import { dashboardSources } from '@jetlinks-web-core/components/DashBoardCanvas/dashboard-sources'
import { useDashboardCatalog } from '@jetlinks-web-core/components/DashBoardCanvas/discovery'

const { catalog, loading, errors, reload } = useDashboardCatalog(dashboardSources, {
  modules: ['visualization-resources'],
  directories: ['packages/component'],
  groups: ['visualization-resources/packages/component/BusinessAlarm'],
  entries: ['visualization-resources/packages/component/BusinessAlarm/Metrics'],
})
// 将 catalog 传给 DashBoardCanvas；其他页面复用 dashboardSources，使用自己的范围。
```

范围规则：

- `modules` 必填。`directories`、`groups`、`entries` 可选，均在执行入口加载器前过滤，条件取交集。
- 分组 ID 为 `moduleId/directory/groupFolder`；入口 ID 为 `moduleId/directory/groupFolder/componentFolder`，不含 `/index.ts` 或 glob 相对路径前缀。采用完整 ID 精确匹配，不受 manifest.id 影响，不支持通配符。
- `includeTypes` / `excludeTypes` 在加载入口后筛选导出类型，排除优先。不能据目录猜类型，例如 `Metrics` 目录导出 `alarmMetrics`；控制入口加载开销应使用 `entries`。
- 可选筛选省略表示不限，空数组表示空集；`excludeTypes: []` 表示不排除。范围不匹配或为空时不会退回全量加载。

来源支持 `ReadonlyMap<string, DashboardSources>`、ref 或 getter；条件支持普通对象、ref 或 getter。共享来源按只读方式使用；需自定义来源时可用 `collectDashboardSources({ manifests, entries })` 整理自己的 glob 结果，该函数不再接收启用模块列表。自定义 `DashboardSource.entries` 的键即入口筛选 ID。普通 Map 是静态来源，动态替换可用 `shallowRef`，需跟踪原地增删时使用响应式 Map；hook 只订阅所选模块来源。

多个调用方共享加载器及成功加载的代码缓存，并发加载同一入口复用 Promise，失败可重试。每次生成独立 catalog；画布沿用实例内配置和状态，不共享组件实例、租户数据或业务请求结果。组件导出定义按只读方式消费，画布编辑时复制默认配置。宿主可对目录定义设置 addable: false，使已有组件继续渲染，并从搜索、点击添加和拖入入口中隐藏。历史组件自身若存在模块级可变业务状态，仍由组件所属模块治理。

组件目录依次使用导出描述的 `thumbnail`、兼容字段 `icon`、`index.ts` 同目录的 `thumbnail.*` 或同名图。显式字段支持 URL 或返回 URL 的加载函数。目录匹配忽略文件名大小写，支持 SVG、PNG、WebP、JPG 和 JPEG。缺图、加载器失败或图片失效时显示通用组件图标。`ComponentPalette.vue` 与大屏组件库共用 `ComponentLibraryCard.vue`，宿主通过分组、添加和拖放入口接入自己的目录与操作。

加载失败与重复 type 返回带来源的 `errors`；重复 type 不静默覆盖。范围改变立即撤销旧 catalog、丢弃迟到结果，不覆盖已保存仪表盘配置，缺失类型由画布占位显示。`reload()` 重新装配当前范围并重试失败入口，不重新下载已成功加载的入口。

性能边界：构建仍会处理全部匹配的懒加载入口及传递依赖，浏览器只在当前范围生成 catalog 时请求对应入口。组件内部运行组件及配置表单是否进一步懒加载遵循原有实现；其他调用链的 eager 导入不受此适配器控制。共享来源只提供加载能力，范围沿用调用方已有过滤，不新增 SaaS 权限逻辑。已包含入口之间的运行时范围变化无需重新构建，部署后新增组件代码需要重新构建发布。

验证：共享适配器迁入画布目录后，四组 glob 匹配文件与迁移前完全一致，旧导入路径已清理；discovery 与共享适配器的定向 strict TypeScript 检查通过；现有 Vite 开发服务将共享适配器转换为 141 个懒加载入口。临时检查通过来源整理零执行、完整入口 ID 匹配、模块/目录/分组/入口范围交集、空范围、并发缓存复用、独立 catalog、失败重试、重复类型拒绝、入口条件响应式变化和过期结果丢弃；未在仓库新增测试文件或依赖。当前没有实际业务页面调用；遵循机器性能约束不执行全项目 lint/typecheck/build。后续接入需验证组件运行依赖和页面交互，可执行宿主 `pnpm build` 补充生产构建验证。本次不新增依赖、不修改 Vite 配置，无需重启后端服务。

空画布和配置抽屉使用平台 CloudEmpty；编辑权限决定空画布是否显示“添加组件”。画布空态不占用栅格空间，也不修改保存的布局。

## 个人布局缓存

拖拽及缩放时使用 `vue3-grid-layout-next` 自带的落点占位块，仅以轻阴影标识目标区域，背景透明且不增加边框；拖动中的卡片保持原有外观。占位轮廓位于拖动卡片上方且不拦截指针，不扩大网格尺寸。移动、碰撞和压紧继续由网格引擎负责，`useDashboardPlaceholder` 在布局更新后将引擎最终坐标同步到其公开占位对象，避免预览落后于实际落点。

`storageKey` 使用调用方提供的固定标识；布局恢复、保存、组件集合校验和历史 key 迁移均由画布负责。可选 `legacyStorageKeys` 按优先顺序声明历史 key，默认不迁移其他 key。已有有效固定缓存优先，否则读取第一个有效历史布局，成功写入固定 key 后才清理声明的旧 key。页面不直接操作 localStorage。存储不可用时继续使用默认布局。

## 接入

以下装配代码放在调用方模块。组件契约以 `ui/modules/visualization-resources/system-resource.md` 和现有 BusinessAlarm 实现为依据，直接使用已有三组导出：

```vue
<script setup lang="ts">
import { markRaw, ref } from 'vue'
import { DashBoardCanvas } from '@jetlinks-web-core/components/DashBoardCanvas'
import type { DashboardCatalog, DashboardValue } from '@jetlinks-web-core/components/DashBoardCanvas'
import {
  AlarmMetrics, AlarmMetricsConfig, AlarmMetricsConfigProps,
} from '@visualization-resources/packages/component/BusinessAlarm/Metrics'

const catalog = markRaw({
  groups: [{ id: 'alarm', name: '告警' }],
  components: {
    [AlarmMetrics.name]: {
      component: AlarmMetrics.component,
      configs: AlarmMetricsConfig,
      defaultConfig: AlarmMetricsConfigProps,
      groupId: 'alarm',
      defaultGridItem: { w: 6, h: 8, minW: 3, minH: 4 },
    },
  },
} satisfies DashboardCatalog)
const dashboard = ref<DashboardValue>({ canvas: {}, components: [] })
// 将业务接口读取的配置赋给 dashboard；保存时提交 dashboard.value。
</script>

<template>
  <div style="height: 600px">
    <DashBoardCanvas v-model="dashboard" :catalog="catalog" editable />
  </div>
</template>
```

画布父容器需要有明确高度。组件定义可来自各业务模块的 `visDashboard` 等目录；画布只接收装配后的 `catalog`，不扫描目录、不要求资源集中放置，也不新增全局注册机制。组件分组标题、名称由调用方完成国际化。不要把 Vue 组件定义写进持久化配置。

## 仪表盘配置样式

`styles/config.less` 定义仪表盘独立配置样式，由 `components/ConfigDrawer.vue` 和 `components/CanvasConfig.vue` 加载。参考可视化编辑器的 12px 主字号、20px 行高、4px 间距节奏和 30px 控件高度变量（16px 根字号基准，随平台字号缩放）；颜色复用 core 平台变量，配置面板外观与业务组件的展示主题分离。

配置区域使用 `.dashboard-config-scope`，以 `--dashboard-config-*` 作为可选覆盖入口；旧 `--designer-*` 变量仅在该区域内映射，兼容注入的既有配置表单，不导入 designer 样式、工具或主题 Symbol，不写入 `:root`。不修改公共 ConfigItem、ColorPicker、BusinessAlarm 或历史设计器。调用方可在画布祖先节点设置 `--dashboard-config-font-size`、`--dashboard-config-space-3`、`--dashboard-config-text`、`--dashboard-config-control-bg` 等覆盖值；未设置时使用平台变量和内置默认值。新配置表单优先使用平台变量；读取可选覆盖值时同样保留默认值，例如 `var(--dashboard-config-space-3, var(--space-3, 12px))`。

浮层需要位于配置区域内才能继承局部变量。业务控件显式挂载到 `body` 的浮层及其内部主题逻辑仍由调用方适配，不通过全局补变量或模拟 `.view-designer` 容器处理。

配置行布局参照 `ui/modules/visualization-designer-ui/layout/RightConfig/inspector.less`：标签在上、控件在下，帮助图标位于标签旁，单位与控件同行；清除旧配置项的固定标签宽度及省略，长标签可换行。只在 `styles/config.less` 补充这一布局及分组内边距，不引入编辑器的导航、工具栏或画布样式。验证重点为长标签、单位对齐、无标签配置项及配置区溢出。

样式验证：此前通过 Less 解析、Vue SFC 静态检查与局部变量隔离检查。实际接入仍需核对长标签、单位对齐、深色主题及外置浮层。

## Props 与事件

| API | 说明 |
| --- | --- |
| `modelValue: DashboardValue` | `{ canvas, components }`，配置与组件列表独立于旧项目模型 |
| `catalog: DashboardCatalog` | 分组、以组件 type 为键的渲染组件、配置面板、默认配置和可选缩略图 |
| `editable?: boolean` | 默认 `false`；允许添加、删除、移动、缩放及配置 |
| `showSettings?: boolean` | 默认 `true`；宿主已有编辑工具时可关闭浮动画布设置入口，组件编辑与布局能力保持原行为 |
| `previewMode?: boolean` | 默认 `false`；传给业务组件的 `isEdit`，与布局编辑权限独立 |
| `resolveImage?: (fileId: string) => string` | 调用方解析背景资源地址；已提供的背景 URL 优先 |
| `update:modelValue` | 返回完整配置快照；移动/缩放结束、增删、配置应用时触发，调用方决定保存方式 |
| `widget` 插槽 | 可选，接收 `widget`、`definition`、`previewMode`；宿主可直接给已有展示组件传入共享运行态。默认仍由 `WidgetRenderer` 渲染；采样数据不要放入持久化配置 |

旧数据可将画布与组件列表分别映射到 `canvas`、`components`。组件 `id` 必须唯一，`type` 对应 `catalog.components` 的键；网格位置保存在 `componentProps.gridItem`。`visible: false` 的组件不渲染，`isLocked: true` 的组件禁止调整；未注入的组件显示占位并保留配置。组件加载失败显示重试入口，原始错误写入控制台。

实例通过组件 ref 调用 `openComponents()` 可打开同一标准组件目录，供宿主在自己的工具栏提供“添加组件”入口。调用仍受 `editable` 约束，目录继续支持搜索、点击添加和拖拽。空白编辑页也应保留有高度的画布。

`DashboardComponentDefinition.dataEditor` 可注入处理完整 widget 的标准数据编辑器；它接收 `widget`、`context`、`active` 并通过 `update:widget` 回传抽屉草稿，根级 `dataBinding/dataSourceProps` 沿原配置合并规则保存。Canvas 的 `dataContext` 只传递当前宿主能力上下文，不写入持久化配置。原 `inspector.dataComponent` 继续用于组件自己的 `componentProps[entry.name].data`。

## 配置协议

| 能力 | 输入 / 回传 |
| --- | --- |
| 运行时组件 | `info`、`isEdit` |
| 属性组件 | `activeComponent`；`change(value, key)` 写入 `componentProps[key]` |
| 内嵌配置 | `direct` 直接显示；`inspector.embeddedKeys` 对应的面板不重复显示，例如 `theme` |
| 根级配置 | `inspector.embeddedRootKeys` 声明的字段回写组件根，例如 `tooltip` |
| 数据面板 | `inspector.dataComponent` 接收 `modelValue`，通过 `update:modelValue` 回写 `componentProps[entry.name].data` |

配置面板编辑独立草稿，“应用配置”才回传，取消或关闭不修改运行时配置。提交草稿保留期间发生的布局变化和未编辑的配置命名空间。组件的外观、取数、刷新与订阅生命周期由业务组件负责；core 不套用旧 `ComponentItem` 的默认白底、边框及字体，以免覆盖 BusinessAlarm 自身的主题协议。

## 与旧实现的对应关系

| 旧入口 / 行为 | 当前落点 |
| --- | --- |
| `LoadingBoard` 的 `GridLayout` / `GridItem` | `components/GridCanvas.vue`；保留 12 列、25px 行高、8px 间距和负边距对齐 |
| 占位项 → `calcXY` → `dragEvent` | `composables/useDashboardDrag.ts`；保留中心偏移与 14ms 节流 |
| `moved` / `resized` 同步布局 | `GridCanvas.vue`；结束后回传布局，新增组件与被挤开的邻居一起提交 |
| `Selection` 的拖动条和悬停菜单 | `components/WidgetFrame.vue`；内容区禁止触发拖动 |
| 悬浮设置入口、空态、统一抽屉 | `DashBoardCanvas.vue`、`components/UnifiedDrawer.vue`；保留左右停靠、局部无蒙层及拖动时隐藏 |
| 设计器全局状态、全局拖拽组件 | 实例内 state 与显式注入的 catalog |

抽离后增加取消拖拽时的布局回滚，并清理实例监听器。画布背景支持颜色和 URL 编辑、fileId 地址解析及原有滤镜；旧上传组件依赖 manager，未迁入 core。旧画布统一卡片样式由业务组件配置替代。

manager 的普通/云端预览、发布管理和 designer 拖拽已移除对旧 `visualization-dashboard-ui` 的调用；旧仪表盘项目预览进入现有空态，不迁入新的公共画布。业务组件依赖已转至本目录 runtime 与各业务模块，旧仓库不再作为项目子模块。现有 BusinessAlarm 内部也仍有 visualization 依赖；注入这些组件时，调用方须满足其运行环境，core 独立不意味着这些业务组件已解耦。


## 验证与依赖

新增依赖为与旧画布相同的 `vue3-grid-layout-next@^1.0.7`。其他环境按更新后的 lockfile 安装依赖，无后端服务重启要求。

已通过 19 项临时配置/拖拽契约检查、8 个 Vue SFC 的脚本/模板/样式静态编译、27 项中英文文案检查，以及画布目录的定向 Vue 类型检查（使用工作区已安装的网格库 1.0.7 路径）。验证脚本和专用 tsconfig 不纳入仓库。未执行整项目 lint/build 或浏览器验证；实际页面接入时仍需验证容器尺寸、滚动后的拖放、缩放碰撞及业务组件取数。可在依赖安装后用临时 tsconfig 将 include 收敛至此目录，再运行 `pnpm exec vue-tsc --noEmit -p <临时配置路径>`。

## 业务组件运行支持

`@jetlinks-web-core/components/DashBoardCanvas/runtime` 为存量业务卡片提供 `useDashboardData`、`useGridLayout`、`getDashboardImageUrl`、`TimeSelect` 和 `Guide`，无需旧仪表盘模块注册。订阅 hook 沿用 `$viewDataEventBus` 事件契约，在数据源变更和卸载时解除订阅；图片解析保持同步及项目 token 优先的地址规则。TimeSelect 保留小时、日、周快捷项及原 change 事件。

设备列表与命令执行由 device-manager-ui 的 visDashboard/hooks 和 api/dashboardRuntime 持有；画布运行支持不导入设备模块或可视化项目 store。示例消费者为规则模块 AlertStats 和设备模块 NumericalListOne。旧仪表盘子模块由宿主项目移除，自动发现使用通用扫描规则。


对象概览的复用入口位于 `modules/jetlinks-ontology-ui/views/objects/browse/project`：目录沿 `dashboardSources/useDashboardCatalog`，组件库仅提供对象可用的业务卡片。历史通用组件继续沿可视化模块公开运行时取数。模板保存整个 `DashboardValue`，运行值通过独立作用域覆盖。共享工具目录 `shared/index.ts` 不属于可拖拽组件入口。
