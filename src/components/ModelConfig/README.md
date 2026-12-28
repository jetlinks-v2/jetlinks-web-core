# ModelConfig 使用说明

共享模型配置工作区，提供两级配置导航、文件目录与编辑器、manifest、批量上传和扩展页签。组件通过 props、slots、emits 对接宿主，不调用模型业务接口。

#### AI-edge 文件元数据计划

- 影响范围：两份独立 `ModelConfig` core、运营端开发中心版本编辑器和运行端模型配置宿主。普通驱动、场景包和已有文件目录保持原行为。
- 文件契约：`ModelFile.metadata` 使用后端已有的原始字符串字段。新增文件上传弹窗和已有文件配置弹窗共用元数据编辑器，并在同一次提交中携带文件和 metadata。
- 编辑器：metadata 为空或为顶层 JSON 对象时提供键值编辑视图，支持新增、删除和编辑键值。其他内容使用文本视图。键值视图可切到文本视图，文本视图在内容为空或为顶层 JSON 对象时可切回键值视图。键值校验在点击确认时执行。
- 保存：运营端更新版本草稿，发布时随 `metadata.files` 提交。运行端复用模型文件保存接口并提交完整文件字段，保存成功后刷新文件列表。替换文件保留原 metadata。
- 标签：开发中心模型创建表单保存识别目标 ID 和行业 ID。识别目标必填，行业 ID 可为空。
- 验证：完成两份 core 和两个宿主的定向类型检查、SFC 解析、样式检查与 `git diff --check`。本次补充 metadata 往返定向测试，不自动打开浏览器。

## AI-edge 驱动模型文件卡片

- **目标**：在运营端开发中心的通用 `ModelConfig` 中，为 AI-edge 模型提供独立文件卡片布局，默认保留 `models` 与 `python` 两张空卡片，已有文件按路径依次展示；空卡片支持上传 ZIP 或代码文件，并沿现有 `add-file` 事件保存。AI-edge 模型的模型配置页只读，文件上传与文件管理仍可用。
- **实现**：`workspace/AiEdgeModelFiles.vue` 负责卡片布局、文件详情浮层和文件操作，`workspace/AiEdgeModelFileUploadModal.vue` 负责按路径限制上传类型。新文件不再写入架构归属，历史文件的 `format` 数据原样保留；共享工作区只在 AI-edge 文件页切换卡片视图，普通驱动继续使用目录编辑器。上传、替换、删除和下载复用现有事件及文件地址工具，未增加后端接口或改变文件保存结构。
- **只读边界**：只对模型配置操作栏、表单编辑状态和 JSON 编辑器施加只读限制，AI-edge 文件卡片仍保留宿主允许的上传、替换、删除和下载能力；外部 `readOnly` 仍会同时限制文件操作。
- **驱动识别**：运营端优先读取 `model.metadata.driverId`，运行时 `AiModelEntity` 读取顶层 `model.driverId`；任一字段值为 `ai-edge` 时启用该布局。
- **参数页签**：ai-edge 模型的默认参数编辑器只展示“参数定义”和“其他配置”。普通驱动仍展示参数定义、二次推理、实时推理、图片推理和其他配置；当前页签若因驱动切换变为不可见，会自动回到第一个可见页签。
- **本轮验证**：`ModelConfig` 和 `ModelParameterEditor` 的 Vue SFC 脚本/模板编译、两端定向 `vue-tsc`、运营端样式门禁和 `git diff --check` 通过。运行端定向构建通过；运营端定向构建完成 9,587 个模块转换后，被 `edge-cloud-ui/api/project.ts` 缺少既有导出阻断，未自动打开浏览器。
- **元数据交互**：新增和已有文件都可在上传/配置弹窗中编辑 metadata。空值或顶层 JSON 对象使用键值视图，其他内容使用文本视图，保存时按后端 `String` 字段原样提交。
- **运营端版本编辑器**：开发中心 `VersionEditor.vue` 不再把发布信息作为 `ModelConfig` 扩展页签，改为顶部“发布”按钮打开表单弹窗；原版本校验、重新发布确认、发布接口和顶部取消离开确认继续保留。版本编辑器样式只压缩顶部工具栏，不减少模型配置内容区高度。

- 可选属性 `readOnly` 默认为 `false`。开启后保留配置查看、格式切换、预览和下载，隐藏内置编辑、添加、替换及删除入口。宿主自行控制摘要操作和扩展页签。

#### 统一工作区

采用单对象配置工作区，宿主保留自己的摘要、状态与动作；共享组件统一承载导航和内容，不增加统计区、条件筛选或新的编辑流程。

```text
宿主对象摘要与动作
[模型配置] [模型文件] [基础信息：showManifest] [宿主扩展，例如模型测试]
模型配置：
  [参数定义 二次推理 实时推理 图片推理 其他配置] [JSON格式] [编辑]
  参数内容（占满剩余宽高）
模型文件：
  文件目录/架构/搜索 | 文件预览或编辑、文件动作 | 可选属性
```

- 一级复用设备列表同一 `SlantedTabs` 的默认样式，移除本地轮廓颜色与灰色底轨覆盖；模型文件紧跟模型配置，其余可选页保持原相对顺序。只使用导航，不使用其内容缓存。开启可选的 `preserveDisabledActive`，保留外部禁用当前页时的原选中与内容状态；其他使用该 Tabs 的页面仍采用默认行为。
- 导航位于透明背景上，内容区独立复用 `ContentPanel`，仅拉平与页签相接的左上角。两个宿主通过模块 `getContentPanelOverrides()` 将当前模型配置路由的外层面板设为 `background: false`，保留原留白与布局；运营端同时移除模型包局部外壳的重复白底、边框与圆角。避免页签的半透明轮廓叠在白底和模糊效果上，导致与设备页同一组件仍有色差；不移动导航或宿主摘要，也不改全局 Tabs 样式。
- 二级 `ModelParameterEditor` 改用设备数据页同款 Ant Design Vue `Segmented`，保留原页面 key、错误定位与内容挂载规则。工具栏采用同款底部分隔线和留白，内容透出 `ContentPanel` 背景；右侧可选 `actions` 插槽继续承载 JSON/表单切换、编辑、保存与取消，窄宽度时换行。参数定义使用升级任务同款小尺寸 `a-table`，保留稳定行键、行草稿、输入、勾选、校验和空态；不增加分页、排序或请求。两处 core 同步，改动仅落在参数编辑器导航与参数定义表格展示。
- 模型配置和扩展页占满内容宽度。文件目录仅在模型文件页可见，原底部“模型管理”跳转由一级模型配置入口替代。目录实例保留以维持搜索与展开状态；文件编辑器和业务扩展内容继续按原规则挂载/卸载，切走测试页仍触发业务组件的请求取消。
- JSON 模式和自定义 `definition-content` 保留独立操作栏。所有插槽名、参数、文件操作与保存事件保持原契约。

#### 使用方与兼容边界

- 运行端 `modules/jetlinks-ai-ui/views/machine-vision/Model/ModelConfig/index.vue` 被模型、场景包两条路由复用。模型测试由宿主 `extraConfigTabs` / `extra-config-content` 提供，仅 `state.value === 'enabled'` 时可用；`enabledUnavailable`（启用但本地不可用）、禁用和编辑配置期间仍不可切入。共享组件不识别测试业务 key，也不判断启用状态。
- 运营端 `modules/saas-manager-ui/views/developerCenter/scene-pack/model-package-config/index.vue` 不提供测试页；保留算法模型选择插槽、`models/targetInference` 目录限制及模板导入能力。
- 两个现有宿主均关闭 manifest 和目录顶部新增按钮。`showManifest=true` 时仍保留基础信息页；`showAddFile=false` 只隐藏顶部入口，目录节点快捷新增保持原逻辑。
- 内置 `definition`、`manifest` 以及外部扩展 key、顺序、disabled 保持不变，编辑期间扩展仍禁用。文件导航采用内部数字 key，不占用原字符串扩展名称。
- 文件加载、架构变化监听与宿主请求继续在整个工作区生命周期中执行，参数编辑器中的模型文件选择不依赖是否打开文件页。保存、校验、参数适用性、二次推理、ROI、文件归属和全部事件 payload 未调整；截图未展示的实时/图片推理勾选列仍保留。
- `ui/jetlinks-web-core` 和 `runtime-ui/jetlinks-web-core` 为同一仓库的独立检出，需要同步同一份实现。运行端宿主旧有内部类定位覆盖已移除，二级操作栏由共享组件统一布局。

#### 编辑后切换一级页签

已实现一级页签的未保存修改提示，继续采用现有单对象配置工作区，不改变导航结构。影响 `ui/jetlinks-web-core` 与 `runtime-ui/jetlinks-web-core` 中的 `ModelConfig` / `ModelParameterEditor`，覆盖运行端模型、场景包及运营端开发者模型包；不修改两个宿主的业务保存接口。

- 编辑后尝试切换可用的一级页签时，先检查实际草稿是否与进入编辑时不同。未修改、改回原值、重复点击当前页签均不弹窗；页签选择、折叠和用户/默认参数查看模式不作为数据修改。原本禁用的模型测试页仍按既有规则禁用。
- 有修改时使用 Ant Design Vue `Modal` 的自定义 footer 显示“保存”“丢弃”“取消”。已有 `JlConfirmDialog` 仅提供两个动作且没有 footer 插槽，本轮不修改它的全局契约。关闭弹窗等同取消切换，继续编辑。
- 现有二级页共享整份 definition 草稿，因此保存/丢弃针对本次整份配置编辑，而不是只处理当前二级页。保存或丢弃成功后结束本次编辑，再进入目标页签。
- “保存”复用唯一的 `prepareForSave()` 校验和既有 `save-config` / `save-file` 事件，等待宿主通过现有 `done(success)` 回调报告成功后再切换。校验失败取消待切换目标，由原校验定位错误所属二级页签与用户/默认参数模式；接口失败保留草稿与当前编辑状态。保存中阻止再次切换。
- “丢弃”恢复编辑前的内容并重置子编辑器草稿，不发送保存请求。“取消”保留全部草稿和原选择。参数定义的空白/未勾选新行、二次推理尚未序列化的草稿、无效默认参数 JSON 都必须计入修改检测，不能只比较父组件收到的 JSON，也不能通过执行保存校验来判断是否修改。
- 各草稿所有者提供无副作用的修改查询，由 `workspace/useModelConfigEditor.ts` 和 `useModelConfigNavigation.ts` 编排提示、现有保存回调与目标切换。默认表单的行草稿负责参数定义比较，其余配置与编辑起点直接比较，避免参数预览自动补齐字段造成“改回原值”误报；JSON、自定义插槽和文件编辑仍比较原草稿内容。二级页共享整份草稿、自由切换，校验直接定位错误页签，不增加二级离开守卫。
- 原 props、slots、事件名与 payload 保持兼容；共享能力只增加可选连接点，不调用业务 API，不扩展浏览器刷新、返回、路由离开或目录内文件选择规则，不新增单元测试。
- 验证：两端定向 `vue-tsc --noEmit`、五个变更 Vue 文件的 SFC/模板/LESS 和 `check:ui-style` 通过；Vue 文件分别为 139 / 31 / 300 / 288 / 280 行。两处实现与新增语言键一致，`git diff --check` 通过；未新增或修改单元测试，本轮未重复完整打包。core 没有独立 lint 脚本，采用现有 UI 样式门禁。
- 运行端浏览器已验证：无修改直接切换、参数改回原值不提示、二级页自由切换并保留草稿、空白新行与未完成二次推理也触发提示；取消和关闭保留内容，丢弃恢复原 23 行及 ROI 值；保存校验失败定位参数定义、二次推理、实时推理默认 JSON 错误页，取消原待切换目标。宽窄页面均验证了弹窗，模型测试仍禁用。未向服务端保存测试数据，草稿已丢弃，借用的设备页已恢复。
- 保存成功/接口失败路径已按两个宿主原有 `done(true/false)` 回调核对：仅成功结束编辑并切页，失败解除保存状态且保留草稿；尚未在浏览器实测真实保存请求。运营端浏览器未实际验证，其定向类型检查与共享实现一致性检查已通过。复核入口为运行端 `useModelConfigActions.ts` 和运营端 `useModelPackageConfigPage.ts`。

#### 文件目录

- 快捷配置的内嵌 `AddFileModal.vue` 可用 `hideInlineCancel` 保留仅提交的底部操作；已有权重的继续添加可用 `showInlineModelCancel` 启用底栏「取消」，取消沿用 `update:open` 事件。也可通过 `customCreateAction` 和 `custom-create-option` 将同组自定义选项用于打开来源弹窗，而不改变当前创建方式或清理表单。内嵌空白编辑器使用剩余表单高度，内嵌模型上传扩展入口使用「上传文件」文案；原自定义内容模式及独立弹窗行为不变。带固定目录前缀的添加表单可传 `defaultPathAppend`，仅用于初始化可编辑的子路径；未传则留空。

- 顶部为目录标题、架构选择和文件名/路径搜索；搜索仅筛选已加载文件，不发起请求、不改变文件数据与编辑草稿。忽略大小写和首尾空格，保留匹配文件的父目录并展开，清空后恢复原展开状态。
- 目录树独立滚动。沿用 `a-tree` 的双击展开、快捷新增、架构标签与 tooltip；保留 `motion=null`，避免筛选移除节点时遗留动画引用。新建、预览、下载、编辑、替换、删除与批量上传沿用原回调。
- 目录宽度继续使用原 localStorage key，范围为 220–520px；1100px 以下沿用固定窄栏并关闭拖动。属性面板和文件编辑器保留独立滚动，切页后重新计算编辑器尺寸。

#### 实现职责

- `index.vue`：props/emits、一级导航与 `ContentPanel`、配置与扩展插槽、原参数编辑器引用和新增文件弹窗组合。
- `workspace/useModelConfigWorkspace.ts`：组合状态、目录、配置编辑、文件操作、导航和尺寸 hooks；业务请求继续由宿主负责。
- `workspace/useModelConfigEditor.ts`：编辑草稿、表单/JSON、唯一保存前校验、文件选择及原保存回调。
- `workspace/useModelConfigFiles.ts`：新增、上传、替换、预览、删除确认和事件分发；`workspace/ModelFileWorkspace.vue` 仅组合目录、文件内容和属性展示。
- `workspace/AiEdgeModelFileMetadataEditor.vue`：为 AI-edge 文件提供键值和文本双视角元数据编辑。空 metadata 或顶层 JSON 对象进入键值视图，其他内容保留文本视图。
- 原 `fileOwnerOptions.ts`、`batchFileUpload.ts` 及其外部引用路径保留。新增内部文件集中在 `workspace/`，避免继续平铺稳定职责域；本次拆分的入口和新增 Vue/TS 文件均不超过 300 行。

#### 验证

- 浏览器已对照设备与模型配置页确认一级导航背景修正：导航祖先面板透明且无 blur，下方独立使用 `ContentPanel`；文字、选中填色和透明渐变与设备页一致。本轮二级导航和参数表已在运行端实际 869px / 1935px 客户区核对：窄屏操作栏换行、宽屏同排，页面不产生横向溢出；表头背景、14px 字号、600 字重、8px 单元格留白与设备升级任务一致，二级工具栏分隔线、12px 底部留白及 16px 内容间隔与设备数据页一致。临时视口设置已恢复，运营端视觉未实际验收。
- 本轮两端定向 `vue-tsc --noEmit`、SFC/模板/LESS、UI 样式门禁通过；两份 core 实现一致，参数编辑器与参数表分别为 297 / 285 行。脚本对比仅增加导航选项和列配置，原草稿、预览、校验与保存函数未变，参数输入和勾选事件绑定保持一致。浏览器已验证五个二级页、文件页切换、新增/删除草稿、改路径、实时及图片适用性预览和退出编辑恢复原 23 行；只读和测试禁用规则保持原样。未保存服务端数据、未新增或修改单元测试，本轮局部修改未重跑完整构建。
- 两个宿主工作区的定向 `vue-tsc --noEmit`、共享组件 SFC/模板/LESS、运营端 UI 样式门禁通过。目录原有通用控件事件类型按字符串 key 契约收窄；可选回调参数声明与既有事件一致，不改变运行时处理。
- 运行现有 `node --test tests/slantedTabsOverflow.test.mjs`，17 项通过；未新增或修改单元测试。原主组件 51 个函数中，50 个函数体保持不变，布局函数适配拆分后的编辑器引用。
- 从 `runtime-ui` 执行 `pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name jetlinks-ai-ui` 通过：12,925 个模块转换完成。构建保留已有的 Node 版本、CSS 注释、循环依赖和大 chunk 警告。
- 从 `ui` 执行 `pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name saas-manager-ui` 在 9,587 个模块转换后被既有 `edge-cloud-ui/api/project.ts` 缺少多个导出阻断，错误与本次 ModelConfig 改动无关。运营端完整打包结果尚未验证；共享组件在运营端的定向类型、SFC 和样式检查已通过。
- core 和运营端没有独立 lint 脚本，已使用既有 `check:ui-style` 门禁；两份 core 及运行端宿主 `git diff --check` 通过。
- 已获用户授权使用浏览器对照设备与模型配置页。模型/场景包/开发者模型包三类入口的完整业务回归（测试启用/禁用和切页取消、保存取消、错误定位、目录搜索/架构切换及算法模型/模板操作）仍需验收。宿主仅调整当前配置路由的背景声明与重复外壳样式，原大文件不扩展业务职责。

#### Props

| 参数 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| `model` | 模型上下文 | `object` | - |
| `formatDetails` | 模型架构分组 | `FormatDetail[][]` | [] |
| `locale` | 沿用共享 locale 的宿主文案覆盖 | `object` | {} |
| `files` | 文件列表 | `ModelFile[]` | [] |
| `filesLoading` | 文件加载态 | `boolean` | false |
| `availableFormats` | 可用格式 | `FormatDetail[]` | [] |
| `formatLoading` | 架构加载态（保留原属性） | `boolean` | false |
| `showAddFile` | 显示新增文件 | `boolean` | true |
| `showManifest` | 显示 manifest | `boolean` | true |
| `extraConfigTabs` | 扩展配置页签 | `array` | [] |
| `batchUploadOwners` | 批量上传目录 | `string[]` | `["python", "skill"]` |
| `customCreateVisible` | 自定义创建方式的目录可见性判断 | `(path?: string) => boolean` | - |

#### 事件

| 事件 | 说明 | 回调参数 |
| --- | --- | --- |
| `load-files` | 请求加载文件 | `(payload)` |
| `save-config` | 保存模型配置 | `(payload)` |
| `add-file` | 新增文件 | `(payload)` |
| `batch-add-file` | 批量新增文件 | `(payload)` |
| `add-file-close` | 关闭新增文件面板 | `()` |
| `save-file` | 保存文件 | `(payload)` |
| `replace-file` | 替换文件 | `(payload)` |
| `update-file-metadata` | 更新 AI-edge 文件元数据 | `(payload)` |
| `preview-file` | 预览文件 | `(payload)` |
| `delete-file` | 删除文件 | `(file)` |

#### 用法

~~~vue
<ModelConfig
  :model="model"
  :files="files"
  :available-formats="formats"
  @save-config="saveModel"
/>
~~~

#### Rules

- 文件类型见 `modelFileDirectory.ts`，格式和 manifest 契约见 `workspace/types.ts` 与 `workspace/useModelConfigEditor.ts`。
- 批量上传与新增文件请求通过 props 回调接入，组件不固定业务 API。
- 新增文件提交期间锁定文件归属；上传失败后恢复编辑，供修改与重试。
- `upload-actions` 插槽在「创建方式」下并排扩展入口，已选文件单列在下方。插槽参数 `hasLocalFile` 可用于锁定互斥入口；未提供插槽时标题和布局不变。
- 快捷配置的模型上传表单成功后清空，失败时保留输入。内嵌表单可通过 `modelSource` 回填复用模型，回填路径、用途、归属与模型元数据；名称、用途、归属及元数据可编辑，未改的归属保留原数组。已有文件使用原上传列表样式展示，禁用本地上传，点击行尾移除触发 `remove-model-source`，由调用方处理待添加项；提交沿用确认事件，由调用方复用原文件。代码和技能步骤复用内嵌表单，通过 `customCreateAction` 和 `custom-create-option` 将已有文件入口作为「创建方式」中的同组选项，使用 `empty-content` 插入空白文件编辑器并让内嵌操作区独立于滚动表单；内嵌的批量上传列表没有待添加文件时禁用「新增文件」；内嵌且未开启 `preserve-draft` 时，新增成功会重置表单。
- `modelFileOptions.ts` 维护上传表单与快捷配置摘要共用的预置业务类型、算法模型和格式。 三项回填或选中后保留展示值，展开可看全部候选，只在主动输入时筛选。
- 在 `models` 模型文件目录单文件上传时，文件名输入框默认只回填上传文件首个 `.` 前的内容，替换文件会同步更新自动回填的名称；若用户已手动修改文件名，后续选文件不再覆盖。后续由业务类型、算法模型和模型格式字段拼接模型文件后缀。

### 宿主文件新增弹窗

模型目录可用 `#model-add-file-dialog`、其他目录可用 `#add-file-dialog` 接管新增弹窗，作用域包含 `open`、`path`、`locale`、`showBatchUpload`、`setOpen`、`submit`、`submitBatch` 和 `complete`。宿主继续转发常规新增和批量新增；外部保存成功后调用 `complete(true)` 关闭弹窗并刷新文件目录。未提供对应插槽时仍使用内置弹窗。

#### PR #389 审核修复计划（2026-12-28）

- 当前结论：AI-edge 元数据键值编辑器会把未修改的字符串值重新解析为布尔、数字、`null` 或数组；`update-file-metadata` 事件在未接入的宿主中会让编辑器持续处于保存中；新增 AI-edge 文案在宿主 locale 中没有完整映射；运行端存在对 `ModelConfig/workspace` 私有文件的深路径引用。
- 影响范围：`src/components/ModelConfig/workspace/AiEdgeModelFileMetadataEditor.vue`、`useModelConfigFiles.ts`、`defaultLocale.ts`、`src/components/index.ts`，以及运营端和运行端两个独立 core 检出。
- 实施步骤：为键值行显式记录文本/JSON 类型并保持未修改值的原类型；保持保存成功和失败都结束等待；补齐公共导出和两个宿主的三语 locale 映射；运行端改为从 `@jetlinks-web-core/components` 稳定入口导入。
- 明确不做：不改变 metadata 后端字段类型、不新增业务 API、不把宿主保存逻辑下沉到 core；两份 core 检出保持同一实现。
- 验证：执行 metadata 往返测试、保存成功/失败分支、三语键校验、受影响 SFC/TypeScript 检查、core 组件测试和 `git diff --check`。

#### PR #389 审核修复结果（2026-12-28）

- AI-edge 元数据键值行显式记录文本/JSON 类型，未修改的字符串值在确认时保持字符串，不再被重新解析成数字、布尔、`null` 或数组。
- 两份 core 的 `AiEdgeModelFileMetadataEditor` 实现保持一致，并从 `src/components/index.ts` 提供稳定具名导出；运行端宿主已改为使用公共导出。
- 运营端和运行端宿主均对 `update-file-metadata` 的成功、失败回调负责，文件保存结束后释放等待状态；未改变 metadata 后端字段契约。
- 运行端 ModelConfig locale 补齐 AI-edge 上传、元数据和修改状态三语映射。
- `ModelConfig` 对宿主暴露 `hasUnsavedChanges()`，宿主可在发布等提交动作前阻止未暂存草稿继续提交。
- 验证：两份 core 的 `tests/aiEdgeModelFileMetadataEditor.test.mjs` 通过，JSON 与 `git diff --check` 通过；运行端 `jetlinks-ai-ui` 定向构建通过。共享 UI 测试另有既有分层门禁失败和本机缺少 Playwright Chromium，运营端构建被既有 `edge-cloud-ui/api/project.ts` 导出缺失阻断。
