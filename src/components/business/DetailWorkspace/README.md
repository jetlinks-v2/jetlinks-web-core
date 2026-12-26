# DetailWorkspace 详情工作区

统一承载独立详情页的「单一返回接管 + 1:1 零跳动加载骨架 + 404/错误恢复闭环 + 紧凑摘要头 + 连续页签 + 单滚动容器 + 多 Tab 未保存离开守卫」，配套提供 `DetailWorkspaceSkeleton` 与 `DetailActionMenu`。

## 组成与导入

```ts
import {
  DetailWorkspace,
  DetailWorkspaceSkeleton,
  DetailActionMenu,
  createDetailAsyncTab,
  useRegisterDetailLeaveGuard,
} from '@jetlinks-web-core/components'
```

- `DetailWorkspace`：统一宿主壳（方案 A `top-tabs`），托管 `PageChrome`/`PageBack`、`FullPage`、`SlantedTabs`、`CloudEmpty`（404 返回列表）、错误重试及多 Tab `beforeLeave` 拦截注册。
- `DetailWorkspaceSkeleton`：1:1 详情结构骨架，可同步接入路由 `meta.routeLoadingComponent`、`<Suspense #fallback>` 与详情接口首屏加载，消除列表进详情的空白/转圈跳动。
- `DetailActionMenu`：详情摘要头溢出菜单，统一纯白 `16px` 圆角浮层、`PermissionButton` 禁用保留、原因 Tooltip、危险项分隔与二次确认。
- `createDetailAsyncTab`：带 `DetailWorkspaceSkeleton` 加载态与 `DetailTabErrorFallback` 重试兜底的异步子页签工厂。

## 离开守卫与页签受控契约

- `guardRouteLeave` 默认为 `true`：独立页由 `onBeforeRouteLeave` / `onBeforeRouteUpdate` 作为离开确认唯一入口，避免异步 `@tab-change`/`@back` 双弹窗或无关同拍跳转误放行。默认监听 `path` 及 `query.tab`、`query.sub`，若使用其他查询键切换内容请通过 `routeUpdateKeys` 显式传入。
- 纯本地状态页签（不触发路由导航）或嵌入模式（`embedded=true`）请设置 `:guard-route-leave="false"`，此时 `DetailWorkspace` 会在发出 `tabChange` / `subTabChange` / `back` 前执行离开确认。
- `activeTab` / `activeSubTab` 默认 `undefined`（非受控兼容）；受控页签请在父级根据路由/确认结果更新。
