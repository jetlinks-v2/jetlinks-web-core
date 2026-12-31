# `@jetlinks-web-core/hooks` Hook 索引

组件内部交互优先在本目录或对应组件的 hook 复用，详见[分层选型](../components/README.md)。[useChoiceState](shared/useChoiceState.ts) 是内部共用的键集合逻辑，监听受控值并返回 selected 和 toggle，不触发请求或改写选项。清空、表单校验与事件顺序由选择器各自维护。筛选回填、查找、提交与布局分别见 [ConditionFilter](../components/ConditionFilter/readme.md) 和组件旁的 useCondition 系列。单组件 hook 不自动从包根导出。

本文件是 hooks 的轻量导航。使用前按下表定位候选，再核验 [index.ts](index.ts)、Hook 源码和相邻生产用法。表中“根入口”指 `@jetlinks-web-core/hooks` 的当前 `index.ts` 导出；不是根入口的文件只能按已有生产用法使用深层路径。

## 运行态、平台与路由

| 能力 | 入口文件 | 根入口 | 适用场景 |
| --- | --- | --- | --- |
| `usePlatformContext` / `usePlatform` / `isIotPlatform` | `usePlatform.ts` | 是 | 提供或读取平台上下文、处理平台差异渲染 |
| `useMircoAppData` | `useMircoApp.ts` | 否 | 读取微应用宿主传入的数据；使用深层路径前核验生产导入 |
| `useProjectRouter` | `useProjectRouter.ts` | 是 | 项目运行态下解析项目 ID、路径和跳转 |

`useValueUnits` 从 `hooks/useValueUnit` 文件入口读取同一宿主的 `/protocol/units` 字典。调用 `load()` 共享在途请求；`options` 提供响应式的 `{ value: 单位标识, label: 名称, symbol: 符号 }`，`format` 用于紧凑展示，`matches` 用于比较登记身份，不进行数值换算。读取失败时仍可展示或录入原始单位。

## 基础配置草稿与保存

`usePlatformSettings` 从 hooks 根入口导出，接收类型化 `source.load/save`、`detail | form` 模式和权限函数，返回草稿/基线、加载/保存状态、逐项保存及统一提交；只合并当前变更并保留未知配置，写入成功但回读失败时仅提示刷新。`useSystemPlatformSettings` 通过 `hooks/useSystemPlatformSettings` 文件入口导入，接入当前 system store、设置页权限及上传状态，阻止图片裁剪或上传期间提交初始化。组件及生产入口见 [PlatformSettings](../components/PlatformSettings/README.md)。

## 页面回传、注册与权限

| 能力 | 入口文件 | 根入口 | 适用场景 |
| --- | --- | --- | --- |
| `useTabSaveSuccess` / `useTabSaveSuccessBack` | `useTabSaveSuccess.ts` | 是 | 新开 Tab 保存后回传、保存后返回 |
| `useRegistryOptions` / `useRegistryVNodeMerge` | `useRegistryComponentsMerge.ts` | 是 | 合并基础配置与运行时注册项，支持节点插入/替换 |
| `useMenuAssetPermissionEditor` | `useMenuAssetPermissionEditor.ts` | 是 | 菜单资产权限编辑器的状态和动作编排 |

### 待接入的通知配置导航

`useNotificationConfigNavigation.ts` 提供按实际菜单路径在新标签打开 `notice/template`、返回后刷新候选资源的辅助逻辑，尚未从 hooks 根入口导出。当前仅被规则引擎待接入的 `useSceneNotification.ts` 引用，生产页面尚未启用；不代表现有通知入口已有跨标签刷新能力。

接入前需补齐 `PersonalCenter.notificationPopupBlocked` 多语言文案，并验证目标页对 `topicProvider/channelProvider` 的定位、浏览器焦点 / 可见性回传及项目路径。当前仅完成 TypeScript 语法转译和差异检查，未完成浏览器交互、完整类型检查或构建验收。

`useTabSaveSuccess` 保留历史 `isSaaS` 地址分支。仅非微应用的固定项目部署，或启用项目存储且经 `isProjectRuntime()` 确认的项目入口，复用 `utils/project-runtime.ts` 生成新 Tab 地址。普通独立部署目录、云端边缘代理、租户端和微应用保持历史跳转规则；菜单参数、`sourceId` 和保存回传保持现有契约。历史依据为 `d4dd389`（修复 SaaS 可视化跳转）；后续项目上下文改为从 pathname 获取，而 cloud 项目入口不能继续只依赖 `isSaaS` 判断。

项目编码为空的跳转修复：`VITE_APP_RUNTIME_SCOPE=project` 且未配置 `VITE_APP_PROJECT_CODE` 时，新标签优先使用配置编码，为空则从当前 pathname 读取项目编码，避免编辑器素材库引导丢失 `/<项目编码>/` 后进入根登录页。修改入口为 `useTabSaveSuccess.ts`，继续复用 `createProjectRuntimeHref` 的部署路径规则。组件、模型空态和图片、模板面板的已有调用共用此修复。

验证：`rtk proxy node runtime-ui/jetlinks-web-core/scripts/test-tab-save-success.mjs` 在修复前复现 project 模式输出根路径，修复后 15 种部署配置、86 项断言通过，覆盖 cloud / SaaS 的 project / auto 模式、配置编码优先、私有化基础目录、根入口、微应用、查询编码与保存回传；既有 `test-project-runtime-href.mjs` 的 6 种部署配置、108 项断言通过。Hook TypeScript 语法与 `git diff --check` 通过；现有 9200 Vite 返回 200 并加载项目编码回退。9000 浏览器复现原按钮进入 `/#/login`，手动保留项目路径可正常打开对应组件素材库；该环境尚未部署本次修复。无新增依赖，无需重启后端；更新运行时前端后复验编辑器按钮及图片、模型入口。按本机性能约束未执行全量 lint/typecheck/build，core 未配置独立 lint 脚本；待执行 `pnpm -C runtime-ui exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json` 和 `pnpm -C runtime-ui build`。

验证：在仓库根执行 `rtk proxy node --test ui/jetlinks-web-core/tests/useTabSaveSuccess.test.mjs`，14 项通过，覆盖 cloud / SaaS 项目及根入口、普通部署子目录、租户运行态、固定项目 base、两类边缘代理、cloud / SaaS 微应用、无 hash 和模板预览，同时检查查询编码与保存回调。测试执行实际 Hook、运行态、路径和环境判断源码，浏览器及菜单 store 使用替身。收窄后浏览器再次验证模板编辑保留项目路径，作品名称、画布及配置正常加载。

未逐一进入角色、部门、设备接入、告警场景、智能体等调用页面，也未实际保存模板数据；微应用宿主和其他部署模式只完成上述回归验证。TypeScript 语法与 `git diff --check` 通过。按机器性能约束未运行完整类型检查或构建，需要时在 `ui/` 执行 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json` 和 `pnpm -F jetlinks-web-core build`；当前包未配置独立 lint 脚本。

## 验证会话

| 能力 | 入口文件 | 根入口 | 适用场景 |
| --- | --- | --- | --- |
| `useCaptchaVerify<TResult, TContext>` | `useCaptchaVerify.ts` | 是 | 在当前 Vue Scope 内管理一次验证等待，与验证码组件通过事件接线 |

- `openCaptcha({ context?, signal? })` 返回 `Promise<TResult>`；同一实例不能覆盖未结束的等待，重复打开或已取消的请求会拒绝，多个实例彼此独立。
- `captchaOpen` 可用于 `v-model:open`，但开启必须通过 `openCaptcha`；`context` 是当前等待的只读上下文。成功、关闭、AbortSignal 取消及 Scope 销毁会清空上下文、移除取消监听，并只结束一次等待。销毁后不能重新打开。
- `onCaptchaSuccess(result)` 结束成功等待，`closeCaptcha(error?)` 结束取消或失败等待；验证码组件需要绑定这些事件。组件自身仍负责隔离过期请求与迟到事件。
- 不请求验证码、不验证 proof、不复制业务输入、不登录或跳转；结果与上下文使用调用方的泛型，不绑定 ALTCHA、登录 API 或其他业务模块。业务流程继续管理从获取上下文到提交请求的整体锁和取消边界。

```ts
import { useCaptchaVerify } from '@jetlinks-web-core/hooks'

const verification = useCaptchaVerify<string, { requestId: string }>()
```

生产用法：`src/views/login/hooks/useLogin.ts` 与 `modules/saas-manager-ui/views/login/hooks/useLogin.ts`；两者不再维护私有副本。专项验证入口为 `pnpm test:captcha-verify`（生命周期、类型及 Core 登录组件接线）与 SaaS 模块的 `pnpm test:login`。这组回归不代替真实后端认证集成或全站构建验证。

## 请求、订阅与图表

| 能力 | 入口文件 | 根入口 | 适用场景 |
| --- | --- | --- | --- |
| `useEmptyCreateState` | `useEmptyCreateState.ts` | 是 | 按已生效的用户搜索状态控制空态新增与搜索提示 |
| `useRequest` | [shared/useRequest.ts](shared/useRequest.ts) | 是 | 通过 `run` 查询，`reload` 使用默认参数。`pollingInterval` 默认关闭，卸载或 `stopPolling` 后不再轮询。手动调用需处理拒绝 |
| `usePermission` / `usePermissionContext` | [shared/usePermission.ts](shared/usePermission.ts) | 是 | 按宿主注入的权限函数判断按钮授权，支持响应式权限码 |
| `useRouterParams` / `setParamsValue` | [shared/useRouterParams.ts](shared/useRouterParams.ts) | 是 | 单次路由上下文传递，离开目标页时清除 |
| `useContext` / `useIcon` / `useNetwork` | [shared/index.ts](shared/index.ts) | 是 | 读取注入上下文、图标配置，跟踪浏览器网络状态 |
| `useDiagnosticQuery` | `useDiagnosticQuery.ts` | 是 | 注入 loader 和显式授权，管理诊断快照状态、旧响应失效、停用与销毁清理 |
| `useRetainedScroll` | `useRetainedScroll.ts` | 是 | 对显式容器在当前组件内存保留双轴阅读位置，支持工具隐藏与 KeepAlive 恢复 |
| `useWebSocket` | `useWebSocket.ts` | 是 | WebSocket 订阅和连接状态 |
| `useEcharts` | `Echarts/useEcharts.ts` | 是 | ECharts 实例生命周期、渲染错误和 resize 处理 |

### 空态新增统一接入

表格、卡片与主内容列表的可新增空态共用 `useEmptyCreateState(search)`；侧栏保留各页面原有行为，不参与本次统一接入。搜索存在时隐藏空态新增，以公共词条 `components.CloudEmpty.searchEmpty` 和已翻译的 `name` 参数显示“未找到匹配的{name}”；无搜索时保留原描述并复用原新增入口。Hook 不读取总数、不维护搜索前数据快照、不补发查询，也不修改接口默认条件或分页。

页面通常直接使用已集成 Hook 的 `CloudEmpty`，无需重复编写描述和按钮条件：

```vue
<CloudEmpty :search="submittedTerms" :search-name="$t('Product.index.660348-15')">
  <EmptyCreateButton />
</CloudEmpty>
```

`EmptyCreateButton` 复用原工具栏入口，可通过已有组件、`createReusableTemplate` 或父级 slot 提供，保留原处理器、权限、禁用、loading 及只读条件。父级持有动作、子级持有空态时，使用 `empty-create` slot 透传。

页面若需要在其他位置读取统一状态，直接调用 Hook：

```ts
import { useEmptyCreateState } from '@jetlinks-web-core/hooks'

const { hasSearch, showEmptyCreate } = useEmptyCreateState(() => submittedTerms.value)
```

`search` 支持条件数组、关键词或布尔值，也支持对应的 Ref / getter；关键词忽略两端空白，条件数组按是否为空判断。只传当前集合已生效的用户搜索，固定业务条件、所属对象与接口默认 `terms` 应由调用方排除。点击搜索才生效的页面传已提交值；即时本地过滤可传当前关键词。

返回只读计算值 `hasSearch` 与 `showEmptyCreate`，后者表示没有搜索，只用于页面已经判定的成功空态。Hook 不接管集合为空、加载或失败的判断，无请求、watch 或需要清理的副作用。

`showEmptyCreate` 仅控制空态内新增，不改变原工具栏入口。传入 Ref 或 getter，避免传 `.value` 的快照导致搜索状态不更新。

生产接入范围与验证见 `runtime-ui/README.md` 的“空状态新增入口”，组件参数见 `src/components/CloudEmpty/README.md`。侧栏中本次新增的按钮、复用模板及显示条件已撤回；原本已有的空态按钮继续保留。

验证入口：在 `jetlinks-web-core/` 执行 `node --test tests/emptyCreateState.test.mjs`，保留 5 项公共检查，覆盖响应式搜索与清空、固定条件隔离、严格类型契约、实际 CloudEmpty 描述 / 插槽切换、中英文插值与复用按钮的处理器、权限、禁用、loading。已移除仅验证侧栏新增切换的业务模板检查；实际执行结果见运行时根 `README.md`。

`useDiagnosticQuery<T>()` 返回 `data`、`state`、`run(loader, allowed, options?)` 和 `clear()`。options 的 isEmpty / errorState 由宿主解释空值与 HTTP 失败状态。每轮调用先清理旧数据，拒绝授权时不调用 loader；loader 接收 AbortSignal。新请求、clear、deactivate 或 scope dispose 后旧响应不落地。宿主负责 activate 后恢复、流订阅与阅读缓存；transport 不支持 signal 时仍保证响应隔离，但不能承诺实际网络取消或服务端诊断停止。

`useRetainedScroll(elementRef, active?)` 绑定一个明确的滚动容器；将容器的 scroll 事件交给返回的 `onScroll`，正文身份改变或权限清理时调用 `reset()`。位置只保存在当前组件内存，通过滚动事件与停用边界保存，普通组件更新不读取布局尺寸。支持 KeepAlive 与 v-show 隐藏，恢复等待有效布局；旧恢复帧与隐藏零值不能覆盖位置。它不访问路由、存储或接口，也不自动扫描其他 DOM；`visible()` 供日志跟随等可见性动作使用。

## 布局、主题与响应式

| 能力 | 入口文件 | 根入口 | 适用场景 |
| --- | --- | --- | --- |
| `useHeaderTheme` | `useHeaderTheme.ts` | 是 | 计算页面头部主题状态 |
| `useResponsiveLayoutDimensions` | `useResponsiveLayoutDimensions.ts` | 是 | 根据容器和主题计算响应式布局尺寸 |
| `useResponsiveAntdToken` | `useResponsiveAntdToken.ts` | 是 | 根据屏幕档位生成响应式 Ant Design token |
| `useUiTicker` | `useUiTicker.ts` | 是 | 受控的 UI 定时刷新；使用时确认暂停和销毁边界 |
| `useElementFlight` | `useElementFlight.ts` | 是 | 在两个调用方提供的 DOM 元素之间播放贝塞尔飞行动画，并在组件卸载时清理动画节点 |

## 使用约束

- Hook 的请求、订阅、watch 和全局状态副作用必须以源码和说明文档为准，不要根据名称猜测生命周期。
- 根入口未导出的 Hook 不得因为存在 `*.ts` 文件就直接改成包根导入；先检查目标项目已有深层导入和版本构建产物。
- 新增公共 Hook 时同步更新本索引，并在文件旁说明返回值契约、主要副作用和清理方式。
