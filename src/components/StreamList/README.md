# StreamList 与流式加载

`StreamList` 组合现有 `VirtualScroll` 和统一的加载、空态、失败重试、追加反馈；业务通过插槽展示内容，组件不发请求。`useStreamList` 管理有限批次，`useVisibleSubscription` 管理按需持续订阅；业务负责加载函数、记录键、游标和结果解释。

有限批次加载函数接收查询、已提交游标和 AbortSignal，返回 Observable 或 Promise。每个交付块包含 `items`、`hasMore`、可选 `cursor`，流最后一块决定下一游标，仅在成功完成后提交。追加失败保留已显示记录，重试原游标；重复记录按键去重。查询或安全上下文改变时清空旧结果并取消请求。两个 hook 都在隐藏、停用或卸载时取消所属任务。

持续订阅使用稳定的需求键决定范围，需求变化立即取消旧流，默认停稳 200ms 后开始新流。节点归并、修订、生效和断流语义由业务解释，不能按有限列表的完成规则处理。

两类数据通过有界的按帧交付聚合连续微任务，完整保留记录和先后顺序。缓冲满时提前交付，不无限排队；错误或完成前先交付剩余数据，取消则清空未交付记录。滚动仍由 VirtualScroll 逐帧跟随，不等待请求防抖。

NDJSON 列表和 Promise 分批查询使用同一有限批次契约，可见运行态使用持续订阅契约。树形本地搜索、选中 ID 的独立授权确认和业务 API 由调用方保留。列表填充与错误反馈使用 StreamList 的公开入口，不逐页增加滚动定时器。

## 接入契约

从 `@jetlinks-web-core/hooks` 导入 `useStreamList` / `useVisibleSubscription`，从 `@jetlinks-web-core/components` 导入 `StreamList`。也支持各自公开目录入口，组件同时由 core 安装器注册。

`useStreamList({ query, key, load, context })` 返回 `items / loading / error / hasMore / enabled / query` 与 `refresh / loadMore / cancel`。`load` 返回 `ObservableInput<StreamListChunk<T, Cursor>>`，普通 Promise 与逐块 Observable 使用相同契约；`context` 是包含项目、登录或权限作用域的稳定身份，变化时取消并重新读取。首次加载由宿主显式调用 `refresh`。方法在完成、失败或取消后结束 Promise，失败原因保留在 `error`，不产生无人处理的拒绝。

`useVisibleSubscription({ key, source, reset, next, error, complete })` 根据稳定需求键订阅；无需求时返回 `undefined` 键。`reset(enabled)` 供业务清理旧作用域或初始化局部骨架；`next` 接收完整、有序的一批记录。默认防抖 200ms，返回 `pending / enabled / refresh / cancel`。错误和完成前会交付剩余记录，业务分别解释错误、正常完成或持续流中断。

`StreamList` 接收 `data / loading / error / hasMore / itemHeight`，提供 `renderItem / initial / empty / error` 插槽以及 `loadMore / retry / rangeChange` 事件；`scrollTo / getScrollTop` 沿用虚拟列表的公开定位契约。属性和可访问名称转交实际滚动视口。追加反馈位于滚动内容末尾，初始骨架和空态可由业务插槽替换。视口不足时自动补批；未增加行数则停止自动追读并保留手动入口，避免空响应或重复批次形成循环。

每行提供稳定的 `id` 或 `key`，并沿用 VirtualScroll 的固定 `itemHeight`。卡片网格先由业务按列组成固定高度的行；任意高度内容不直接套用该布局。
