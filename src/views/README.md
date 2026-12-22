# Core 页面与页面族索引

本文件只索引 `jetlinks-web-core/src/views` 下的页面入口和页面族，不把每个内部 `.vue` 组件都当成路由页面。使用页面能力时，先核验路由配置、入口文件、相邻页面和实际 API；页面说明不能替代这些事实源。

## 页面入口

| 页面族 | 主要入口 | 业务/运行态职责 | 说明 |
| --- | --- | --- | --- |
| 账号中心 | `account/index.vue`、`account/center/index.vue` | 用户资料、密码、绑定、通知、个人 Token | [四入口个人中心](#账号中心)：复用账号、身份、SSO、令牌与通知能力 |
| 认证结果 | `account/identity-result/index.vue` | 身份认证结果展示 | 页面级反馈和回跳 |
| 数据能力实验室 | `data-capability/lab/index.vue` | 数据能力调试和验证 | 使用前核验能力注册中心与请求契约 |
| 初始化首页 | `init-home/index.vue`、`init-home/Basic/index.vue`、`init-home/Menu/index.vue` | 首次初始化基础配置、按归属分组的菜单，以及私有化初始数据 | 具备初始化流程状态，不等同普通管理页 |
| 登录与重登录 | `login/index.vue`、`relogin/index.vue` | 登录、记住登录和会话恢复 | 登录页支持模块通过 `--jet-login-bg-image` 设置默认背景；私有化基础配置的自定义图优先。依赖认证、验证码和请求重连流程 |
| 微应用 | `mirco/iframe/index.vue`、`mirco/SubAppRedirect/index.vue` | 微应用 iframe 和跳转 | 核验宿主传参、路由和安全边界 |
| OAuth | `oauth/index.vue`、`oauth/WeChat.vue` | OAuth 授权与回调 | 依赖授权 API 和回跳参数 |
| 场景页 | `scene/index.vue`、`scene/Detail.vue` | 场景列表、创建引导和详情 | 先查看相邻页面组合，不把它当成通用 CRUD 模板 |
| 分享授权 | `share/authorize/index.vue` | 分享资源授权 | 核验分享上下文和权限动作 |
| Token 跳转 | `TokenJump/index.vue` | 带 Token 的入口跳转 | 入口参数和登录初始化边界 |
| 校验弹窗/页面 | `verify/index.vue` | 二次身份校验 | 通常由请求错误链路触发，不单独复制请求逻辑 |
| 项目工作台 | `workbench/index.vue` | 项目运行态工作台（项目管理视角、建设引导、异常概览与快捷入口） | [workbench/README.md](./workbench/README.md)：与 `/overview` 分工、统一权限门控与 v1 实施计划 |
| 错误页 | `Error/403.vue`、`Error/404.vue` | 无权限和路由不存在反馈 | 普通 403 与 404 提供「返回首页」按钮，通过 `Error/navigation.ts` 使用 location 严格跳转到 `/#/`；无菜单 403（`reason=no-menu`）保持无按钮仅展示账号信息 |

## 基础配置与初始化共享布局

登录外观预览通过 `PlatformLoginPreview.vue` 复用实际登录页的 `login/components/LoginPageLayout.vue`、标题和账号表单，并按桌面比例缩放。真实登录与预览共用布局样式；预览不启动认证流程。此次布局对齐的验证见 [PlatformSettings 文档](../components/PlatformSettings/README.md)。

`login/components/LoginPageLayout.vue` 的实际桌面登录页让表单前的留白优先收缩，窗口较矮时只让登录栏按需滚动，保证验证码、其他登录方式和备案号均可到达；移动端保留页面滚动，设置预览仍使用独立画布尺寸。9200 登录页实测：1280×720 时整页高度由 852px 降至 720px；1280×600 只有左栏滚动，390×500 可滚动到备案号。登录入口和设置预览相关测试 53 项、改动文件样式检查通过。仅改 CSS，未执行全量 `pnpm build` 或 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json`（均在运行时前端目录执行）。

运行时 `/system/Basis` 与 `/init-home` 共享纵向卡片、逐行配置和登录页 / 顶栏草稿预览。设置页的外观、地图和接口基础地址均按区块页内编辑、取消和保存；初始化页统一校验提交；窄屏外观字段与预览上下排列。SaaS 支持修改页签图标，仅对平台 `admin` 超管开放备案信息和登录背景，`base-path` 始终隐藏；私有化将 `base-path` 标为“接口基础地址”。主题及菜单布局不再作为本页编辑项，已有配置原样保留。组件契约见 [PlatformSettings](../components/PlatformSettings/README.md)。

Owning modules：`runtime-ui/jetlinks-web-core` 的 `src/components/PlatformSettings`、`src/hooks/usePlatformSettings.ts`、`src/hooks/useSystemPlatformSettings.ts`、`src/views/init-home`；`runtime-ui/modules/authentication-manager-ui/views/system/Basis`；`runtime-ui/modules/saas-runtime-ui/components/Tenant`。字段注册契约移到 core 公共入口，原入口兼容转导出；core 不导入 SaaS 业务。保存沿用 `front` / `amap` / `paths`，合并当前变更，保留隐藏字段、未知字段、主题和布局；失败保留草稿，成功后回读失败只刷新，不重复写入。

初始化保留 `submitBasic()`，按基础配置 → 菜单 → 角色 → 角色分组 → 初始数据 → 初始化标记顺序执行。`useInitialization.ts` 控制互斥、失败提示和按钮恢复；`Role/useInitializationRoles.ts`、`initData/useInitializationData.ts` 保留原有内容和载荷，修正异常导致 Promise 不结束、中间接口失败仍继续写入的问题。任一步失败停止后续步骤，已完成的接口写入不会回滚。

菜单初始化由 `init-home/data/index.ts` 按归属和菜单编码合并。同一归属下的模块贡献合并到同一分组，运行时与业务应用的同名分组各自保留，再由 `init-home/Menu/index.vue` 分批提交。已有环境恢复菜单时需要按实际菜单记录核对父级及菜单归属，因为初始化会重新写入目标归属的菜单。

`node --test tests/moduleMenuLayout.test.mjs tests/projectNavigation.test.mjs tests/applicationShell.test.mjs` 覆盖菜单合并、导航及应用壳层，共 29 项通过。9100 的管理员页面已验证系统设置、菜单管理及「组织与用户 → 人员管理」可打开。全量 `vue-tsc` 仍有既有诊断，合并逻辑无诊断。

### 初始化页精简与菜单按归属展示

- **结论与目标**：`ui/jetlinks-web-core` 初始化页不再引入或执行「角色初始化」（原有 `src/views/init-home/Role/`、`data/RoleData.ts`、角色图片与接口代码保留不删）；所有非私有化部署（`!isPrivateDeployment()`，即 `VITE_APP_ENVIRONMENT` 非空）同步隐藏「初始化数据」并不挂载 `<InitData>`、跳过 `data` 提交步骤，仅私有化部署保留；菜单初始化预览按顶层 `owner` 使用页签区分「基础菜单」（`iot` / 默认 `OWNER_KEY`）与「应用菜单」（`app`），保留后端分批提交契约。
- **影响范围与 owning module**：仅 `ui/jetlinks-web-core`；不修改 `ui/modules/saas-manager-ui`、`runtime-ui/` 或后端接口。
- **关键代码落点**：
  - `src/views/init-home/index.vue`、`src/views/init-home/useInitialization.ts#createInitializationSteps`：移除 `Role` 引用与 `role`/`roleGroup` 步骤；依据 `src/utils/deployment.ts#isPrivateDeployment` 控制 `<InitData>` 挂载、提交步骤（私有化 `basic → menu → data → finish`，非私有化 `basic → menu → finish`）及顶部提示文案（`PlatformSettings.initHint` / `PlatformSettings.initHintWithoutData`）。
  - `src/views/init-home/Menu/utils.ts`、`src/views/init-home/Menu/index.vue`：新增 `groupMenusByOwner`、`countLeafMenus`、`resolveActiveMenuOwner`、`resolveMenuDisplayName`、`applyMenuDefaults`、`buildInitMenuPayloads`；仅展示非空 `owner` 分组页签及各组叶子数量（顺序固定 `iot` → `app` → 其余非空 `owner`），补齐 `a-spin` 加载态、加载失败重试（阻断空菜单提交）、三语列头与多语言菜单名展示；`initMenu` 继续按顶层 `owner` 并行调用 `updateMenus(menus, owner)`，且不原地修改 `USER_CENTER_MENU_DATA.buttons`。
  - `src/locales/lang/{zh,en,ja}.json`：更新 `PlatformSettings.initHint`，新增 `PlatformSettings.initHintWithoutData` 与 `InitMenu.*` 词条。
  - `tests/initHome.test.mjs`：覆盖 SFC/样式/三语编译校验、私有化与非私有化挂载及提交流程、`owner` 分组排序与计数、单组隐藏空页签、空态、加载失败重试与按 `owner` 批量提交。
- **验证结果与剩余风险**：
  - `node --test ui/jetlinks-web-core/tests/initHome.test.mjs` 8/8 通过；跨模块兼容回归 `tests/agentPagePoints.test.mjs`（菜单采集用例）与 `ui/modules/authentication-manager-ui/tests/systemBulletinRuntimeManagement.test.mjs`（权限过滤提取用例）通过；`node scripts/check-ui-style.mjs --files jetlinks-web-core/src/views/init-home/index.vue jetlinks-web-core/src/views/init-home/Menu/index.vue` 通过；`vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json` 中改动文件无诊断（`Basic/components/upload/` 保留 4 条既有诊断）；定向生产构建 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-init-home-build -- --module-name authentication-manager-ui` 通过（23.95s）；`git diff --check` 通过。工作区无独立 lint 脚本。
  - 待验证风险：单测使用模拟接口与组件替身，未连接真实后端提交初始化，亦未在真实浏览器复核私有化 / 非私有化打包页面；另外 `ui/` 下当前仍由 `modules/saas-manager-ui/index.ts` 覆盖 `/init-home` 路由，联调核心初始化页时需确认对应装配入口。
- **Git commit / PR**：`pending`。

SaaS 自定义域名由 `saas-runtime-ui` 追加到 `system/basis:basic` 的 `basic` 之后，以摘要卡片和 `JlDrawerShell` 呈现。`useTenantDomain.ts` 与 `TenantDomainWizard.vue` 复用于摘要抽屉和旧域名页面，保留 `system/Domain` 别名。解析校验、证书上传、生效检测仍使用既有分步保存接口；关闭抽屉清除本地文件选择并刷新摘要，重新打开恢复服务器进度。删除二次确认；写入后刷新失败仅提供状态刷新。初始化不追加域名步骤。

验证（2026-11-12）：core 的 `node --test tests/platformSettings.test.mjs tests/inlineEditForm.test.mjs` 23 项通过，SaaS 的 `node --test modules/saas-runtime-ui/tests/tenantDomain.test.mjs` 6 项通过。覆盖保存/取消/失败重试/并发互斥、未知及隐藏字段保留、地图成对编辑、扩展渲染一次、初始化次序及每个接口失败中止、域名分步恢复。修改的 Vue SFC 均不超过 300 行；Vue、样式编译和中/英/日文案检查通过。

浏览器使用真实页面、组件和上传裁剪组件，配置及域名 API 使用模拟实现：私有化 / SaaS × 设置页 / 初始化页 × 1440 / 1280 / 390px 共 12 组均无页面横向溢出；预览草稿、取消、失败重试、地图编辑/清除确认、裁剪及上传期间禁止初始化、字段隐藏、只读权限、域名抽屉恢复/证书上传/删除确认、实际初始化宿主失败中止及成功跳转均通过。现有 9200 服务未登录会跳转登录页；未写入真实初始化、DNS 或证书接口，真实环境联调仍需管理员在可重置环境验证。

构建与静态检查：`pnpm build`、`pnpm build:standalone` 通过；根目录、runtime、core 和 authentication 模块的 `git diff --check` 通过。分别执行 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json`、`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json`、`pnpm exec vue-tsc --noEmit -p modules/saas-runtime-ui/tsconfig.json`，全量检查仍分别有 511、540、382 条既有诊断（包括旧播放器、表格及路由类型）；本次共享组件、配置/初始化 hooks、页面适配器和域名组件没有诊断。全量类型检查尚未通过，需修复既有问题后重跑上述命令。运行时未配置独立 lint 或 `check:ui-style` 脚本；构建仍提示既有大包、三张资源图片解析警告及 visualization player 未构建（部署导出不可用）。本次不新增后端接口或迁移；按用户要求提交到当前分支，不推送或部署。

## 初始化页与超管账号判定

`runtime-ui/jetlinks-web-core/src/store/user.ts` 提供 `isSuperAdmin`，仅当前会话账号的 `username === 'admin'` 时为 `true`。`getUserInfo()` 成功时通过 `setUserInfo()` 更新，退出和切换会话时随用户信息清空；`modules/fire-control-saas-ui/runtime/store/user.ts` 的独立刷新与重置也走同一入口。通用 `isAdmin` 继续包含 `projectManager`、`projectOwner`。

- **初始化页**：`src/router/basic.ts` 将 `/init-home` 标记为 `SUPER_ADMIN`，`src/router/index.ts` 会话恢复后读取 `isSuperAdmin`。非 `admin` 命中路由守卫时转 `/404`，未登录仍转登录页；`src/views/login/hooks/useLoginSuccess.ts`、`src/views/relogin/components/useReloginForm.ts` 只对 `admin` 检查初始化标记并按需跳转。
- **既有超管控件**：`src/hooks/useSystemPlatformSettings.ts` 的平台可用语言设置、`modules/saas-runtime-ui/index.ts` 的登录背景和备案设置、`modules/authentication-manager-ui/views/system/Menu/index.vue` 的菜单配置按钮统一读 `isSuperAdmin`，保留各处已有菜单和操作权限。
- **边界**：不批量替换其他 `isAdmin`。被编辑的 `admin` 账号保护、成员候选过滤和设备首页默认视图保持原逻辑；运营端 `ui/`、其他路由及后端接口授权不变。

验证：core `pnpm test:application-runtime` 243 个场景通过，包含实际 Store、路由守卫、登录及重登录逻辑在模拟 HTTP 下的四类账号矩阵、未登录跳转、已初始化不自动跳转、会话清理。core `node --test tests/platformSettings.test.mjs tests/loginNavigation.test.mjs` 在提交快照中 54 项通过；消防 `node --test tests/project-manager-tenant-context.test.cjs tests/fire-runtime-role-layout.test.cjs` 9 项通过；菜单配置按钮的 SFC 编译验证通过。运行 `tests/relogin.test.mjs` 和认证模块 `tests/menuSettingOwners.test.mjs` 时，旧夹具分别缺少 `router/login-session`、`utils/application-scope`，未通过；修复夹具后以 `node --test` 重跑对应文件。未使用真实登录账号或调用真实初始化接口。

构建与静态检查：`git diff --check` 通过，未发现独立 lint 脚本。从 `runtime-ui` 以 `pnpm exec vue-tsc --noEmit -p <目录>/tsconfig.json` 检查 core、认证、SaaS、消防，分别仍有 511、538、385、1599 条诊断，本次改动行未出现诊断。全量构建在 10 GB Node 堆上限下内存不足；相关三模块定向构建被设备模板页引用的 `@device-manager-ui/assets` 未导出 `device` 阻塞。修复资源导出并使用足够的 Node 堆后，在 `runtime-ui` 重跑 `pnpm build` 与各模块类型检查。

关联模块提交：`authentication-manager-ui` `fa7c349`；`fire-control-saas-ui` `037b289`。

## 初始化角色授权

初始化角色的菜单查询与角色详情共用 `src/api/system/menu.ts#getMenuGrantDetail`，通过 `/menu/role/{roleId}/_grant/detail` 读取。`init-home/Role/useInitializationRoles.ts` 从 `result.menus` 匹配预置菜单，缺少菜单数组时不提交授权；顶层 `assetAccesses` 是已保存策略，不作为菜单树或预置授权候选。保留初始化角色原有的预置权限及保存载荷。

验证：`runtime-ui/modules/authentication-manager-ui` 中 `node --test tests/roleGrantDetail.test.mjs` 的 6 项回归通过，包含初始化角色的真实 setup/API 调用与预置菜单 ID 匹配；改动 API 的定向类型检查、权限模块生产构建和差异检查通过。未执行真实初始化写入、独立 lint 或全量 core 类型/构建检查；初始化页面仍需本地环境验收，全量复核命令为 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json` 与 `pnpm build`。

## 页面说明约定

新增或稳定调整的 core 页面，建议在页面目录增加 `README.md`，并在本索引挂载入口。至少说明：目标用户、进入后的第一任务、成功标准、入口/路由、关键 API 或数据源、Store/Hook、权限与回跳边界，以及不应借鉴的页面模式。

页面内部的 `components/`、`types.ts`、`constants.ts` 和局部 hook 是实现细节；只有形成跨页面稳定复用契约时，才提升到 `src/components`、`src/hooks`、`src/utils` 或 `src/store` 并更新对应分类索引。

## 会话续登

账号登录和重登录表单的回车与按钮都走原生表单提交，由 Ant Design Vue 校验后触发 `finish`。
不能调用表单实例未公开的 `submit()` 方法，也不另加键盘处理绕过校验。重登录请求、加密和验证码刷新归属
`relogin/components/useReloginForm.ts`，组件保留字段与布局。

`relogin/index.ts` 提供程序化入口 `openRelogin`，由 `src/main.ts` 传入请求初始化的 `handleReconnect`。入口负责独立 Vue 应用的创建、平台 Pinia 与国际化实例接入，以及成功、取消或异常后的卸载和容器清理。成功返回登录结果，由请求库重试原请求和等待队列；取消时先清除 token 和二次校验缓存、发起登录页跳转，再抛出 Axios `CanceledError`，使原请求和整个等待队列结束。不能以 `null` 返回取消结果，否则请求库直接清空等待队列，已排队的 Promise 会一直等待。弹窗仅通过 Modal 的 `cancel` 事件完成关闭，退出副作用统一由程序化入口执行。

无 token 时，`openRelogin` 直接拒绝创建弹窗；`src/package.ts` 的 `initAxios.tokenExpiration` 在私有化续登模式下比较失败请求携带的 token 与当前 token，取消旧凭证请求的迟到 401，避免退出后或新登录会话再次被旧请求打断。之后的新会话仍可正常续登，SaaS 保留直接跳转登录页的行为。范围仅为 runtime core，使用请求库公开回调，不修改依赖、后端或路由配置，也不依赖可视化模块。

主动退出清理会话时（`jumpLogin` -> `resetSessionStores` -> `useUserStore().init()`），同页 hash 跳转尚未卸载布局组件：`src/layout/components/useHeaderNotice.ts`、`src/views/account/center/components/StationMessage/useStationMessage.ts` 与 `src/views/account/center/components/StationMessage/components/NotificationRecord/useNotificationRecords.ts` 在 `userInfo.id` 被清空或 `alarmUpdateCount` 重置为 `0` 时仅清理本地状态并使在途请求失效，不再触发 `/notify/channel/all`、`/notifications/providers` 或消息查询。验证：`node --test` 覆盖 `headerNotice`、`messageCenterView`、`personalCenterFlows`、`noticeUtils`、`noticeDataSource`、`fixedNotificationScope`、`loginNavigation`、`relogin` 共 179/179 通过，改动行无新增 `vue-tsc` 诊断，`git diff --check` 通过；未连接真实后端浏览器实测，commit/PR `pending`。

验证：`node --test tests/relogin.test.mjs` 的 9 项测试通过，复用真实 Vue 生命周期、Pinia、国际化、`initAxios` 和已安装的 `AxiosService`，覆盖资源清理、并发取消、退出及新登录后的迟到 401、成功续登重试、下一会话续登和 SaaS 行为；`node scripts/test-application-runtime.mjs` 的 135 个场景通过。在 9202 私有化服务的隔离浏览器 origin 上，使用真实弹窗、登录页和三个后端 `/user/detail` 401 验证：退出一次后原请求与排队请求均取消，进入登录页后放行挂起响应，三个请求均结束且弹窗总打开次数保持 1、当前弹窗数为 0；未提交真实账号登录。

静态与编译检查：续登入口、弹窗和请求初始化的定向 Vite 生产编译、`git diff --check` 通过。`pnpm exec vue-tsc --noEmit -p tsconfig.json` 仍有 549 项既有诊断；编译进程以只读源码覆盖方式对照修复前版本，同为 549 项，无新增错误位置或错误类型（原有 `handleReconnect` 可选类型错误的对象摘要随回调签名变化）。当前未配置 lint 脚本；完整 `pnpm build:standalone` 未重跑，下文记录的既有 8GB 堆内存不足限制仍需发布前验证。

## 账号中心

个人中心提供“基本信息 / 个人令牌 / 消息中心 / 通知设置”四个入口。路由为 `/account/center?tab=<key>`，入口为 `account/center/index.vue`；运营端 `ui/modules/saas-manager-ui/views/personalCenter/index.vue` 与运行时 `runtime-ui/modules/saas-runtime-ui/views/PersonCenter/index.vue` 均复用各自工作区的 core 页面。

### 应用角色名称展示

已完成的局部展示调整仅位于 `runtime-ui/jetlinks-web-core`：个人中心基本信息中的应用角色显示为“应用名称-角色名称”，全局角色保持原名。入口为 `src/views/account/center/useCenter.ts`，使用 `src/api/auth.ts` 已有 `/authorize/me` 查询并关闭应用 Scope，将角色维度 `options.applicationId` 与 `business_application` 维度名称关联；保留用户资料的角色集合、顺序和原始数据，名称缺失或读取失败时回退原名。角色摘要标签及完整弹层共用该展示结果，不增加角色管理权限要求，不修改角色绑定、后端或运营端。授权读取失败沿用个人中心错误提示和重试；返回账号 ID 不匹配时不使用其名称，新请求和卸载保护沿用个人中心加载版本。

验证：core 内执行 `node --test src/views/account/center/useCenter.test.mjs src/views/account/center/centerFrameworkNavigation.test.mjs src/views/account/center/basicInfoView.test.mjs src/views/account/center/personalCenterFlows.test.mjs`，95/95 通过；覆盖跨应用同名角色、全局角色、名称缺失、失败重试、账号切换、迟到响应与既有个人中心流程。HTTP 与账号数据使用替身，真实登录页面及后端返回内容待验收。`node ../node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p tsconfig.json` 修改前后均为 513 条既有诊断，忽略行号后完全一致；全量类型检查仍未通过，需清理既有问题后重跑。工作区无独立 lint 脚本，本次无样式修改；本次范围 `git diff --check` 通过。

运行时宿主完整构建 `pnpm build --outDir /tmp/jetlinks-center-role-check.Oeq5XF/build` 通过（30,963 个模块）；保留既有资源路径、循环分块及包体积等提示。未向真实后端写入。

### 导航与布局

- `useCenter.ts` 负责当前用户资料、四页导航和辅助弹窗。`query.tab`、Store 页签和顶部消息定位保持兼容；旧 `Security`、`Sso`、`BindThirdAccount` 链接回到基本信息，`HomeView` 继续遵循应用用户限制。
- 个人中心修改密码以服务端布尔结果确认成功，失败时保留当前会话，成功后使用统一登录跳转。消息详情打开期间合并同一条消息的重复定位，关闭后仍未读的通知可再次从铃铛列表打开。Chromium 使用接口夹具验证了密码拒绝、成功退出和再次打开通知的行为。
- 优先通过 `useOptionalProjectSecondaryMenu` 注册“个人中心 / 消息”两组菜单；独立入口无框架菜单时使用 `ProjectSecondaryMenu`。运营端工作台从头像菜单进入各页，SaaS 包装层传入 `hide-navigation` 隐藏页内分组菜单，仍通过 `query.tab` 切换内容。分组使用 Ant `Menu/SubMenu`，一级使用用户和消息图标，二级使用系统 `icon-yuandian`，展开、选中与悬停继承公共菜单样式。
- 导航回归覆盖运营端嵌入的四个页签、共享组件独立打开及项目框架菜单。运营端 `9100` 已实测基本信息、个人令牌与消息中心不显示页内分组菜单。SaaS 模块构建和样式检查通过。
- 运营端包装层使用 `embedded` 时，个人中心使用 `PageContainer` 的 `pure` 模式并按内容撑高。通知／公告页签留在消息内容区域，使工作台面包屑、分类页签和白色内容区按顺序排列。独立入口沿用 `FullPage` 和 `PageChrome`。Chromium 使用接口夹具验证 1440px 和 390px 下基本信息、个人令牌、消息中心的留白，以及通知／公告切换。
- 分组菜单通过公共 `--layout-menu-item-active-line-width` 变量关闭旧紧凑菜单的侧边选中线，选中背景、文字和图标沿用公共样式。
- 四页共用 `centerLayout.less` 的内容宽度、左右边距和响应式规则。个人令牌保留摘要插图并向卡片边缘渐隐；基本信息依据原型采用无额外插图区的资料布局。
- 基本信息采用单对象详情工作区：无需主筛选，首屏为“左侧姓名/账号/账号 ID，右侧头像 → 角色/组织/创建时间/最近登录 → 登录方式列表”。资料使用 `ContentPanel` 和 `Descriptions`，四个资料项使用语义图标，登录方式的普通图标使用统一浅色方形背景；姓名使用 `InputEditable` 就地编辑，头像使用 `ImageUpload` 裁剪，密码与联系方式使用现有弹窗，登录绑定操作在各行右侧；保持中等信息密度和现有侧栏，不增加统计卡或额外侧栏。
- 运行时账号 ID 复制在 `account/center/components/useBasicProfile.ts` 中使用 `vue-clipboard3` 的 `toClipboard`；`BasicInfo.vue` 将原始完整字符串交给 hook，保留原按钮、缩略显示及成功/失败提示，空 ID 不执行复制。core 声明 `vue-clipboard3@^2.0.0` 直接依赖；使用该 core 的宿主工作区需同步锁文件，本地 `runtime-ui/pnpm-lock.yaml` 已同步，归属宿主仓库。资料 hook 回归脚本优先加载依赖的 `module` 入口，与浏览器构建一致。
- 个人令牌使用说明通过 `utils/consts.ts#PersonalKey` 展示实际配置的请求头名称（`VITE_PERSONAL_TOKEN_KEY`，当前为 `X-Personal-Token`），提示格式为 `X-Personal-Token: <token>`。
- 验证：在 core 目录运行 `node --test src/views/account/center/basicInfoView.test.mjs src/views/account/center/personalCenterFlows.test.mjs`，68 项通过，交付时与登录测试合并执行共 111/111 通过。定向类型检查修改前后均为 160 条诊断，除行号外完全一致，两个改动源码文件无诊断；交付时执行 `node --max_old_space_size=8192 ../node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p tsconfig.json --pretty false`，完整检查仍为 512 条既有诊断，归一化行列号后与项目入口修复后的日志完全一致。执行 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-web-core-pr-2.20-build -- --module-name authentication-manager-ui`，定向生产构建通过（1 分 8 秒）；两个改动 SFC 的 script/template/style 编译通过。工作区无独立 lint/样式门禁脚本。9201 HTTP 页面点击后显示“已复制账号 ID”；内置浏览器的虚拟剪贴板未取得插件写入数据，完整粘贴值尚未核验。
- 安装限制：工作区既有 `patchedDependencies` 引用了缺失的 `patches/ant-design-vue@4.2.6.patch`，`pnpm add` 因此退出。本地已将工作区现有的 `vue-clipboard3@2.0.0` 链接给 core 完成上述验证；干净环境需先补齐该既有补丁，再执行 `pnpm install --frozen-lockfile`。
- `FullPage` 监听异步 `PageChrome` 的高度变化，消息页签出现后重新计算可用内容高度，避免额外外层滚动条。

### 页面与数据

| 页面 | 主要实现 | 行为与数据边界 |
| --- | --- | --- |
| 基本信息 | `components/BasicInfo.vue`、`useBasicProfile.ts`、`components/LoginMethods/` | 按原型纵向展示姓名、账号和账号 ID，右侧展示头像；下方展示角色、组织、创建时间和最近登录，登录方式沿用真实数据与操作。最近登录来自 `/user/detail` 的 `loginInfo.loginTime`，可能是本次登录，缺失或无效时显示 `—`。与系统统一使用“组织”称谓，职位入口已隐藏且不在个人中心展示，保留历史字段与关联；姓名就地编辑，头像支持公共裁剪组件 |
| 个人令牌 | `components/PersonalToken/` | API 请求头与安全说明、有效令牌列表、默认收起的失效分组；不展示 API 请求地址。详情、新建、编辑、重新生成及撤销复用既有接口 |
| 消息中心 | `components/StationMessage/` | 依真实 provider 和注册数据源分为通知/公告；通过 `ConditionFilter` 筛选内容、类型、状态和时间，支持详情、行操作及批量已读/未读 |
| 通知设置 | `components/Subscribe/` | 按真实消息类型和接收渠道显示勾选矩阵；列头显示渠道图标与配置入口，勾选即时保存，失败保留原选择并允许重试 |
| 联系方式 | `components/ContactDialog/`、既有 `AccountInfo/useContactInfo.ts` | 手机号/邮箱统一使用脱敏旧值、新值空白输入和验证码表单，底部统一提交；身份验证方式加载失败或未启用时明确提示并阻止提交，不退回未经验证的资料保存 |
| 安全设置 | `components/SecuritySettings.vue`、`useSecuritySettings.ts` | 复用原密码流程与服务端校验；读取真实密码更新时间，并通过当前用户操作日志接口展示最近 10 条已记录的账号登录 |
| 单点登录 | `components/BindThirdAccount/` | 列表显示接口返回的入口、绑定状态、绑定时间；保留微信/钉钉扫码绑定、其他入口跳转绑定与解绑 API，页面卸载清理授权订阅及窗口监听 |

### 消息中心内容与边界

**站内信详情**由 `runtime-ui/jetlinks-web-core` 维护，项目端个人中心复用此页面。入口为 `account/center/components/StationMessage/components/NotificationRecord/components/ViewDialog.vue`；同目录 `alarmNotificationSummary.ts` 负责分类和白名单取值，`StationNotificationSummary.vue` 展示摘要。已注册详情、工作流和系统事件的专属模板优先。列表、已读操作、后端接口和存储不变，不修改 `saas-runtime-ui` 的旧弹窗副本。

| 通知 | 字段来源与展示规则 |
| --- | --- |
| 场景执行 `scene` | `SceneNotifyActionProvider` 指定主题；通知服务的 `UserNotificationTaskExecutorProvider#createSceneDetail` 只写 `sceneName/sceneId/triggerType`。显示通知正文、`notifyTime`、场景名称、触发方式、场景 ID，不查告警级别。站内信没有运行 `contextId` 或最终结果，不从“已执行”或附近执行日志推断成功或失败。 |
| 设备、产品、组织、场景 `alarm-other`、采集器及通用告警 | `AlarmProvider#createNotification` 以 `AlarmHistoryInfo` 提供目标、来源、名称、级别与可选原因。按 `targetType` 优先、provider 兜底展示对应的业务对象；缺名称时展示业务 ID，通用对象只标“ID”，不用收件箱 `sourceId`。目标与来源相同时不重复。告警缺名时显示通知正文；级别依次取字典名称、快照文案、有效数值。 |
| 设备触发 / 解除 | `MessageNotifyPreprocessor#createDetail` 提供属性、显示值、单位、`event` 及可选解除时间。触发原因读取顶层或 `termSpec` 的 `triggerDesc/actualDesc`，缺实际描述时展示属性读数，保留零值且不重复单位。解除时突出 `relieveTime` 和恢复读数，实际存在的 `alarmTime` 标为“原告警时间”；只有 `notifyTime` 时标“通知时间”，不推断解除时间。 |
| AI 安全 / 合规 | `AiAggregateTaskNotificationResultHandler#createNotificationDetail` 提供告警目标及可选空间、视频设备、通道；按名称优先、业务 ID 兜底展示，仅取指定字段，不展开识别结果、headers 或绑定。 |

`NotificationInboxEntity#from` 将详情序列化为 `detailJson`；前端也兼容对象形式 `detail` 与旧告警的 `alarmInfo`。损坏 JSON 不阻断阅读，缺失字段不占位；不展示原始流水，也不补当前时间。摘要用中、英、日文案（`components.ViewDialog`）。对象字段在窄弹窗中转为单列，“原告警时间”“采集器名称”等标签不折行，长值可换行。

`StationNotificationSummary.vue` 内的状态、名称、时间、分组标题、字段名和字段值统一使用正文主题字号 `--fs-14`，通过字重、颜色和分组区分层级。本地设备告警详情实测为 14px。组件生产编译、定向样式检查与 80 项告警及个人中心回归通过。类型检查仍有 511 项既有诊断。

验证：在 core 运行 `node --test src/views/account/center/*.test.mjs tests/headerNotice.test.mjs`，132/132 通过（含详情、消息中心与个人中心流程 82 项）。覆盖所给 `scene` 消息、真实场景告警、设备触发与解除、资产与 AI 的 ID 兜底、三语渲染、损坏详情、扩展优先和个人中心既有流程。Chrome 在 320px / 736px 宽度用实际 Vue 弹窗与 Ant Design、隔离的 HTTP 和注册中心逐一验证 10 种布局、关闭与无横向溢出；场景不调用级别接口，模拟级别查询失败后仍可看到告警数值级别。`pnpm exec vue-tsc --noEmit --pretty false -p jetlinks-web-core/tsconfig.json` 修改前后均为 511 项既有诊断，输出一致；runtime-ui 与 core 无独立 lint 脚本，改动差异空白检查通过。core 的 `pnpm run build --outDir <临时目录>` 生产构建通过，含可视化播放器，仍有既有资源、循环分块及体积提示。未登录目标业务环境，发布后用真实通知在 `/account/center?tab=StationMessage` 复验；产品、组织、采集器及 AI 的运行数据因部署而异。

- 方案：保留平台统一 ConditionFilter，补齐原型的消息类型、已读状态和时间选项。消息内容支持“包含”等现有文本条件；时间提供今天、近 7 天、近 30 天，移除对应条件即查询全部。界面继续使用平台现有筛选、列表和详情组件。
- 列表按真实通知 provider 归组；公告能力通过业务模块注册元数据发现，通道列表为空时也保留公告收件箱，数据继续由当前用户通知接口限定范围。core 不直接依赖公告模块，保留顶部通知跳转与消息详情注册扩展。
- “类型”筛选与表头使用同一文案。普通通知候选仍按 /notifications/providers 与 /notify/channel/all 合并；公告通过已注册接收源的 typeFilter 元数据使用真实 type 列及公告编辑页同一套选项，筛选不再提交 SystemBulletin 分类作为类型。列表优先展示接收接口的 type/typeText，并兼容历史枚举及快照；core 不写死公告类型值或文案。
- 筛选沿用平台的 ConditionFilter 和后端查询契约，进入消息中心及切换通知/公告时默认不附加筛选；主动从具体来源进入时只回填来源，不暗加未读条件。列表按状态、类型、标题与摘要、时间和操作组织。真实存在的已读 / 未读接口支持单条、所选和全部标记；缺少接口的删除不展示。
- 核心组件：资源中心同款 PageChrome flush + SlantedTabs、ConditionFilter、j-pro-table、j-badge-status 和既有详情弹窗。操作就近放在列表或页签工具区；沿用平台样式与中英文文案。
- 通知与公告共用 `NotificationRecord` 的列展示：状态列为公共徽标及其内边距预留宽度，状态文字保持单行；类型使用公共省略组件，长名称截断显示，窄屏继续通过表格内部横向滚动访问各列。
- 此前验证：三个个人中心定向测试文件共 47 项、公告注册测试 1 项通过，覆盖类型目录补全与去重、查询失败重试、通道缺失时的公告入口、平台筛选字段、自然日时间转换、类型与状态条件组合、顶部跳转和已读操作；组件脚本、模板及样式检查通过。本地登录环境已确认“类型”字段的真实候选、平台筛选入口和一条未读公告；未执行全量 lint、类型检查或构建，真实消息批量操作仍需业务环境验收。
- 本次局部调整：复用 PageChrome flush 与 SlantedTabs，不另写页面壳层；进入页面与切换分类均不恢复旧筛选，不默认追加未读条件。表格将 scroll.y 显式设为 false，避免共享表格回退到 100% 纵向滚动后生成多余横向容器；保留 x=820，使窄屏仍能访问其他列。标题列采用固定布局的截断，长内容不撑宽整表，筛选器取消不必要的最小宽度。
- 本次验证：messageCenterView.test.mjs 与 personalCenterFlows.test.mjs 共 42 项通过；3 个改动 Vue/TypeScript 文件的脚本、模板、样式与词条检查、差异空白检查通过。当前 9200 登录态已确认统一页签、默认空条件和宽屏空表无横向条。另用真实页面/表格/筛选组件及隔离的 registry/HTTP 响应完成 13 项检查：空表及长标题有数据时宽度均为 1328/1328px；切换分类、返回原分类与主动清除均不带隐含状态条件；390px 窄屏无整页横向溢出，表格内按需滚动。不执行全量 lint/typecheck/build，真实消息批量写入沿用既有边界，未在本轮操作；发布只更新运行时前端资源。
- 未实现：现有当前用户消息查询没有可靠的标题与正文联合搜索或消息删除能力；页面不展示这些原型操作。

待接入辅助逻辑：`account/center/components/StationMessage/components/NotificationRecord/components/useNotificationDetail.ts` 收拢详情加载、扩展组件就绪、确认及卸载后的迟到响应保护。现有 `ViewDialog.vue` 尚未引用此 hook，当前详情和已读行为保持原实现；接入时需验证加载失败、关闭弹窗、注册详情就绪与确认失败的边界，不能将文件入库视为功能已启用。当前完成 TypeScript 语法转译和差异检查，未执行该 hook 的行为回归、完整类型检查或构建。

### 通知设置接收方式

Telegram Bot 的目标由业务模板中的 `chatId` 指定，后端 `notifier-telegram` 声明 `receiverPolicy=explicit`。通知设置复用真实接收策略限制个人订阅，不新增个人 Telegram 绑定或推导接收账号。渠道定位和图标已适配 `telegram/bot`；实现与验证见 [运行时 Telegram 通知](../../../modules/notify-manager-ui/README.md#telegram-通知)。

运行时前端 `runtime-ui/jetlinks-web-core` 的钉钉、企业微信复选框统一通过 `account/center/components/Subscribe/useNotificationSettings.ts#subscriptionUnavailable` 校验接收账号。缺少同一通知器、同一绑定类型的本人成员对应，或对应关系加载中、查询失败时禁用新增订阅；绑定并刷新后恢复可选。勾选时重读账号，已解绑则不保存、不弹出扫码绑定；已有订阅仍允许取消。表头配置入口、其他渠道和后端接口保持原行为，运营端不变。

成员对应禁用校验验证：core 下执行 `node --test src/views/account/center/personalCenterFlows.test.mjs src/views/account/center/notificationSettingsView.test.mjs`，78 项通过，覆盖缺少绑定、通知器/类型不匹配、加载中、失败重试、解绑竞态、绑定后订阅及取消。9201 真实页面确认「设备告警解除」「设备告警」两行的钉钉、微信共 4 个复选框均禁用，未修改真实订阅。`node --max-old-space-size=12288 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-notification-recipient-build -- --module-name authentication-manager-ui` 定向生产构建通过，保留已有分块等告警；在 `runtime-ui/` 执行 `pnpm exec vue-tsc --noEmit --pretty false -p jetlinks-web-core/tsconfig.json`，修改前后均为相同的 511 项既有诊断，无新增。工作区无独立 lint 脚本，`git diff --check` 通过；真实消息投递未验收。

个人中心的钉钉列只订阅**工作通知**。`account/center/components/Subscribe/useNotificationSettings.ts` 按每条业务消息的 `channelConfiguration.notifierId` 识别 `dingTalkMessage`；表头汇总可用工作通知的本人绑定，不能用表头的姓名代替某一行的绑定。只有业务通道已启用、有模板、支持订阅，且本人存在同一通知器的 `dingTalk_dingTalkMessage` 成员对应时才能新增订阅。识别为群机器人的配置不参与订阅或配置跳转。

普通账号查询通知器管理列表遇到 `403` 时，使用已授权业务通道和同一通知器的本人对应判断，无需额外管理权限。新增前重新读取成员对应；读取失败可重试，不保存。仅成员解绑时仍可取消原订阅。保存只增删本行业务通道 ID，保留其他渠道和原订阅配置，不迁移历史数据。「去配置」定位 `dingTalk:dingTalkMessage`。

验证：core 下执行 `node --test src/views/account/center/*.test.mjs tests/loginNavigation.test.mjs`，161 项通过。隔离 Chrome 使用实际订阅组件和 Ant Design 复选框，分别验证管理查询成功和返回 403 时的勾选、刷新回显、解绑后取消、再刷新，以及其他消息行和渠道不受影响。`node --max-old-space-size=8192 ../node_modules/vite/bin/vite.js build --outDir <临时目录> -- --module-name authentication-manager-ui,notify-manager-ui` 定向生产构建通过。工作区无独立 lint 脚本，`git diff --check` 通过；`node --max-old-space-size=8192 ../node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p tsconfig.json` 修改前后均有 511 项既有诊断，输出一致。未修改真实账号订阅或试发消息，真实投递未验收。

系统公告（`SystemBulletin`）由运行时路由守卫为登录账号初始化站内信绑定，通知设置矩阵隐藏该主题。实现入口为 `src/router/index.ts` 和 `src/router/startup.ts`。

会话就绪后先通过 `GET /notify/channel/all` 检查当前账号可用的公告主题及站内信，再按主题查询 `POST /notifications/subscriptions/_query`。缺少站内信时使用 `PATCH /notifications/subscribe` 补绑，补绑保留已有订阅 ID、其他接收渠道及状态。同一会话合并重复导航的检查，退出时取消旧会话请求，失败后可随下一次登录态导航重试。

本地 9200 的通知设置已确认系统公告行隐藏。core 下执行 `node --test tests/loginNavigation.test.mjs src/views/account/center/personalCenterFlows.test.mjs src/views/account/center/notificationSettingsView.test.mjs` 通过 98 项，使用真实路由与隔离 HTTP 响应验证默认保存、已有绑定、重复导航、重试和换号。实际新账号首次保存及投递仍待联调。扩展运行 `node --test tests/applicationLoading.test.mjs` 的 3 项失败与修改前一致。

运行时宿主执行 `pnpm build` 通过，包含 visualization player。core 下执行 `node --max_old_space_size=8192 ../node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p tsconfig.json` 仍报告与改动前相同的 511 项诊断。工作区无独立 lint 脚本，差异空白检查通过。

个人中心的订阅矩阵在 `account/center/components/Subscribe/useNotificationSettings.ts` 按主题标识隐藏场景联动（`scene`），场景告警（`alarm-other`）可在矩阵中配置。场景执行通知可在消息中心查看。

本地 9201 页面刷新、个人中心及场景通知相关的 82 项定向测试、运行时独立生产构建均验证通过。在 `runtime-ui/` 执行 `pnpm exec vue-tsc --noEmit --pretty false -p jetlinks-web-core/tsconfig.json`，修改前后均报告相同的 511 项既有诊断。运行时工作区未配置独立 lint 脚本。

通知设置表头由 `runtime-ui/jetlinks-web-core` 的 `account/center/components/Subscribe/{index.vue,useNotificationSettings.ts}` 维护。配置缺失时，无配置动作权限的账号显示「需管理员开启」，有权限的账号可从「去配置」定位渠道或消息模板。配置可用后，邮件、语音和短信回显当前账号的实际邮箱或手机号。钉钉工作通知和企业微信按渠道关联的通知器 ID 和绑定类型回显成员，缺少对应时提示管理员尚未对应账号。表格中的可用和禁用复选框均移除悬浮提示，保留可访问名称。

邮件、语音、短信的业务通道已配置，且当前账号可编辑基本信息、尚未填写对应联系方式时，表头在未绑定提示右侧显示「去绑定」。点击后由 `account/center/useCenter.ts#openAccountInfo` 切换到基本信息并打开原有弹窗。邮件打开邮箱绑定，语音和短信共用手机号设置。

表头从 `/notify/channel/all` 读取已授权业务通道，复用 `/user/third-party/me` 获取当前账号的对应关系。`src/api/account/notificationSubscription.ts#getNotificationNotifierConfigs_api` 通过现有接口仅读取 `id/type/provider`，用于识别工作通知与群机器人以及定位配置。通知器列表权限不足时，表头仍使用已授权业务通道和本人对应关系。实际请求失败时沿用重试反馈。渠道缺失进入 `system/MessageNotification/Channels`，模板缺失进入 `system/MessageNotification/Templates`，通过 `channel=type:provider` 定位配置页。

本地 9200 验证了未配置、钉钉和企业微信未对应的表头，以及 24 个复选框的提示移除。core 下执行 `node --test src/views/account/center/*.test.mjs tests/loginNavigation.test.mjs`，148 项全部通过。普通账号权限、已绑定联系方式和成员回显用隔离响应验证。中英日资源及差异空白检查通过。core 定向生产构建 `node --max_old_space_size=12288 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-notification-header-build -- --module-name authentication-manager-ui` 通过。工作区无独立 lint 脚本，上述 core 类型检查仍有相同的 511 项既有诊断。

本地 9201 已验证「去绑定」在未绑定邮箱的右侧，点击后切换到基本信息并打开邮箱绑定弹窗。当前环境未启用邮箱验证码，语音和短信的业务通道尚未配置，两个手机号入口及打开后的页签和弹窗状态使用隔离数据验证。core 下执行 `node --test src/views/account/center/*.test.mjs tests/loginNavigation.test.mjs` 已通过 149 项。`node --max_old_space_size=8192 ../node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p tsconfig.json` 修改前后均报告相同的 511 项既有诊断。工作区无独立 lint 脚本，`git diff --check` 通过。

core 下执行 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir <临时目录> -- --module-name authentication-manager-ui,notify-manager-ui` 定向生产构建通过，产物清单包含个人中心和通知设置。全量构建在模块转换阶段长时间无新日志，定向构建验证完成后停止了该次运行。全量验证可在 `runtime-ui/` 执行 `pnpm build`。

其他接收方式的渠道和模板配置入口继续通过公共 `src/hooks/useNotificationConfigNavigation.ts` 使用独立标签及返回刷新。模板入口仅有一个待配置业务时携带真实记录 ID，多业务或多资产范围时进入模板目录选择；继续传递 `topicProvider/channelProvider`。不修改后端接口、订阅保存契约、通知发送、通知模块或运营端 `ui/`，不新增单元格按钮。模板接收页及迁移边界见 [通知模块说明](../../../modules/notify-manager-ui/README.md)。

验证（2026-11-13）：core 中执行 `node --test src/views/account/center/personalCenterFlows.test.mjs src/views/account/center/notificationSettingsView.test.mjs`，65/65 通过，覆盖五类渠道缺失、仅模板缺失、具体业务/多范围、接收账号绑定、真实提供商及枚举字段、查询失败/无效响应、返回刷新和保存重试。浏览器使用真实 Vue、公共表格、Ant Design、页面、API 封装及导航 hook，验证五类渠道各自的渠道/模板共 10 次实际新标签跳转、返回刷新、联系方式事件、查询字段及三语文案；接口使用隔离响应，无脚本错误或真实业务网络请求。截图及报告位于 `/tmp/notification-binding-browser/`，本轮未将完整移动端布局作为验收项。

在 `runtime-ui/` 执行 `pnpm build --outDir /tmp/notification-binding-build` 通过（1 分 54 秒，包含 visualization player），保留已有资源路径、循环分块、CSS 注释和包体积警告。`pnpm exec vue-tsc --noEmit --pretty false -p jetlinks-web-core/tsconfig.json` 修改前后均为 513 项既有诊断，忽略行列后完全一致，无新增；全量类型检查尚未通过，修复既有问题后需重跑该命令。工作区无独立 lint 脚本，变更差异空白检查通过。真实登录账号与后端未联调；通过 `pnpm dev` 在 `/account/center?tab=Subscribe` 复验渠道配置、模板配置及个人接收账号绑定后的返回刷新。

钉钉页内跳转验证（2026-11-21）：上述定向测试 66/66 通过。Chrome 使用真实 Vue Router 和隔离数据验证表头与勾选均在同一浏览器标签定位 `channel=dingTalk:dingTalkMessage` 和对应 `configId`；浏览器后退后显示更新的绑定状态，未自动订阅。未使用真实账号修改成员对应。运行时生产构建通过；上述 core 类型检查修改前后均有相同的 511 项既有诊断。无独立 lint 脚本，差异空白检查通过。

### 个人告警订阅的菜单权限

运行时个人中心在进入或刷新通知设置时，依据当前账号的有效菜单和现有可用渠道展示告警类型。

| 菜单 | 菜单 code | 订阅类型 |
| --- | --- | --- |
| 物联告警 | `iot-user/device/alarm` | 设备告警 `alarm-device`、设备告警解除 `alarm-device-relieve` |
| 视觉告警 | `machine-vision/VisualAlarm` | 合规告警 `aiComplianceAlarm`、安全告警 `aiSecurityAlarm` |

1. `account/center/components/Subscribe/useNotificationSettings.ts` 复用 `src/store/menu.ts#requestMenus` 与 `src/api/system/menu.ts#readOwnMenuTree` 读取授权菜单，按已授予的菜单 code 筛选矩阵。应用视图中的菜单仅决定当前显示，停用前复核该账号在同一项目内的完整菜单授权。
2. 菜单与本人订阅查询均成功，并确认账号和项目仍匹配后，按订阅 ID 调用现有 `src/api/account/notificationSubscription.ts#changeSubscriptionState_api`，使用 `PUT /notifications/subscription/{id}/_disabled` 停用明确缺少对应菜单且仍启用的记录。
3. 停用成功后同步本地状态，保留订阅记录和原渠道选项。菜单重新授予后可显示该类型，用户可主动重新勾选。查询失败时待重新确认授权，停用失败沿用页面的重试入口。

core 下执行 `node --test src/views/account/center/*.test.mjs tests/loginNavigation.test.mjs`，155 项全部通过。使用隔离响应验证四种菜单组合、授权查询失败、仅停用相关的启用订阅、项目与账号切换、其他授权来源仍保有菜单、失败重试及恢复菜单后的停用状态。停用接口封装验证了订阅 ID 编码、请求地址和取消信号。

定向生产构建通过，产物清单中的通知设置分块包含两组告警菜单规则。构建命令为 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir <临时目录> -- --module-name authentication-manager-ui,notify-manager-ui`。运行 `node --max_old_space_size=8192 ../node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p tsconfig.json` 的结果前后均为相同的 511 项既有诊断。工作区无独立 lint 脚本，差异空白检查通过。

### 公共组件与交互契约

- 修改密码按钮权限：`account/center/components/LoginMethods/index.vue` 和旧账号资料入口 `account/center/components/AccountInfo/index.vue` 复用 `j-permission-button`，绑定 `utils/consts.ts` 中已有的 `account-center:user-center-passwd-update`，未授权时禁用并提示，阻止打开弹窗。仅补齐运行时 core 的前端入口控制，菜单、后端接口与忘记密码流程沿用原契约；角色需授予个人中心已有的「修改密码」按钮。
- 修改密码验证：两处 SFC 脚本与模板编译通过；隔离数据服务和基础渲染，组合真实登录方式页面、权限按钮、`usePermission` 与 `useAuthStore`，验证未授权、仅新建令牌授权及撤权刷新后禁用且无打开事件，修改密码授权下点击触发一次打开事件。在 core 下执行 `node --test src/views/account/center/personalCenterFlows.test.mjs src/views/account/center/basicInfoView.test.mjs tests/permissionButtonTooltip.test.mjs`，90/90 通过。执行 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/runtime-password-permission-build -- --module-name authentication-manager-ui,notify-manager-ui` 定向生产构建通过，保留既有构建告警。执行 `node --max_old_space_size=8192 ../node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p tsconfig.json` 有 511 条诊断；以内存读取修改前两处 SFC 的方式复验，忽略行列后诊断完全一致，无新增，全量类型检查仍未通过。无独立 lint 脚本，`git diff --check` 通过。真实登录角色与后端尚未联调；通过运行时 `pnpm dev` 在 `/account/center` 对照授权与未授权角色验收。完整生产构建未执行，需要时在运行时根目录执行 `pnpm build`。
- 新建令牌按钮权限：`init-home/data/baseMenu.ts` 的个人中心菜单包含「新建令牌」按钮，`account/center/components/PersonalToken/index.vue` 复用 `j-permission-button` 按 `account-center:personal-token-add` 控制可用性，权限标识集中在 `utils/consts.ts`；无权限时禁用并提示。存量环境需更新个人中心菜单并为角色分配该按钮权限。本次仅调整前端按钮授权，后端接口与授权规则沿用原契约。
- 此按钮验证：实际页面脚本与模板编译通过；隔离列表服务，组合真实权限按钮、权限 hook 和 `useAuthStore` 验证未授权、仅修改密码权限时禁用，授予新建令牌权限时可用。在 core 下执行 `node --test src/views/account/center/personalCenterFlows.test.mjs src/views/account/center/components/PersonalToken/permissions.test.mjs src/views/account/center/components/PersonalToken/useTokenDialog.test.mjs`，99 项通过；差异空白检查通过。全量 `pnpm exec vue-tsc --noEmit --pretty false -p jetlinks-web-core/tsconfig.json` 在 `runtime-ui/` 执行有 511 项诊断，本次修改文件无诊断，全量类型检查未通过；修复诊断后需重跑。无独立 lint 脚本；未运行完整生产构建（待执行 `pnpm build`）或真实登录页面验收，部署后需复验存量菜单更新及角色授权。
- 基本信息中的角色和组织使用首项标签及剩余数量保持单行，鼠标移入或点击可在弹层中查看完整列表；长名称在摘要中省略，弹层内完整展示并限制高度。实现位于 `account/center/components/BasicInfo.vue`；页面交互待用户验收。
- 姓名使用公共 `InputEditable` 的图标入口：鼠标悬停或键盘聚焦时显示编辑图标，点击后进入输入框；Enter 或失焦保存、Esc 取消，异步保存失败保留输入。资料和头像通过 `PUT /user/detail` 保存；头像复用 `ImageUpload` 的 `value/update:value` 与 `cropperProps`，执行 1:1 裁剪；鼠标悬停或键盘聚焦时在头像中央显示更换图标。
- 登录方式使用 Ant 列表和按钮。手机号、邮箱资料不等于已验证登录身份；只有 `/user/identity/_me` 返回身份时才显示已验证。基本信息列表和联系弹窗说明经 `contactPresentation.ts` 脱敏，通知设置表头显示当前账号的实际接收地址。修改弹窗由用户输入要验证和保存的新值。`ContactDialog/useContactDialog.ts` 组合资料与验证逻辑，共用一个联系方式字段和一组底部操作；验证码只用于发起验证的原始地址，验证或保存失败不关闭弹窗。身份确认成功后资料保存失败，当前个人中心页内按账号保留待保存的新值；关闭重开弹窗后重新输入同一个值可补存资料，不重复消费验证码，保存成功或账号切换即清除，不写入浏览器存储。旧身份管理保留在既有账号资料页，绑定弹窗不再叠加独立身份管理表单。
- 第三方账号由 `useSsoBindings.ts` 加载，`BindThirdAccount/SsoAuthorization.vue` 承接授权弹层。扫码绑定后读回真实状态；卸载时清理订阅和监听。配置链接遵循当前用户菜单权限，缺失状态和时间不推断补齐。
- 登录配置入口按 `useBasicLayoutVariant` 区分：运营端显示“系统管理 › 应用管理”并跳转 `system/Apply`，项目/应用端显示“开放与集成 › 单点登录”并跳转 `system/ThirdPartyLogin`；无对应菜单权限时仅显示说明文字，中、英、日资源同步。
- 密码弹窗复用公共表单与页脚，`EditPassword/usePasswordValidation.ts` 区分当前密码校验失败与请求失败；强度和实际提交仍由现有服务端契约决定。
- 令牌权限保留跟随账号、只读和自定义模式，以及原 Scope、dimensions、attributes、ID/sourceId。编辑不轮换凭证；独立“重新生成”入口确认后使用 `revokeAccessTokens=true`，保留原名称、说明和 Scope，仅更新有效期。新建及重新生成支持预设、自定义时间和永不过期。
- 有效与失效令牌复用 `TokenCard.vue`，左侧依次展示名称与权限、脱敏令牌与有效期、说明三个层次；令牌与有效期使用公共分隔线分组，说明过长时省略。右侧撤销操作相对整行垂直居中；窄屏时下层信息可自然换行，页面效果待用户验收。脱敏值使用公共 Typography 的等宽普通文本，令牌和有效期使用图标并在移入时显示各自提示，说明单独以文字展示，不使用代码框。说明为空或只有空白时显示“未配置说明”；剩余 7 天内的有效令牌，其日期文字与日历图标跟随公共 Typography 的 `warning` 状态，页面不覆盖颜色，剩余天数按本地自然日计算，未知状态不伪装为有效。完整凭证只在创建或重新生成后的成功弹窗展示，撤销失败保留记录。
- 令牌详情沿用公共 `JlDrawerShell`：垂直标签的 `Descriptions` 先展示脱敏令牌及一次性展示提示、说明，再将创建时间与过期时间并排；临期剩余天数使用框架警告文字。权限作为独立下方区段，标题旁显示权限模式，继续复用原权限搜索、列表及底部编辑/重新生成操作。
- 消息使用 `j-pro-table`、`buildQueryFilter` 和当前用户消息接口，先按后端能力过滤可用 provider。筛选不隐含追加未读条件；批量只提交选中 ID，“全部标为已读”只处理当前分类。独立数据源的详情确认和类型筛选继续遵循其注册契约。
- 通知接收账号与第三方登录绑定分别管理。渠道名称与通知渠道页共用 `/notify/channel/providers` 的 `i18nName / name`；钉钉/微信接收账号按通知器 ID 匹配。站内信不悬浮显示当前用户名，其余渠道保留实际接收账号提示。保存保留既有 topicConfig、默认订阅和其他渠道选择，查询失败不写回空配置。
- 中、英、日资源同步维护。保留通过 `src/router/globModules.ts` 收集的旧 `index.vue` 页面及对外 API，兼容既有动态路由和相邻模块；内部废弃组件不作为兼容入口保留。

### 后端能力边界

- 当前未实现原型中的“最多 10 个有效令牌”限制。失效分区只能展示查询接口仍返回的过期/停用记录；撤销接口直接删除记录，无法提供已撤销历史、撤销时间或最近使用记录。列表与详情仅在 `PersonalTokenInfo.accessTokenHint` 有值时展示脱敏标识，界面统一称为“令牌”；后端保留实际主凭证的前 10 位与后 4 位，中间使用 `****`。新建/重新生成更新标识，普通编辑保留、单独重置清空，临时凭证不覆盖标识。旧接口或历史无标识记录不展示该行，不使用记录 ID 替代。须配套升级鉴权模块及 `s_personal_token.access_token_hint` 可空列。
- 告警严重/一般过滤和免打扰缺少已确认的个人偏好持久化与投递契约，页面不提供不能实际生效的偏好开关。未声明个人订阅支持的 WebHook 等渠道继续由服务端策略决定。
- 手机号/邮箱弹窗先检查 mobile/email 身份提供商，未启用或查询失败时禁止发送与提交。提供商存在不代表渠道一定可用：验证码实际发送仍依赖对应通知器、验证码模板和通知服务；发送接口失败时显示对应错误，不进入倒计时或报告成功。先确认身份，再保存用户资料的两个请求无法形成服务端原子事务，保存失败时保留已确认状态供重试。既有登录身份不自动解绑，原子替换旧身份仍需统一后端契约。密码修改后的跨设备下线仍需真实账号联调。

### 验证与部署

静态引用核对和差异检查通过；按用户要求，本次未重新运行测试、lint、类型检查、构建或浏览器验收。相关用例保留在 `account/center/*.test.mjs`、联系方式和令牌组件的相邻测试中，由后续验收执行。

发布需要更新使用该 core 的前端静态资源；无新增后端服务重启或数据迁移要求。完整检查可在对应的 `ui/` 或 `runtime-ui/` 工作区执行 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json` 与 `pnpm build`；当前 core 未配置独立 lint 脚本。

四页改版与清理的实现提交：`d18caf91`，入口为 [PR #232](https://github.com/jetlinks-v2/jetlinks-web-core/pull/232)；运营端配置入口、菜单和联系方式绑定修复的实现提交：`a666b910`，入口为 [PR #233](https://github.com/jetlinks-v2/jetlinks-web-core/pull/233)。目标分支均为 `2.20`。

## 第三方单点授权承接与绑定页升级计划（L）

- **目标**：配合 `authentication-manager-ui`「第三方登录」列表，复制链接与完成回调统一使用 `/sso/authorize/<appId>`，保留旧查询参数链接的读取兼容。授权页与 `account/center/bind/index.vue` 按项目 `code` 保留单点登录与绑定上下文，在「自动建号直登」或「手动绑定/登录绑定」完成后直接进入对应业务平台运行时（无项目选择）。
- **影响范围与 owning module**：仅 `runtime-ui/jetlinks-web-core` 的 `src/router/{basic.ts,login-session.ts}`、`src/views/sso/authorize/`、`src/views/account/center/bind/`、`src/api/{system/bind.ts,login.ts}`、`src/locales/lang/{zh,en,ja}.json` 及相邻测试；协同 `runtime-ui/modules/authentication-manager-ui` 的 `views/system/ThirdPartyLogin/`；不修改 `ui/` 与后端源码。
- **验证方式**：`jetlinks-web-core` 与 `authentication-manager-ui` 相关 `node --test`、样式/SFC 检查、目标文件 `vue-tsc`、`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 与 `git diff --check`。

### 授权与绑定实现

- `src/router/basic.ts` 注册 `/sso/authorize/:appId?`，与 `/account/center/bind` 一样延迟普通会话初始化。`src/router/login-session.ts` 只识别无参数或单个应用 ID 路径段，不放行多段后缀。`src/views/sso/authorize/entry.ts` 优先读取路由参数及 Hash/Pathname 路径，兼容旧链接的 `query.appId`；无有效 ID 时展示错误和「返回登录」。
- 例如记录 ID `a/b&c#d` 复制为 `/demo/#/sso/authorize/a%2Fb%26c%23d`，完成回调为 `/demo/#/sso/authorize/a%2Fb%26c%23d?authorized=1`（可附加 `next`）。ID 只编码为一个路径段，不再写入查询串。复用 `getApplicationSsoLoginUrl` 发起 `browserHandoff=true`，不覆盖应用的 `autoCreateUser`。回调优先使用项目凭证，缺失时用网关写入的 `X-Access-Token` 补齐项目存储；错误或缺少凭证不进入首页。
- `src/views/sso/authorize/AuthorizationCard.vue` 统一授权及绑定布局。`src/views/account/center/bind/useBinding.ts` 支持绑定当前账号或以其他已有账号登录绑定，按配置执行 RSA 加密和图片验证码校验。`src/api/system/bind.ts`、`src/api/login.ts` 对绑定请求显式携带目标项目的 `X-Tenant-Domain` 和可用凭证，避免根路径下的默认拦截器覆盖项目身份。登录绑定后写回会话；绑定当前账号不以既有项目凭证覆盖根账号。没有自助注册、团队或项目选择步骤。
- 仅允许同协议 HTTP(S) 绝对地址或安全站内路径作为目标，排除协议相对地址、带用户信息的 URL 和本站登录、绑定回环。绑定可返回项目授权完成页，完成页不再次回跳到自身。未指定合法目标时回到项目首页或独立部署的基础路径。外部业务域名未限定为固定名单。

### 统一验证（2026-12-22，`runtime-ui/`）

- 路径参数调整后 `node --test` 定向 **130/130**；扩展 **351/355**，失败集合与改动前一致。`thirdPartyLoginMenu.test.mjs` 断言的菜单 owner（实际 `iot`，期望 `cloud`）和 `system/Apply` 所属菜单与现状不符；`basicInfoView.test.mjs` 的按键事件替身缺少 `preventDefault`，且检测到原有 `zh duplicate: query`。未改这些菜单、测试替身或既有词条。
- `tests/loginNavigation.test.mjs` 覆盖真实路由匹配、特殊字符与重复解码、旧链接、绑定回跳和授权回环拦截、项目与独立部署路径、授权回跳补齐凭证、根路由实际请求头、切换账号、加密、验证码刷新和两种绑定结果。定向和扩展回归命令：

  ```sh
  node --test modules/authentication-manager-ui/tests/{thirdPartyLoginAuthLink,thirdPartyLoginModel,thirdPartyLoginForm,accountBinding,thirdPartyButtonPermissions}.test.mjs jetlinks-web-core/tests/{loginNavigation,applicationSsoLogin,loginEntry}.test.mjs
  node --test modules/authentication-manager-ui/tests/{thirdPartyLogin*,accountBinding,thirdPartyButtonPermissions}.test.mjs jetlinks-web-core/tests/{loginNavigation,applicationSsoLogin,loginEntry,relogin,projectRuntimeScope,userSession,projectNavigation,shareAuthorizationRequest}.test.mjs $(find jetlinks-web-core/src/views/account/center -name '*.test.mjs' | sort)
  ```

- 未配置 `check:ui-style`。用 `vue/compiler-sfc` 编译 5 个 SFC 的脚本、模板与样式，通过；6 份语言 JSON 解析通过，三语新增键对齐（core 20 个，认证模块 4 个）。`./node_modules/.bin/vue-tsc -p <目标>/tsconfig.json --noEmit --pretty false` 两仓均退出 2，`jetlinks-web-core` 260 条、`modules/authentication-manager-ui` 490 条；改动文件 0 诊断，两份日志与路径调整前逐字节相同。
- `pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name authentication-manager-ui` 退出 0，9179 个模块，8.29 秒。两仓 `git diff --check` 通过，均保持 `2.21`，未提交或推送。
- `modules/visualization-resources/vite-plugin.js` 在模块构建时将播放器依赖外置，模块产物单独加载需要宿主提供依赖。本轮在 Chrome 测试环境通过 import map 提供本地 `xgplayer` 和 `xgplayer-hls` 并模拟网关与 API，新路径、旧查询链接、缺参提示、已登录绑定回跳 4 个场景通过。未验证无宿主依赖的独立发布包、真实网关与微信、钉钉、OAuth2 授权回调。
