<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# FullCalendar 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-fullcalendar"></a>
## FullCalendar

维护带标签的日历和周期批量操作。只选日期用 a-date-picker。

- 通用业务组件 · 拆分 · [源码和类型](index.vue) · 全局 `FullCalendar`
- 类型　`InstanceType<typeof FullCalendar>['$props']`
- Props　`selectable?: string | boolean`、`preview?: boolean`
- Emits　`selectDate(range: { start: string; end: string; days: number; })`、`resetRapid()`
- Slots　—
- Expose　`refresh`、`rapidAction`、`reselection`
- 使用注意　读取系统标签颜色，保存空日清除原标签，preview 仅预览。涉及请求/订阅、路由、共享状态、DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/system/Calendar/CalendarRight/index.vue L23](../../../../modules/authentication-manager-ui/views/system/Calendar/CalendarRight/index.vue#L23)（模块）

```ts
import { FullCalendar } from '@jetlinks-web-core/components'
```

```vue
<FullCalendar preview />
```
