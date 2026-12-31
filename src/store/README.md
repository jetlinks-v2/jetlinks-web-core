# `@jetlinks-web-core/store` Store 索引

本文件是 Pinia store 的轻量导航。使用前先判断状态生命周期，再核验 [index.ts](index.ts)、目标 store 源码和相邻页面用法。`index.ts` 的导出范围是当前根入口事实，未导出的 store 或辅助文件不能自动视为 `@jetlinks-web-core/store` 公共 API。

## 根入口导出的 Store

| Store | 文件 | 主要状态/职责 | 典型消费者 |
| --- | --- | --- | --- |
| `useAuthStore` | `auth.ts` | 登录态、认证相关状态 | 路由守卫、登录和认证流程 |
| `useUserStore` | `user.ts` | 当前用户信息 | 页面头部、个人中心、权限上下文 |
| `useOrganizationScopeStore` | `organizationScope.ts` | 顶栏当前组织范围与局部刷新版本号 | 顶栏组织切换器、路由内容区、用户与业务应用 Store |
| `useMenuStore` | `menu.ts` | 菜单、动态路由和面包屑 | 布局、路由和侧栏 |
| `useSystemStore` | `system.ts` | 系统配置、布局模式和主题相关配置 | 全局布局和系统设置 |
| `useApplication` | `application.ts` | 应用运行态信息 | 应用上下文和页面初始化 |
| `useBusinessApplicationStore` | `businessApplication.ts` | 业务应用列表、当前应用和 Scope | 业务应用切换和菜单上下文 |
| `useAIStore` | `ai.ts` | AI 相关会话/运行态状态 | AI 入口和客户端工具交互 |
| `useRouteLoadingStore` | `route-loading.ts` | 路由切换 loading | 页面壳和路由过渡 |

## 深层路径或辅助能力

跨标签页的当前有效凭据变化会重载页面并重新初始化会话；用户资料请求仅在发起时的凭据与会话版本仍一致时写入状态。

| 文件/能力 | 当前事实 | 使用边界 |
| --- | --- | --- |
| `verify.ts`：`useVerifyStore` | 未由 `index.ts` 导出 | 校验缓存和二次校验流程；沿用已有深层导入 |
| `department.ts`：`useDepartmentStore` | 未由 `index.ts` 导出 | 组织部门数据；仅在已有生产用法范围内使用 |
| `menuHelpers.ts` / `menuFilters.ts` / `menuRouteTarget.ts` / `menuRuntime.ts` | 工具/运行时文件，不是根入口 Store | 菜单装配和运行时扩展；先核验调用方和参数契约 |
| `module-override.ts`：`withModuleStoreOverride` | 未由 `index.ts` 导出 | 模块覆盖 Store 定义；不要绕过现有覆盖机制直接复制 Store |

## 状态边界

- 弹窗开关、临时输入、一次性表单草稿优先留在组件或 composable；跨页面共享、路由守卫依赖、全局配置和权限上下文才进入 Store。
- 通过 `storeToRefs` 消费响应式 state，动作从 Store 实例调用；不要在页面复制同一请求或直接改动 Store 内部状态。
- 服务端数据由 Store action 统一拉取时，说明缓存、刷新和错误策略；涉及项目/业务应用 Scope 时同时核验对应 utils 与请求拦截器。
- `useBusinessApplicationStore.initialize()` 同步从入口绑定 `menuApplicationId`，同一会话在后台合并加载应用名单。登录、用户资料和菜单均不等待名单。查询失败时跳过自动选应用，可用 `refreshApplications()` 重试。仅应用角色按名单顺序进入首个应用，用户已经离开入口时取消迟到的自动跳转。`init()` 或销毁 Store 时取消旧请求。
- `useMenuStore.requestedScope` 记录本次会话实际发起的最近一次菜单查询，未请求为 `undefined`，项目和租户为 `false`，应用为对应 ID。若名单稍后确认旧链接属于应用，已加载项目菜单的页面通过规范应用入口重新导航。若名单明确排除指定应用，则撤销该应用的菜单和按钮权限。
- `useMenuStore()` 在一次有效菜单请求完成后同步更新路由、按钮权限和 `siderMenus`。仅 SaaS 租户端（云运营端主入口）的非子账号根据原始菜单数组是否为空选择租户默认导航，模块筛选不会把非空响应切换到租户默认菜单；私有化与项目/应用运行时直接遵循 `/menu/user-own/tree` 返回结果。只有 `initialized` 为真时，`hasResponeMenu` 才能用于选择布局。`firstMenuPath` 只表示服务端可打开的首个业务菜单，`defaultEntryPath` 在 SaaS 租户端空响应且非子账号时指向租户默认首页、其余场景指向 `firstMenuPath`。`isProjectAccountHome` 在 SaaS 项目主入口菜单已加载但无可访问业务首页且存在 `account/center` 时为真，仅将项目根入口回退到个人中心基本信息页，不向业务菜单或按钮权限授予条目；私有化与独立应用仍保持无菜单 403。
- `useMenuStore().isTenantWorkspace` 仅在云租户入口的菜单初始化完成、服务端返回空树且非子账号时为真。头像菜单与个人中心共用这一派生值，不持久化。
- `useSystemStore` 的主题读取直接使用 `api/account/theme.ts`，共用登录页不因此引入通知注册和平台模块发现；账号 API `api/account/center.ts` 保留相同主题接口导出及请求 Scope。
- `useSystemStore` 统一提供 `languageOptions` 和 `selectLanguage`，实际请求语言与手动偏好分别缓存。普通项目读取 `front.languages`；业务应用仅在登录后的项目配置批量读取中应用该列表，登录页公共配置、分享页配置和嵌入式微应用不覆盖业务应用的语言策略。
- 菜单 `code`/`url` 标识路由，`meta.componentCode` 或 `options.meta.componentCode` 定位复用的页面组件。项目端规范化保留组件定位，只清理废弃的 `authCode`/`authCodes`；`handleMenus` 对一级页面也按同一组件定位规则包裹布局。发布菜单无需新增公开路由或修改权限映射。
- `useAuthStore.hasOnlyApplicationRoles()` 使用禁用应用 Scope 的认证维度，仅在有效角色非空且全部带有应用 ID 时返回 true；结果和并发查询只属于当前会话，`init()` 清空缓存并拒绝旧会话迟到结果。默认入口分流由 `router/default-entry.ts` 消费，不改变菜单按钮权限的既有设置方式。
- `useUserStore().isSuperAdmin` 仅表示当前登录账号的用户名是 `admin`，不持久化；`getUserInfo()` 和消防运行时经 `setUserInfo()` 更新，清空用户信息时一并归零。`isAdmin` 还包含 `projectManager` 与 `projectOwner`，不能替代超管判定。
- `useUserStore().availableOrganizations` 是顶栏可选组织。云运营主入口、内置 `admin` 和已确认的平台管理员返回空列表并清除当前入口的组织选择；运行时子账号、项目管理员和项目负责人不因账号类型被排除。`useOrganizationScopeStore()` 按路径和应用隔离会话选择，云运营主入口不恢复、不写入选择，退出时 `reset()` 清除所有入口的选择；切换仅通过 `revision` 重挂载当前路由内容区，不重连 WebSocket 或刷新外壳常驻组件。
- 新增或稳定调整 Store 时同步更新本索引，说明状态范围、action、副作用和持久化边界。

`useAIStore.queryAgent` 复用同一 active client 的部署、合并同一有效 pending 查询，只刷新页面参数。`prepare/release` 或切换 owner 后的旧响应不会生效。部署查询收到 403 无权响应后，当前会话按 `clientId` 熔断，避免重复请求。二次校验挑战和非 403 临时失败仍可重试。`resetSessionStores()`、同文档切换业务应用、从业务应用切回项目并提交切换时，都会调用 `useAIStore().init()` 清空 AI 403 熔断记录、能力探测缓存和会话状态。跨文档进入业务应用时保留当前页的 AI 状态。
