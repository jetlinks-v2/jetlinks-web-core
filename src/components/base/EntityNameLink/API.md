# base/EntityNameLink 调用契约

[按场景选型](../../README.md) · [标准页面规范](../../../../docs/design/标准页面规范.md)

## EntityNameLink

用于表格首列身份名称、卡片标题等可点击下钻的实体主名称：悬停/聚焦时**字体颜色保持正文墨色不变**，底部沿文案真实宽度（含省略截断后的可见宽度）自左向右平滑展开一条等宽下划线。

- 基础组件 · 保留 · [源码和类型](EntityNameLink.vue) · 全局 `JEntityNameLink`
- 类型　`EntityNameLinkProps`
- Props
  - `text?: string` — 主名称文案（未传默认插槽时展示）
  - `tooltip?: boolean | string | Partial<TooltipProps>` — 默认 `true`（仅截断时自动提示）；传字符串或 Tooltip 配置时按指定内容提示；传 `false` 关闭
  - `clickable?: boolean` — 默认 `true`；`false` 时退化为普通非交互文本
  - `disabled?: boolean` — 默认 `false`
  - `href?: string`、`target?: string`、`rel?: string` — 提供 `href` 时渲染原生 `<a>`，否则渲染 `<button type="button">`
  - `underlineOn?: 'self' | 'group'` — 默认 `'self'`（仅悬停/聚焦名称自身展开下划线）；`'group'` 允许所在行或 `.jl-entity-name-link-group` 悬停时联动展开
  - `weight?: number | string` — 可选字重覆盖，默认 `500`
- Emits　`click(event: MouseEvent)`
- Slots　`default`、`tooltip`
- 使用注意　不内置路由或业务请求；普通蓝色操作/重试链接仍使用 `a-button type="link"`。

```ts
import { EntityNameLink } from '@jetlinks-web-core/components'
```

```vue
<EntityNameLink
  :text="record.name"
  :tooltip="record.name"
  @click="openDetail(record)"
/>
```
