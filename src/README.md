# `@jetlinks-web-core` 能力文档导航

新页面先查[标准页面规范](../docs/design/标准页面规范.md)与[场景矩阵和架构边界](components/README.md)，再按需打开[基础组件](components/base/README.md)、[平台业务](components/business/README.md)或[布局契约](layout/API.md)。全量调用、风险和内部组件见[组件治理清单](../docs/组件治理清单.md)。

本工作区的组件、hooks 和工具从 core 公开入口选择。查看[公共能力迁移清单](../docs/公共能力迁移清单.md)可查到新旧入口、模块使用量和兼容范围。

`ObjectPresentation.directorySubtitle` 是所属模块声明的目录次行文本函数，只接收宿主已授权读取的行，不执行查询；返回空值时隐藏次行，未声明时由宿主采用默认展示。用户目录的生产用法见运行时身份模块 `objectPresentations.ts`。

`ObjectPresentation.directory` 可声明 `{ mode: 'tree', load }`，由所属模块按需返回完整、已授权的 `ObjectDirectoryNode[]`（id/name/children 及业务属性），消费者负责搜索保留路径、虚拟滚动、展开与选择，不按对象类型猜测树结构。未声明的类型继续使用宿主列表查询。`fields[].surface` 默认为 `summary`，`detail`/`both` 才属于补充详情；详情字段不占卡片布局。模块也可通过 `detail.component` / `detail.available` 提供只读业务详情，接收 `ObjectDetailPresentationProps`。`lineage` 为显式追踪声明，默认关闭，不能单独作为打开详情的依据。多模块对同一类型的字段按 key 合并，目录/详情/导航声明保留到对应消费入口。

`ObjectPresentation.preview` 是画布和地图使用的紧凑只读对象预览。模块只注册 `preview.component`，接收 `ObjectPreviewProps` 的对象引用、项目 ID 和宿主提供的 `AbortSignal`，在切换对象或卸载时停止自己的请求与持续资源。公共 `ObjectPreview` 负责按对象类型及业务类型解析注册、错误降级和详情导航；`ObjectPreviewPopover` 负责锚点边界、关闭和画布事件隔离。预览组件不得放置、拖拽、解绑、删除或写入对象。

本目录是 JetLinks 前端 core 层的能力入口。本文只做分类导航；具体 Props、参数、返回值、状态和副作用以分类索引、源码导出和生产用法为准。

对象展示扩展见 `types/object-presentation.ts`：业务模块通过 `objectPresentations` 提供关注字段、业务导航及可选记录组件。记录组件接收 `ObjectRecordPresentationProps`（已授权记录、来源对象、类型、列表/详情/原位展开模式，可选 expanded 状态），宿主维护查询、展开与导航；`record.itemHeight` 声明固定摘要行高，原位详情使用 VirtualScroll 的 expandedItem 插槽实测高度。组件不依赖本体模块，缺省展示由消费者提供。

## 阅读顺序

1. 根据任务类型打开下面对应的分类索引。
2. 从分类索引选择 1～3 个候选能力，再打开候选目录或文件旁的说明文档。
3. 用对应的 `index.ts` 核验根入口导出；文档、目录名和全局注册名都不能单独证明 API 可用。
4. 查看目标页面或相邻生产代码，确认当前版本的真实调用方式。
5. 文档与源码或生产代码冲突时，以源码导出和生产代码为准；文档缺失不代表能力不存在。

## 分类索引

| 任务类型 | 索引 | 事实源 | 说明 |
| --- | --- | --- | --- |
| 项目级组件、页面壳和交互封装 | [components/README.md](components/README.md) | [components/index.ts](components/index.ts) | 组件场景映射、注册名、具名导出和单组件 README |
| 可复用响应式逻辑 | [hooks/README.md](hooks/README.md) | [hooks/index.ts](hooks/index.ts) | Hook 用途、根入口/深层路径和副作用边界 |
| 通用函数、运行时和数据转换 | [utils/README.md](utils/README.md) | [utils/index.ts](utils/index.ts) | 工具按场景分组，标记根入口与深层路径 |
| 跨页面共享状态 | [store/README.md](store/README.md) | [store/index.ts](store/index.ts) 及各 store 源文件 | Pinia store 的职责、状态范围和导出事实 |
| 模板指令 | [directive/README.md](directive/README.md) | [directive/index.ts](directive/index.ts) | 指令安装、菜单条件渲染及编译边界 |
| core 页面和页面族 | [views/README.md](views/README.md) | `views/**`、路由入口和相邻页面 | 页面目标、入口、状态流和可复用能力 |
| 智能体契约与能力扩展 | [首页智能体能力扩展](../docs/首页智能体能力扩展.md) | `layout/components/AiChat/agentConversationContracts.ts`、`generalAgentExtensions.ts` | 业务工具、工作流和展示语义注册；UI provider 按公共契约接入，不反向依赖具体 UI 模块 |
| 布局与侧边栏用户菜单 | [layout/components/LayoutSidebarUser.vue](layout/components/LayoutSidebarUser.vue) | [style/layout.less](style/layout.less) | 头像摘要、主/子账号标签与纵向快捷入口；退出加载保持各行等高。 |
| 通知下拉面板 | [layout/components/NoticeInfo.vue](layout/components/NoticeInfo.vue) | `layout/components/Notice.vue` | 消息与未读摘要、通知/公告分类、紧凑消息列表和统一消息中心入口；正文按视口限高滚动。 |
| 整页高度与滚动 | [layout/FullPage.vue](layout/FullPage.vue) | `layout/components/RouteContentSurface/index.vue`、`components/ContentPanel/index.vue` | 页面高度、祖先底部间距及窗口缩放；生产入口包括角色页和组织页。 |

当前用户菜单的实现与验证边界见下文“顶部用户菜单”。

## 项目应用续接

`/application-entry?applicationId=<id>` 在项目站点内完成应用进入：沿已有项目 Token 启动，只要求登录，不要求项目管理菜单；实际应用访问仍由成员列表、自助绑定及后端 `_redirect` 校验。此入口不接收目标 URL 或 Provider 参数，避免公网控制台直接请求内网 API。`api/application.ts#getBusinessApplicationEntry` 消费后端授权结果中的 `provider/name/customDomain/location`：内建应用复用 `prepareApplicationAccess`，第三方仅跳转服务器生成的 HTTP(S) 地址，不携带项目 Token。

该入口需与返回上述可信元数据的认证服务配套，缺少 Provider 明确报错，不猜测目标类型。`tests/applicationEntry.test.mjs` 覆盖成员、本人绑定、拒绝、非法目标、协议及离页取消；跨站实际跳转由控制台端联调验证。

定向验证：应用续接 14 项通过，Vue SFC 编译、三语言资源和 `git diff --check` 通过；全量类型检查有 512 条现有诊断，本次文件无诊断。原应用加载 36 项有 3 项失败，替换为原始 `api/application.ts` 的基线同样失败。模块构建被既有缺失依赖 `@huggingface/transformers` 阻塞，需补齐后重跑 `pnpm build -- --module-name authentication-manager-ui`；不以定向用例代替完整构建和实际浏览器跳转。

历史交付入口：退出菜单提交 `aebcab1`，构建内存配置提交 `1def30c`；PR https://github.com/jetlinks-v2/jetlinks-web-core/pull/164。

## 页面资源加载失败

`App.vue` 的 `vite:preloadError` 监听和 `router.onError` 共同识别动态 JS/CSS 加载失败，复用 `utils/resource-load-error.ts` 的 Ant Design Vue 警告弹窗；同一时间仅展示一个弹窗，只提供“刷新页面”按钮，点击后重新加载当前地址。开发环境的 `Failed to fetch dynamically imported module`、`Outdated Optimize Dep`、`Importing a module script failed` 等路由组件错误同样会提示，导航入口会消费 `router.push` 拒绝以避免未捕获 Promise。关闭图标、遮罩关闭和 Esc 关闭均禁用。文案位于 `locales/lang/zh.json`、`en.json`、`ja.json`，说明可能发生系统更新，并单独换行显示“注意：刷新会清除尚未保存的内容！”；原始异常继续传播，供路由错误处理结束加载状态。组件卸载时移除监听并销毁弹窗。该能力只调整运营端 core 的失败反馈，不包含版本轮询、自动刷新或部署配置变更，也不能覆盖入口脚本自身尚未加载成功的情况。

验证：Vue SFC 编译、新增错误处理的定向严格类型检查、三种语言资源、样式门禁与差异空白检查通过；在 Chromium 中使用实际错误处理代码、Vue、vue-i18n 和 Ant Design Vue，验证单按钮、并发错误去重、非资源错误忽略、关闭限制、真实整页刷新与卸载清理通过。生产构建在加载 Vite 配置时因当前环境缺少 `vite-plugin-mkcert` 中止，尚未验证完整应用构建及线上发布后的真实资源失效场景。当前无独立 lint 脚本；补齐依赖后，在 `ui/` 重跑 `pnpm build`，并在生产预览中模拟旧 JS/CSS 404 验证完整路由恢复。隔离验证脚本、截图及构建日志位于 `/tmp/jetlinks-resource-dialog.7t5BBH/`。

## 浏览器本地页面翻译

运行时顶栏提供使用现有 i18n JSON 的中、英、日。额外语种由 `locales/translation/languages.ts` 的 `machineLanguages` 声明，当前清单为空。浏览器保存过韩语或繁体中文偏好时，页面继续使用已选的内置语种。接口请求的 `Accept-Language` 和规则编辑器的 `editor-language` 同样使用内置语种。

平台配置了 `front.languages` 时，顶栏按配置顺序提供内置语种。配置保存后，`locales/frontLanguage.ts` 同步内置词库和请求语种，页面翻译随当前词库切换。清空配置后恢复默认的中、英、日选项。

`locales/translation/runtime.ts` 按语言对维护准备状态。语言菜单用加粗标识当前语种，其他机翻选项按当前方向显示下载、进度、就绪或重试。点击目标语言名才切换界面。页面刷新后按保存的语种顺序恢复已就绪的翻译阶段。某一步缺包或不支持时显示上一可用语种。浏览器只持久化语种顺序和模型文件，业务文本和译文留在内存中。连续机翻可能累积误差。

`locales/translation/page/usePageTranslation.ts` 增量处理标记区域内菜单、表头、列表、按钮、提示和弹层的可见源语言文本。`store/menu.ts` 提供当前内置词库下的已知菜单文案，使日文标题和子菜单能够直接翻译。混合文案可用 `data-translation-source="ja"` 等标记实际语种。表单值、编号、编辑器、iframe、Canvas 和 `translate="no"` / `data-no-translate` 区域保留原内容。平台设置预览和布局中的品牌标题，以及用户菜单与个人中心的名称或头像文字，使用 `data-no-translate` 保留原文。

### 英语和日语页面翻译

英语和日语使用各自的 i18n 词库，并通过 `locales/translation/page/usePageTranslation.ts` 和额外语种共用标记规则。已是目标语种的文字直接显示。选择默认中文时直接使用中文词库和接口原文，页面翻译在中文模式下停用。

- `locales/translation/page/source.ts` 优先使用 `data-translation-source`、词库和字形识别原文。未标记的汉字文案以系统默认中文作为回退，已识别的日文、英文等内容使用实际源语种。
- Chrome 由 `layout/hooks/useRuntimeLanguageMenu.ts` 复用选择英语或日语的点击，优先准备当前页面所需的语言对。每次有效点击可启动一个缺失语言对的下载，准备结束后刷新切换。其他缺失语言对复用后续正常点击准备。Firefox 在英语或日语界面首次需要翻译时，从站点准备共享模型。菜单把下载进度和状态显示在对应语言右侧，与额外语种的下载按钮对齐。
- 下载失败时使用目标语种词库和接口原文。模型就绪后，当前及后续进入视口的正文和提示会翻译到所选语种。选回中文时恢复中文词库和页面原文。

### 指定区域翻译

`runtime-ui` 的页面机翻仅处理带 `data-translate` 的元素及其 DOM 后代。`locales/translation/page/dom.ts` 识别标记和排除规则，`locales/translation/page/controller.ts` 处理可见正文、`title`、`placeholder` 和 `aria-label`。移除标记会恢复译前显示的内容。挂载到其他位置的弹层通过自己的 DOM 容器标记。

按需给业务元素添加 `data-translate`。`data-no-translate` 能保留已标记容器中的个别字段。

```html
<section data-translate>
  <p title="复判结果">复判结果</p>
  <span data-no-translate>网关 A-1</span>
</section>
```

### 模型部署

- Chrome 138+ 使用 [Translator API](https://developer.chrome.google.cn/docs/ai/translator-api?hl=zh-cn) 管理语言包，按浏览器报告的方向开放翻译。首次准备依赖 Chrome 的语言包下载服务。
- Firefox 使用 `locales/translation/local/` 的 Web Worker、Transformers.js 和 ONNX Runtime Web 在本地推理。首次准备从站点下载量化模型和 WASM（约 662 MB），存入浏览器 Cache Storage。英语、日语和韩语等方向共用权重，简体到繁体中文直接使用 OpenCC。模型下载后刷新可复用缓存。清除站点数据后可重新下载。
- Firefox 尚未缓存模型且站点无法提供模型清单时，语言菜单提示站点模型暂不可用。新检出或本地模型目录被清理后，可重新执行准备命令，再打开语言菜单检查下载状态。
- 在 `runtime-ui` 更新 core 子模块引用时一并更新 `pnpm-lock.yaml`，记录新增的 Transformers.js 和 OpenCC 依赖。安装依赖后，执行 `pnpm -F jetlinks-web-core prepare:translation-model` 初始化 Firefox 模型。准备脚本按固定版本下载并校验权重，将资产放入 `jetlinks-web-core/public/local-translation/`。正式部署时再执行 `pnpm build`，静态资产随 Vite 产物部署到同一站点。准备机器可设置 `TRANSLATION_MODEL_ORIGIN` 指向兼容的模型镜像。内网客户通过部署站点获取文件，页面文本只在客户浏览器内处理。浏览器需要 HTTPS 或本机 `localhost` 安全上下文。

### 验证

模型准备脚本已验证能校验已有模型并生成清单。

在 `runtime-ui/jetlinks-web-core` 执行 `node --test tests/menuLocale.test.mjs tests/pageTranslation.test.mjs` 验证翻译逻辑及旧语种偏好回退。`pnpm test:page-translation-browser` 使用可控 Chrome API 验证英日自动下载、下载失败后切换和重试、复判正文和标题、仪表盘文本、动态弹层、跳过标记及中文原文展示。连续翻译与额外语种菜单用例在测试构建中启用韩语和繁体中文。浏览器测试使用 Playwright，可用 `PAGE_TRANSLATION_PLAYWRIGHT_MODULE` 指向已安装的模块。

指定区域规则的 Chrome 回归覆盖未标记文字和标题保留原文、标记增删时翻译与还原，以及嵌套排除的优先级。

合并 `2.20` 后，上述翻译用例与 `tests/platformSettings.test.mjs`、`tests/frontLanguage.test.mjs` 共有 66 项通过。后者另有 3 项依赖当前工作区缺少的 `saas-manager-ui`，补齐模块后可重跑。Chrome 回归覆盖保存平台语言后的菜单排序、额外语种暂停和恢复，以及当前语言被移除后即时切换词库并重新补译。Firefox 使用真实模型复测通过。

在独立 Chrome 158 配置中验证 `zh → en` 和 `zh → ja` 的原生模型准备均达到 100%，刷新后可翻译复判正文和悬浮标题。在运行中的资源仪表盘验证英文界面和列表滚入视口后自动翻译。

准备模型后执行 `pnpm test:page-translation-browser --firefox`，在 Firefox 159 验证英日首次翻译自动准备、复判正文和标题、本地模型复用和切回中文。真实模型通过日文 → 韩语 → 繁体中文的切换验证。阻断页面刷新后的模型下载请求仍能恢复译文。

合并 `2.20` 后在 `runtime-ui` 执行 `pnpm build --outDir <临时目录>` 通过，产物含翻译 Worker 及完整的 7 个模型和运行时文件。全量 `pnpm exec vue-tsc --noEmit --pretty false -p tsconfig.json` 仍报告 511 条诊断，翻译和语言配置逻辑无诊断。工作区无独立 lint 命令，差异空白检查通过。

## 顶部用户菜单

运行时 `layout/components/LayoutSidebarUser.vue` 使用 264px（16.5rem）紧凑纵向下拉：顶部摘要按姓名、账号、角色三行排列，首个角色及多角色 `+N` 提示在账号下方并与账号左对齐；无角色时不渲染角色行。姓名使用摘要内容列宽度，`style/layout.less` 的 `layout-sidebar-user__roles-row` 使用主题间距。`layout-sidebar-user__role-name` 允许角色名换行，由公共 `j-ellipsis` 将超长角色名限制为一行并显示省略号，悬停可查看完整名称。数量标签保留独立空间，多角色列表复用 Tooltip。保留菜单入口及角色权限逻辑，运营端 `ui/` 不在本次范围内。

长角色省略通过 Vite 组件定向构建和浏览器验证。隔离账号数据覆盖中英文长名称、短名称、无角色、`+N` 标签和悬停查看完整名称。已在本地个人中心的登录态下确认样式生效。

角色换行验证：实际 Vue 脚本/模板、布局 Less 及组件预览 bundle 编译通过，`git diff --check` 通过。使用实际菜单组件、布局样式、Ant Design Vue 与隔离账号数据，在浏览器确认姓名、账号、角色纵向排列且左边界一致，单角色、多角色、无角色及长账号场景均无横向溢出，浏览器未报告错误或警告。当前登录页未提供可用会话，真实登录菜单待通过 `pnpm dev` 验收；本次未运行全量 typecheck/build，工作区无独立 lint 脚本，发布前执行本节下方命令。

账号判断复用 `/user/detail` 返回的 `type.id` 及 `store/user.ts` 的 `isSubAccount`，顶部菜单不展示主/子账号及 `type.name` 用户类型标签。姓名、账号及角色内容保持相同左边界；角色按接口实际数据去重，首个角色以标签展示，多角色以 `+N` 标签结合 Tooltip 展开全部角色清单。长姓名、账号及角色单行省略并保留完整内容提示。此调整仅影响顶部菜单摘要，账号类型和角色权限保持现有业务规则。后端接口与权限规则无需调整。

`layout/components/useLayoutSidebarUser.ts` 承接展示派生、入口导航和退出状态；消息角标复用 `useHeaderNotice.ts` 写入 `store/user.ts` 的未读结果，不另建查询或实时订阅。入口沿用 `account/center` 路由及 `CenterTabKey`，每次导航同时携带规范化的 query.tab 与兼容旧入口的 params.tabKey；BindThirdAccount 映射为 BasicInfo。内容及 Store 由个人中心的 URL 监听统一同步，避免同页导航清空 query 后被框架侧栏恢复为默认页，也避免 Store 与路由竞争更新。项目覆盖页复用 core 个人中心，显式导航继续清除旧通知上下文。头像菜单的快捷入口通过 `layout:sidebarUserMenu` 按入口 key 支持产品模块替换。按用户要求，本次直接修复，未重复复现或运行检查/构建。

验证：两处 Vue 脚本与模板、相关 TypeScript 语法、布局 Less 和中英文词条检查通过，差异空白检查通过。使用实际菜单组件、菜单 hook、AppTag、项目个人中心和 Ant Design Vue，在同一个浏览器页完成 30 项隔离交互检查，覆盖 240px 布局、375px 长名称、角标 0/7/99+、中英文、主/子账号标签、三个入口及重复导航、旧通知清理、退出加载等高、防重复点击、失败恢复与成功回跳；浏览器没有错误或警告。接口、Store 宿主与业务子组件使用替身，尚未进行真实主/子账号登录及后端退出联调。

顶部排版验证：实际菜单 Vue 模板、hook、AppTag 与布局 Less 的定向编译通过，差异空白检查通过。22 项浏览器组件检查通过，覆盖头像和姓名对齐、中文身份标签同排、用户类型的中性层级、长账号、375px 窄屏、长英文类型换行、主/子账号、空类型及 16/18px 根字号；补充验证长角色独立省略且不遮挡用户类型。浏览器没有错误或警告；使用隔离账号数据，真实登录态仍待验收。

工作区没有独立 lint 脚本；遵循设备性能约束，本次没有运行全量 typecheck/build。发布前在 `runtime-ui/` 执行 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json` 和 `pnpm build`，并补充真实登录态验收。仅需发布运行时前端静态资源，无后端服务重启要求。

## FullPage 高度约束

高度契约：`layout/FullPage.vue` 累加组件自身的底部 `margin` 与祖先容器实际的底部 `padding`、边框，并与 `padding` prop 的预留值取较大值，再额外扣除 `extraHeight`；所有模式在窗口缩放时重新计算。`fixed=false` 继续使用最小高度并允许内容自然增长，`flex` 模式保留既有溢出补偿；各页面无需单独配置底部间距。改动仅位于运行时共享组件，不涉及业务接口、路由或运营端 `ui/`。

浏览器验证：`modules/authentication-manager-ui/views/system/Role/index.vue` 和 `Department/index.vue` 的根节点高度从 `903px` 恢复为视口高度 `899px`，角色页维持默认非 `flex` 配置，组织页两个嵌套 `FullPage` 均正确取高。角色页在 `1536×899`、`1440×800`、`1280×720` 下根节点溢出均为 `0px`，表格内部滚动、分页和左栏收起/展开正常。已有 `Role/Detail/index.vue` 的 `flex` 模式根节点无溢出；`Menu/index.vue` 的 `fixed=false` 模式使用 `767px` 最小高度，长内容自然增长至 `819px`，未裁切内容。

编译与类型验证：`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过（53.70 秒），`git diff --check` 通过；`FullPage.vue` 为 135 行。`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 仍报告改动前相同的 605 项工作区诊断，输出逐字一致，`FullPage.vue` 无诊断；当前未配置 lint 脚本。

## 顶部消息弹层

顶部未读角标使用 Badge 小尺寸，并向按钮内侧、下方偏移，为顶栏上沿留出间距；铃铛点击区域继续保持 2rem。

登录通知扩展计划：`layout/components/noticeLoginHandler.ts` 提供业务中立的 `notification-login:handlers` 注册消费入口；`useHeaderNotice.ts` 在通知通道首次初始化成功后按 provider 顺序执行一次，并只传递 provider 集合、应用上下文和刷新回调。具体公告查询、弹窗文案、详情组件和已读写入仍由业务模块负责，core 不识别 `SystemBulletin` 或调用公告接口。该扩展不在通道重试、铃铛展开或实时通知刷新时重复执行。

业务模块还可在 `notification-provider:default` 注册项中提供 `metadata()` 和 `dataSource`，为不写入通用通知收件箱的消息提供独立接收入口。`dataSource` 负责查询、未读统计、状态确认、全部确认以及可选的本地状态/实时订阅；`layout/components/noticeListHandler.ts` 将铃铛、个人中心和角标请求分派到对应数据源，未注册分类继续使用原通知接口。共享 core 不保存业务确认数据，也不识别具体公告接口、Topic 或存储键。

未读汇总以 `queryNoticeUnreadSummary(providers, params)` 的 `providers` 为路由范围，调用方不应通过 `params.terms` 另行限制 provider；函数按注册关系递归移除旧 provider 条件、为每路生成唯一范围，并保留其他筛选分组、排序和分页。普通接口只接收本路 provider 的响应，每个分类仅采用一个计数；独立分类只采用自身数据源的计数，即使旧后端仍返回历史公告，也不重复累计。任一路失败或数量非法时抛出错误，由铃铛和消息中心保留上次成功数量。入口为 `layout/components/noticeListHandler.ts`，不改后端或公告本地确认规则。

修复提交：`d47a9c68f1976ba05780f4758caa6a24c006fe49`；交付入口：[PR #234](https://github.com/jetlinks-v2/jetlinks-web-core/pull/234)，目标分支 `2.20`。

验证：在 core 目录执行 `node --test tests/noticeDataSource.test.mjs tests/headerNotice.test.mjs tests/noticeUtils.test.mjs src/views/account/center/personalCenterFlows.test.mjs`，最新 `2.20` 基线的交付分支 94 项通过，覆盖实际铃铛 hook 与汇总函数组合、历史公告混入、3 条通知与 1 条公告从 4 降至 3、失败保留及重试、99+、条件隔离和非法响应。实现阶段原工作区的 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json --pretty false` 有 606 项诊断，与原版源码基线逐条一致，改动文件无诊断；原工作区公告模块生产构建通过（11194 个模块，2m27s，通过临时 `.mjs` 调用原 Vite `build()` API 传递模块参数），交付分支的修复代码和两个改动测试文件与该验证版本 SHA-256 一致，复用该构建及类型证据。没有独立 lint 脚本，改动文件 `git diff --check` 通过。修复没有 SaaS 条件分支，项目内及私有化须更新到包含该修复的 Core 后重新构建发布主应用资源；仅更新公告业务模块不足以更新宿主铃铛。测试使用模拟接口，真实后端及三种部署页面未验收，部署后须复验接收新通知/公告、确认公告、刷新及全部已读。

独立数据源可声明 `confirmOnDetail: true`，让原详情确认按钮在成功写入业务确认状态后关闭；关闭或取消不确认。`subscribe` 与 `subscribeRealtime` 都必须返回释放函数，分类变化、账号变化或 Vue Scope 销毁时由 core 取消监听。接收分类通过 `metadata()` 合并，不要求当前用户拥有对应发送通道配置；订阅设置仍只读取真实通道。

本次按现有顶部消息弹层做局部改版：保留铃铛、当前用户消息接口、实时订阅和详情接管，内容按“消息标题与未读摘要 / 通知与公告 / 紧凑摘要列表 / 进入消息中心”组织。沿用 Ant Design Tabs、Dropdown、Button 和主题色、圆角、边框；不改导航框架或后端通知规则。

实现入口为 layout/components/Notice.vue、NoticeInfo.vue、NoticeItem.vue；查询、分类、失败重试和跳转归属 useHeaderNotice.ts，分类工具与消息类型归属 noticeUtils.ts。分类依据与消息中心相同的真实 provider 目录及公告注册元数据；整行打开原详情流程，底部进入当前分类的消息中心。列表限高滚动，未读数量继续复用用户 Store，空态与请求失败分别反馈。 底部入口使用 Ant Design RightOutlined，箭头按主题小字号渲染并继承链接颜色，与文字通过 inline-flex 和统一间距居中对齐；图标自身使用 1em 方形 flex 容器与零行高，消除内联 SVG 基线预留导致的垂直偏移。垂直对齐验证直接加载 9200 当前源码及平台字体：默认字号下 SVG 与文字中心偏差为 0px，18px 根字号及 390px 窄屏下约 0.008px；当前登录态页面已目视确认。弹层默认沿用 Ant Design 的 document.body 挂载，避免顶部栏的图标颜色、字号及行高进入消息正文；显式 getPopupContainer 仍优先采用调用方容器。此前隔离预览未覆盖顶部栏的真实样式边界。补充验证已直接在用户使用的 localhost:9200 登录页签中完成：修改前按钮为蓝色、箭头最终为黑色 18px，默认挂载恢复后，运行页面的箭头显示为与文字一致的蓝色小图标，弹层仍正确对齐铃铛。该修复只改变默认挂载边界，无需重启后端。

验证：headerNotice.test.mjs 与 noticeUtils.test.mjs 共 17 项通过，覆盖真实分类、无通道公告、目录部分失败、未读数量保留、列表失败重试、迟到响应、原详情接管和消息中心导航。5 个改动 Vue/TypeScript 文件的脚本、模板、Less、中英文词条与行数检查通过，noticeUtils.ts 定向严格 TypeScript 检查与差异空白检查通过。隔离浏览器以真实消息组件及 Ant Design、模拟接口完成 20 项检查，包含 380px 桌面弹层、390px/500px 高窗口、中英文、摘要与标题截断、独立滚动、底部入口固定、整行点击、分类跳转、错误/空态及重试；控制台无警告或错误。

顶部“通知”和“公告”页签仅显示有效未读，最多请求 12 条：普通通知继续使用有效未读接口，注册的独立接收源由 queryNoticeRecordsNoPaging 显式追加 state=unread，并以 AND 分组保留原筛选条件、排序和分页；个人中心的完整列表不追加此条件。业务注册的历史列表加载器不参与顶部查询，公告标题与摘要仍由注册文本解析器补齐。已读历史进入消息中心查看，不追加到未读弹层中。未读查询修复的定向验证：noticeDataSource.test.mjs、headerNotice.test.mjs 与 noticeUtils.test.mjs 共 28 项通过，覆盖独立源在分页前筛选未读、有无无分页入口、原 OR 条件不绕过未读限制、消息中心保留完整列表、普通通知继续走有效未读接口和查询入参不被修改；差异空白检查通过。浏览器确认当前使用 rt-uat.jetlinks.cn 的部署资源，本次修复仅在本地，发布运行时前端后须复验“角标为零且公告已读时顶部弹层为空”，未更改真实消息的已读状态。未配置独立 lint 脚本，按设备性能约束未执行全量 typecheck 或构建；真实后端消息收取及各业务详情仍需登录环境验收。发布前在 runtime-ui 执行 pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json 和 pnpm build；上线仅更新运行时前端资源，无后端重启要求。

## 弹窗样式边界

`style/components.less` 的表单弹窗内边距、标题分隔线和底部栏样式只适用于 `.ant-modal:not(.ant-modal-confirm)`；确认、警告、信息等静态弹窗沿用 Ant Design 的标准留白和按钮布局，统一圆角仍读取主题变量。普通表单弹窗继续保留原有标题、正文和底部栏规则。

## 文档维护约定

- 新增或稳定调整的公共能力，先在对应分类索引增加一行，再在能力目录或文件旁增加简要说明。
- 单项说明至少写清：解决的问题、适用/不适用场景、实际导入路径、关键参数或返回值、副作用、最小示例和一个生产用法定位。
- 需要区分根入口、全局注册和深层路径时，明确标注“根入口导出”“全局注册名”或“仅深层路径”。
- 页面说明只描述终端用户任务、页面入口、关键状态和真实数据来源；不要把临时排查记录或设计草稿放入这里。

## 顶栏搜索扩展

`layout/components/MenuSearch.vue` 通过 `layout/menuSearch` RegistryComponent 扩展结果区域，向业务组件传递 `keyword`、`composing` 与 `onSelect`；菜单权限和本地过滤保持原链路。扩展组件自行管理远程结果及状态，选择完成后调用 `onSelect` 关闭面板。core 不依赖具体文档服务。主页搜索仅检索功能菜单，输入占位文案为“搜索功能”，英文和日文同步；auth 已移除关键词文档搜索扩展及 GET 请求封装，通用扩展机制继续保留。顶栏文档中心浮窗与 `DocumentHelp` 的平台配置说明、静态内容独立提供，不再调用文档搜索接口。
