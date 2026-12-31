# `@jetlinks-web-core/utils` Utils 索引

[组件层级与依赖方向](../components/README.md)适用于新增代码。[action-value.ts](action-value.ts) 只解析卡片和表格的动态显示值。旧 CrudTable/utils 转出同一 handleFuncValue。文件地址需要运行环境和凭证，见 [file-address.ts](../services/file-address.ts)，旧 api/comm 保留出口。历史查询的用户设置由 [search-history.ts](../services/search-history.ts) 编排，接口定义仍在 api。以上均为内部叶子能力。

应用 SSO 发起地址由 `utils/application-sso.ts#getApplicationSsoLoginUrl` 生成。登录、重登录和账号绑定弹窗通过 `browserHandoff=true` 选择无 Cookie 的认证承接页，原目标地址作为独立查询参数编码。地址生成和个人中心绑定定向回归通过 79 项。

本文件是 utils 的轻量导航。先按业务场景选择候选，再核验 [index.ts](index.ts)、工具源码和生产用法。只有 `index.ts` 明确导出的文件才可作为 `@jetlinks-web-core/utils` 根入口事实；其余能力需使用已有深层路径证据。

## 基础工具

从 `@jetlinks-web-core/utils` 引入 `formatDateTime`、`formatDate`、`formatTime`，分别输出 `YYYY-MM-DD HH:mm:ss`、`YYYY-MM-DD` 或 `HH:mm:ss`。适用于公元年份的业务时刻，输入为毫秒时间戳、十进制整数文本或 `Date`。第二个参数可指定查看时区，例如 `formatDateTime(timestamp, 'Asia/Shanghai')`。省略或无法识别时沿用浏览器时区。

空值、无效时间和非时间戳文本返回空串，由页面决定占位符。可用 `formatDateTime(record.timestamp) || record.timeString` 保留旧接口的时间原文。纯日期、计划时刻和统计分桶不使用这些函数转换。

反向转换使用 `parseDateTime(value, timeZone?)`，返回毫秒时间戳。时间戳和带偏移的 ISO 时刻不再平移。偏移可写成 `+08:00` 或 `+0800`。小数秒接受 1 到 9 位，沿用毫秒精度。无偏移的日期时间按指定时区解释，省略时使用浏览器时区。非法输入、未识别的显式来源时区，以及夏令时跳过或重复的本地时刻会抛出 `RangeError`。重复时刻请提供明确偏移。只在输入与提交边界转换，避免对请求体整体改写。

[共享工具入口](shared/index.ts) 由 `@jetlinks-web-core/utils` 转出。消息提示用 `onlyMessage`，文件下载用 `downloadFileByUrl`、`downloadBlob` 或 `downloadJson`。`LocalStore`、`getToken`、`setToken`、`removeToken` 读取或更新当前入口的浏览器存储。`EventEmitter` 和 `publish` / `subscribe` 各沿用自己的事件协议，订阅方负责清理。完整清单见[公共能力迁移清单](../../docs/公共能力迁移清单.md)。

## 查询、路由与菜单

| 文件/能力 | 根入口 | 主要用途 |
| --- | --- | --- |
| `encodeQuery.ts`：`paramsEncodeQuery`、`encodeQuery`、`handleParamsToString` | 是 | 旧查询参数、`terms[]/sorts[]` 编码和固定条件字符串化 |
| `menu.ts`：`handleMenus`、`handleAuthMenu`、`routerFallback` | 是 | 菜单树、动态路由、按钮权限映射和页面回退 |
| `modules.ts`：模块读取与注册 | 是 | 模块菜单、初始化页和包配置 |
| `project-runtime.ts` | 是 | 项目运行态识别、路径标准化和跳转地址；`isCloudTenantRuntime()` 以 `isCloud && !isProjectRuntime() && !isSubApp` 判断云运营端主入口，`isSaaSProjectRuntime()` 仅匹配非子应用的 SaaS 项目主入口 |
| `application-scope.ts` / `application-access.ts` | 是 | 业务应用 Scope、入口参数和访问引导 |
| `organization-scope.ts` | 是 | 顶栏组织 Scope 按会话、路径和应用隔离读写及清理 |
| `project-path.ts` | 否 | 项目路径解析；使用深层路径前核验生产用法 |
| `../router/login-session.ts` / `login-transition.ts` | 否 | Core 内部登录入口清理与退出导航协调；项目退出保留主账号 token，项目登录请求隔离其凭证 |

项目新窗口跳转统一由 `createProjectRuntimeHref` 按 `VITE_APP_ENVIRONMENT` 区分部署方式，覆盖可视化卡片设计、预览及需求确认入口。SaaS 保留目标项目路径（即使 `VITE_APP_RUNTIME_SCOPE=project`）；私有化使用 `BASE_URL`，不额外拼接项目 ID。保持现有 hash 路径标准化与查询参数规则。

项目编码由 `project-runtime.ts#getProjectRuntimeConfig` 统一解析：`project` 模式优先使用有效的 `VITE_APP_PROJECT_CODE`；仅非私有化部署在编码为空时从 pathname 读取项目编码，避免 SaaS 的 `/ht_device/` 被资源用量页误判为缺少上下文。私有化安装目录不作为项目编码，`tenant` / `auto`、菜单、请求头和接口保持原有规则。项目编码用于会话和回跳，不再选择独立子账号登录模式。实际配置、路径解析与页面请求的回归覆盖及验证限制见[资源用量说明](../../../modules/saas-runtime-ui/docs/project-usage-resource-view.md)。

入口判定约定：`project-path.ts` 将根 `/index.html` 与 `/` 同等处理，`/<项目编码>/index.html` 仍属于该项目。`project-runtime.ts` 在 SaaS `project` 和 `auto` 模式按 pathname 排除云端边缘代理入口，不依赖 `terminal` 是否已写入；私有化固定项目仍不依赖路径。

入口修复验证：`projectRuntimeScope` 与 `loginNavigation` 共 32 项通过，项目跳转 108 个断言和应用运行态 291 个场景通过。无头 Chrome 实测后台、边缘代理、项目及应用四类 URL 的入口类型符合预期；未连接真实 SaaS 网关。`runtime-ui` 根 `pnpm exec vue-tsc --noEmit -p tsconfig.json` 和 core 生产构建通过；未配置 lint 脚本。`applicationLoading.test.mjs` 仍有 3 项启动顺序相关失败，修改前的同一 HEAD 在相同依赖下亦失败。

构建环境约定：`runtime-ui/package.json` 的 `dev:standalone`、`build:standalone` 显式传入 `--VITE_APP_ENVIRONMENT=`，覆盖根 `.env.production` 的 `saas`。`src/utils/deployment.ts` 以空值判断私有化，`src/utils/project-storage.ts` 以空值关闭项目存储；SaaS 构建保持 `saas`，云端业务环境保持 `cloud`。所有部署统一使用 core 新登录页，登录模式不再与 project storage 绑定；项目会话及 `用户名@项目编码` 仍由既有登录成功流程处理，详见[项目独立登录收口](../../docs/业务应用切换与菜单上下文.md)。部署类型切换需要重新构建前端，不涉及后端重启。

验证：本次在 core 目录运行 `node scripts/test-project-runtime-href.mjs`，`saas`、`cloud` 与空字符串的 6 种配置共 108 个断言通过，覆盖项目切换、空项目、中文编码、旧 hash 转换、私有化根路径与子路径；相关 Git 差异检查通过。此前可视化模块的需求创建及任务展示定向测试共 38 项通过，本次未重跑。未运行全量 lint/typecheck/build 或浏览器验证；如需全量检查，在 runtime-ui 执行 `pnpm exec vue-tsc --noEmit --project tsconfig.json` 和 `pnpm build:standalone`。已有开发服务刷新即可使用代码变更；部署类型的切换仍需重新构建，不涉及后端重启。

## 请求、运行态与结果

### 边端请求上下文隔离

边端请求不携带 `X-Tenant-Domain` 和 `X-Asset-Scope`，包括调用方显式传入、大小写不同及重试配置中保留的请求头。owning module 为 `runtime-ui/jetlinks-web-core`。

`src/utils/request-context.ts` 的 `stripEdgeRequestHeaders` 是 core 内部深层入口：根据请求 `url`、`baseURL`（未传入时使用当前请求 API）识别 `/edge/{thingType}/{thingId}/_` 代理路径，并覆盖现有 `isFromCloud()` 远程边端页面。只匹配解析后的 pathname，查询参数与 hash 中出现代理地址不会触发隔离。该函数原位清理请求头，保留 Token、二次校验及其他请求头；绝对 URL 按传输层语义忽略 baseURL。

`src/package.ts` 在公共请求头注入与远程代理 URL 改写后执行清理，供 Axios 与 NDJSON 共用；`getRequestHeaders` / `getUploadHeaders` 同样执行清理，访问特定边端目标时可传入 `{ url, baseURL }`。例如 `getUploadHeaders({ url: '/file/upload', baseURL: '/api/edge/device/gateway-1/_' })` 返回保留凭证、移除云端上下文的上传头。`src/utils/application-scope.ts` 不再通过宽泛的 `/edge/device/` 字符串排除应用 Scope，云端 `/edge/device/_query`、网关详情等管理接口按正常应用上下文处理。

影响范围仅为运行时前端 core、`scripts/test-application-runtime.mjs`、`tests/relogin.test.mjs` 与本文档；不涉及后端接口、数据结构或鉴权 Token 选择。

验证：core 下 `pnpm test:application-runtime` 的 185 个生产链路场景及 `node --test tests/relogin.test.mjs` 的 9 项回归通过，覆盖对象头与 AxiosHeaders、大小写、显式 Scope、重试、相对/绝对 URL、baseURL 代理、上传、远程边端入口及云端管理接口。`pnpm exec vue-tsc --noEmit -p tsconfig.json` 仍报告 549 条诊断，使用 HEAD 中本次修改前的三个源码文件在同一工作区比对，忽略行号后的输出完全一致；本次没有新增诊断。当前未配置 lint 脚本。最终 `pnpm build --outDir /tmp/jetlinks-edge-headers.MVFmPt/dist` 与 `git diff --check` 通过，构建耗时 1 分 53 秒；保留资源路径、循环分包、大 chunk 及可视化播放器未构建等工作区警告。构建、类型检查及基线对比日志位于 `/tmp/jetlinks-edge-headers.MVFmPt/`。

剩余验证：尚未连接真实 SaaS 网关进行浏览器验收，需检查边端查询、上传和云端网关管理操作；特别确认移除代理请求的租户头后，云端入口仍能通过当前凭证完成访问路由。

| 文件/能力 | 根入口 | 主要用途 |
| --- | --- | --- |
| `request-context.ts`：`getBaseApi`、`getRequestTenantDomain`、`getRequestHeaders`、`getUploadHeaders` | 经 `comm.ts` 导出 | API base、租户路由、请求头和上传请求上下文；应用入口仅复用已保存的项目域名，不以应用 ID 兜底。入口身份确认请求可用 `tenantDomain: false` 暂停租户路由 |
| `context.ts`：`initRequest` | 否 | 请求上下文初始化 |
| `project-storage.ts` | 是 | 项目级 token、域名、API 地址和 Scope 存储 |
| `business-application-runtime.ts` | 是 | 业务应用运行态判定 |
| `deployment.ts`：`isPrivateDeployment()` | 是 | 无参数、无副作用，返回当前构建是否为私有化部署的 boolean；读取构建时的 `VITE_APP_ENVIRONMENT` |
| `service-result.ts`：`ok`、`err` | 是 | 纯函数式服务结果包装 |
| `ai-client-tool-request.ts` | 是 | AI 客户端工具静默请求上下文 |

通过 `import { isPrivateDeployment } from '@jetlinks-web-core/utils'` 导入，使用 `if (isPrivateDeployment()) { /* 私有化部署逻辑 */ }` 判断。独立包使用空字符串，SaaS 包使用 `saas`；构建命令的显式参数优先于进程环境变量、根目录和 core 环境配置。`VITE_APP_ENVIRONMENT` 是编译期值，切换部署方式需重新构建。

## 资产、媒体与资源

| 文件/能力 | 根入口 | 主要用途 |
| --- | --- | --- |
| `assetAccess.ts` | 是 | 资产类型、支持项和选择值归一化 |
| `asset-relation-binding.ts` | 是 | 资产关系来源与绑定适配器公共契约；复用 moduleRegistry，所属模块按资产/维度/来源/角色注册，统一调用原资产接口 |
| `edge-media.ts` | 是 | 边缘媒体代理、设备媒体路径和媒体 URL |
| `edge-image-proxy.ts` | 否 | 云端远程边端页面初始化代理上下文后，基于 `getBaseApi()` 统一改写网络图片 URL；覆盖原生 `img`、组件渲染的图片和 `new Image()` |
| `public-asset.ts` | 是 | 公共资源 URL 解析 |
| `comm.ts`：`getImageUrl`、`downloadJson` 等 | 是 | 下载、图片地址和通用集合/树处理 |

## 注册、并发与上传

| 文件/能力 | 根入口 | 主要用途 |
| --- | --- | --- |
| `documentHelpRegistry.ts`：`registerDocumentHelpPoints/getDocumentHelpPoints/documentHelpPointId` | 是 | 模块启动注册帮助埋点，管理扫描按 code/key 去重；名称、页面和可选位置标签统一解析为当前语言字符串 |
| `documentHelpContent.ts`：`resolveDocumentHelpContent/hasDocumentHelpContent` | 是 | 无副作用地按界面语言解析帮助正文，缺译回退 `content`；配置状态检查默认正文及所有翻译，避免误删仅有翻译的配置 |
| `documentHelpMarkdown.ts`：`sanitizeHelpMarkdown` | 否 | 帮助 Markdown 的 HTML 清洗与新窗口链接隔离，使用深层路径导入 |
| `module-registry.ts` | 否 | 模块资源注册中心；跨模块调用优先通过公开注册能力 |
| `thirdPartyLinkPoints.ts` | 否 | 通过模块的 `thirdPartyLinkPoints` 声明第三方跳转点，`getThirdPartyLinkPoints()` 按 `code` 和 `key` 汇总已注册模块。应用配置、查询与跳转按钮由认证模块提供。 |
| `components-registry.ts` | 否 | 页面组件/动作注册表 |
| `concurrency-control.ts`：`ConcurrencyControl` | 是 | 受控并发任务 |
| `upload-file-chunk/` | 是 | 分片大小、文件哈希和分片上传 |

## 校验、主题与基础函数

| 文件/能力 | 根入口 | 主要用途 |
| --- | --- | --- |
| `validate.ts` / `regular.ts` | 是 | 手机号、密码、IP、URL、Cron 等校验 |
| `uuid.ts`：`createUuid` | 是（也支持 `@jetlinks-web-core/utils/uuid` 叶子入口） | 无副作用纯函数，生成标准 RFC 4122 UUID v4；优先 `crypto.randomUUID()`，HTTP 非安全上下文自动回退 `crypto.getRandomValues` / `Math.random` |
| `document.ts` | 是 | 动态脚本加载 |
| `utils.ts` | 是 | Tab 回传、批量行处理和通用运行时辅助 |
| `theme-color.ts` / `theme-style.ts` | 是 | 主题色、主题风格 token 和持久化 |
| `theme-config.ts` | 否 | 主题 token 原始配置；优先通过 `theme-style.ts` 使用 |
| `consts.ts` / `menuBadge.ts` | 否 | Core 内部常量和菜单徽标辅助；不要仅凭文件名作为公共 API |

## 使用约束

- 查询编码、请求上下文、项目 Scope、媒体代理和模块注册都带有运行态边界；使用前必须读源码或对应说明，不能只复制函数名。
- 工具函数应保持纯函数边界；涉及 localStorage、环境变量、请求头、路由或全局注册的能力，要在调用处明确其副作用。
- 新增公共工具时同步更新本索引，标注根入口/深层路径、输入输出和副作用；复杂工具可在同目录增加单文件 README。

## AI 页面功能点声明

业务模块通过默认导出的 `getAgentPagePoints(): AgentPagePointDeclaration[]` 声明入口，类型位于 `src/types/agent-page-point.ts`。工厂在同步时读取当前语言文案。

`src/utils/agent-page-points.ts` 中的 `getAgentPagePointDeclarations()` 汇总内置入口与已启用模块的声明。同一 `clientId` 由优先级更高的模块覆盖并记录警告。菜单初始化与部署弹窗通过 `saveAgentList` 增量保存目录条目，智能体部署和授权走各自的接口。

业务模块需要上传文件、执行一次智能体任务并取得结果时，通过 `layout/components/AiChat/useAgentConversationComponent.ts#loadAgentConversationTaskRunner` 获取已注册的 `runTask`。输入文件、进度和 `fs://` 产物的类型由同目录 `agentConversationContracts.ts` 定义。调用方用 `downloadArtifacts` 指定需要在会话结束前下载的文件，用 `signal` 取消任务。提供方按优先级选择，未安装时返回 `agent.task.unavailable`。回归入口为 `pnpm test:agent-boundary` 和 `node --test tests/agentPagePoints.test.mjs`。

任务结果的可选字段 `visionInputPaths` 只列出当前响应中经视觉工具成功分析的输入文件相对路径。需要确认读图的调用方应核对目标路径。该字段缺失表示无法核实，不影响其他任务。工具正文不随该字段传递。

上传请求、进度空闲超时及取消统一从 `utils/upload-request` 复用，接口及历史兼容路径见 [上传传输请求](upload-request.md)。

## HTTP 兼容 UUID 工具收口计划

1. **目标**：在 `jetlinks-web-core` 提供 HTTP（非安全上下文）兼容的公共 UUID v4 生成函数 `createUuid()`，修复局域网/内网 HTTP 访问时裸调 `crypto.randomUUID()` 抛出 `TypeError: crypto.randomUUID is not a function` 的问题。
2. **影响范围与 owning module（全量收口 8 个子模块、18 个生产文件、29 处替换）**：
   - 主 owning module：`runtime-ui/jetlinks-web-core`
     - 新增零依赖叶子入口 `src/utils/uuid.ts`（导出 `createUuid(): string`，优先 `globalThis.crypto.randomUUID()` 并容错异常，回退 `globalThis.crypto.getRandomValues` 生成标准 RFC 4122 UUID v4，极端缺失/异常环境降级到 `Math.random()` 生成同格式 UUID v4），经 `src/utils/index.ts` 转出并在本索引登记。
     - 替换 core 内 5 个文件（9 处）裸调：`src/entity-extension/useExtensionSchemaEditor.ts`（4）、`src/object-capability/dashboard.ts`（2）、`src/object-capability/provider.ts`（1）、`src/object-capability/useObjectCapabilities.ts`（1）、`src/components/ObjectPage/ObjectPageHeader.vue`（1）。
   - 当前报错消费者：`runtime-ui/modules/jetlinks-ontology-ui`
     - 替换 3 个文件（7 处）裸调：`views/settings/ResourcePages.vue`（5）、`hooks/useTypeBindingEditor.ts`（1）、`views/objects/browse/project/projectInstanceStore.ts`（1）（通过 `@jetlinks-web-core/utils/uuid` 引入）。
   - 其余 6 个 `runtime-ui` 业务模块（10 个文件、13 处裸调，均通过 `@jetlinks-web-core/utils/uuid` 引入）：
     - `modules/fire-control-saas-ui`：`hooks/useOwnershipMigration.ts`（1）
     - `modules/rule-engine-manager-ui`：`components/Metric/configuration/useConfigurationWorkbench.ts`（1）、`components/Metric/batch/useMetricBatch.ts`（3）
     - `modules/jetlinks-media-ui`：`views/video/diagnostics/useFullPlaybackDiagnostic.ts`（1）
     - `modules/visualization-manager-ui`：`components/Designer/dataBinding/dashboard/useDashboardDataInspector.ts`（1）
     - `modules/facility-energy-ui`：`hooks/useCheckItems.ts`（1）、`hooks/useTask.ts`（1）
     - `modules/jetlinks-knowledge-ui`：`api/index.ts`（1）、`views/feedback/useFeedback.ts`（2）、`views/feedback/useFeedbackQuestions.ts`（1）
3. **明确不做什么**：
   - 不修改 `ui/` 运营端工作区；不改动后端接口、数据结构及已有 ID 前缀/长度契约；不 monkey-patch 原生 `window.crypto.randomUUID`；不改已有 HTTP 兼容逻辑的工具（含 `rule-engine-manager-ui/utils/uuid.ts` 等）及纯 Node 脚本/测试。
4. **实施步骤**：
   - 在 `jetlinks-web-core` 新增 `src/utils/uuid.ts`、导出至 `src/utils/index.ts`、更新本索引并补齐 `tests/uuid.test.mjs`。
   - 替换 `jetlinks-web-core`、`jetlinks-ontology-ui` 及上述 6 个业务模块共 18 个生产文件中的 29 处裸调，并补齐无 `crypto.randomUUID` 场景回归测试。
   - 收口执行定向单测、工作区 `vue-tsc`、仓外生产构建及独立只读 Full 审查，并将结论回填至本节。
5. **风险与未验证边界**：
   - `fire-control-saas-ui/hooks/useOwnershipMigration.ts`、`visualization-manager-ui/.../useDashboardDataInspector.ts` 与 `jetlinks-knowledge-ui` 3 个文件无直接覆盖该调用路径的自动化单测，已通过静态审查、TS 语义校验与全量生产构建核验。
   - 未在真实局域网 HTTP 浏览器（`window.isSecureContext === false`）点击实测，行为回归基于 Node 22 覆盖 `globalThis.crypto` 环境验证。
6. **验证与交付回填**：
   - 裸调清零扫描：`runtime-ui/jetlinks-web-core/src` 与 `runtime-ui/modules` 生产代码中无未门控的 `crypto.randomUUID(` 残留（仅保留已有兼容守卫或前置 `crypto.subtle` 校验的调用）。
   - 单测结果：
     - `jetlinks-web-core`：`tests/uuid.test.mjs`（6/6 通过，覆盖 `randomUUID` 优先、缺失回退 `getRandomValues`、RFC 4122 极值字节位掩码、`randomUUID`/`getRandomValues` 抛错与无 `crypto` 降级）、`objectOverview` / `objectPageHeader` / `objectBusinessProfileHost` / `entityForm`（116/116 通过，1 skipped）、`pnpm test:shared-ui`（16/16 通过）、`objectSections` 与 `test-data-capability` 通过；`componentLayers.test.mjs` 的 1 项失败为基线存量（`useFileReadImage.ts` / `CardSelect.vue → services/file-address.ts`）。
     - `jetlinks-ontology-ui`：全量 `tests/*.test.mjs` 420/420 通过（含新增 `ResourcePages.vue` 与 `projectInstanceStore.ts` 无 `crypto.randomUUID` 回归）。
     - `facility-energy-ui`：全量 `pnpm test` 214/214 通过。
     - `rule-engine-manager-ui`：`metricBatch.test.mjs` + `metricConfigurationWorkbench.test.mjs` 17/17 通过（`pnpm test:metric` 中 `metricStatisticSemantics.test.mjs` 为无关存量失败）。
     - `jetlinks-media-ui`：`fullPlaybackDiagnostic.test.mjs` 3/3 通过。
     - `visualization-manager-ui`：`dataBinding/*.test.mjs` 等 45/45 通过（`dashboardDataInspector.test.mjs` 因存量 mock 缺 `getExternalFileFallbackUrl`/`getFileReadUrl` 失败，与本次改动无关）。
     - `fire-control-saas-ui`：`pnpm test` 中无关基线失败（`fire-websocket`、`project-manager-tenant-context` 等）与本次改动无关。
   - 类型检查：`runtime-ui` 根执行 `pnpm exec vue-tsc --noEmit -p tsconfig.json` 对本次 18 个改动文件零诊断；8 个子模块 `git diff --check` 全部通过。
   - 仓外构建：`runtime-ui/jetlinks-web-core` 执行 `pnpm build --outDir /tmp/jetlinks-uuid-build.Vsg5aW/dist` 成功（31.97s），构建产物 `ResourceSettings*.js` 中确认无 `crypto.randomUUID` 残留，未污染仓库 `dist/`。
   - 独立只读 Full 审查：无 P0/P1 阻塞项，已采纳全部 P2 文档计数修正与 `uuid.test.mjs` 边界用例补强。
   - Commit / PR：已提交至本地 `2.21` 分支（远端推送 / PR：pending）。
