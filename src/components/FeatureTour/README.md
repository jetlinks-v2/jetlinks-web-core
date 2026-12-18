# FeatureTour

按需启动的原位功能导览，复用 Ant Design Vue Tour。宿主提供 `scope` DOM 和 `steps`（`target` 为范围内的 CSS 选择器，`title`、`description` 由宿主国际化）。仅高亮当前已呈现且可用的目标，不打开菜单、切换业务上下文或创建草稿；浮层中的控件可单独提供局部导览。

`FeatureTour` 提供图标入口；已有入口可直接使用 `useFeatureTour(host, steps)`，绑定返回的 `open/current/steps/popupAlign/start/close`。目标须与视口及祖先裁剪区域相交，重复目标优先选择可见项，浮层使用 Tour 的溢出校正。定义或宿主变化时关闭；业务上下文变化而 DOM 复用时由宿主调用 `close()` 或按上下文设置组件 `key`。关闭或卸载会恢复目标祖先的滚动位置和入口焦点，支持 Esc。
