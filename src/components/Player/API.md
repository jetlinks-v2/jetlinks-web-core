<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Player 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-player"></a>
## Player

按协议选择媒体播放器并公开播放控制。画布与仪表盘用 DashBoardCanvas。

- 通用业务组件 · 保留 · [源码和类型](index.vue) · 全局 `Player`
- 类型　`InstanceType<typeof Player>['$props']`
- Props　`options?: Record<string, any>`、`onClick?: (() => void)`、`loading?: boolean`、`onEnded?: ((event?: any) => void)`、`onError?: ((error: any) => void)`、`onPause?: ((event?: any) => void)`、`onPlay?: ((event?: any) => void)`、`lang?: string`、`className?: string`、`url?: string | MediaStream`、`onFullscreen?: (() => void)`、`live?: boolean`、`autoplay?: boolean`、`muted?: boolean`、`poster?: string`、`timeout?: number`、`updateTime?: number`、`volume?: number`、`loop?: boolean`、`protocol?: string`、`crossOriginVideo?: boolean`、`aiOverlay?: boolean | AiOverlayOptions`、`onDestroy?: ((event?: any) => void)`、`onMessage?: ((message: any) => void)`、`onTimeUpdate?: ((time: any) => void)`、`onSnapOutside?: ((base64: any) => void)`、`onSnapInside?: ((base64: any) => void)`、`onCustomButtons?: ((name: any) => void)`、`onCanPlay?: (() => void)`、`onAiOverlay?: ((payload: AiOverlayPayload) => void)`、`onVideoInfo?: ((info: AiOverlayVideoInfo) => void)`
- Emits　—
- Slots　—
- Expose　`play`、`pause`、`paused`、`screenshot`、`setPlaybackRate`、`getCurrentTime`、`getDuration`、`getPlayer`
- 使用注意　视频、流和叠加绘制由播放 hooks 释放，接口由模块提供。涉及存储、DOM/监听。
- 引用　[modules/data-collector-ui/views/data-collect/components/Point/Detail/Alarm/Detail.vue L39](../../../../modules/data-collector-ui/views/data-collect/components/Point/Detail/Alarm/Detail.vue#L39)（模块）

```ts
import { Player } from '@jetlinks-web-core/components'
```

```vue
<Player :url="url" :protocol="protocol" />
```

<a id="ui-mediatool"></a>
## mediaTool

控制视频窗口播放操作。统一播放用 Player。

- 通用业务组件 · 保留 · [源码和类型](mediaTool.vue) · 全局 —
- 类型　`InstanceType<typeof mediaTool>['$props']`
- Props　—
- Emits　`onMouseDown(type: string)`、`onMouseUp(type: string)`
- Slots　`center`
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/jetlinks-media-ui/components/SplitScreenPlayer.vue L39](../../../../modules/jetlinks-media-ui/components/SplitScreenPlayer.vue#L39)（模块）

```ts
import mediaTool from '@jetlinks-web-core/components/Player/mediaTool.vue'
```

```vue
<mediaTool />
```
