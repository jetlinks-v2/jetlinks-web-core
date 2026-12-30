# CardGridSkeleton

卡片网格列表的加载占位骨架。复用 Ant `SkeletonImage` 与 `Skeleton` 动画及宿主设计变量，按自身容器宽度与 `JProTable` 同源断点（`≤992px` / `≤1440px` / `≤1600px` / `>1600px`）自动对齐列数。

- `count` 默认 `8`，`mediaHeight` 默认 `150`（支持像素数字或 CSS 长度），`paragraphRows` 默认 `1`，`active` 默认 `true`。
- `gridColumns` 对齐 `JProTable` 的 `gridColumns` 写法（不足 4 项按末项补齐，默认 `[2, 3, 4, 4]`）；传入 `columns` 时锁定固定列数；传入 `wideColumns` 时仅在容器宽度 `≥120rem` 时启用超宽屏列数。
- `overlay` 默认 `false`。设为 `true` 时使用 `position: absolute; inset: 0` 覆盖在常驻 `JProTable` 上，调用方外层容器须提供 `position: relative` 与确定高度或 `min-height`，避免列表为空且隐藏空态时容器塌陷。
- 组件对辅助阅读隐藏，调用方需为外层列表容器提供 `aria-busy`。

```vue
<CardGridSkeleton v-if="loading" overlay :grid-columns="[2, 3, 4, 4]" :wide-columns="5" />
```

通过 `@jetlinks-web-core/components/CardGridSkeleton` 默认导入。
