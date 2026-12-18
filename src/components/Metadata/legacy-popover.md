# 历史物模型弹层的遮罩与生命周期

通用模型编辑继续使用 `MetadataEditor`、`MetadataSectionEditor`、`MetadataFieldsEditor` 和 `MetadataTypeEditor`。旧设备模块的参数弹层仍通过 `components/Metadata/components/utils.ts` 的 `useMask` 保留兼容，不复制一份业务模块私有遮罩。

`useMask(initialVisible, { visibleChange })` 返回原有 `warpClassNames`、`visible`、`showMask`、`hideMask` 和 `visibleChange`，并提供响应式 `zIndex`。旧消费方继续可用。组合 Ant Popover 的消费方应将 `zIndex` 传给 `overlayStyle`，这样组件重新对齐时仍使用当前嵌套层级。

- 遮罩挂到当前文档的 `body` 或原生全屏根元素，覆盖完整视口。
- 当前弹层位于自己的遮罩之上。嵌套时只显示最上层遮罩，上层关闭后恢复前一层。
- 只修改并恢复 body 的 `overflow` 和需要补偿滚动条时的 `width`。不清空 body 的其它内联样式。
- 关闭、停用和卸载取消延迟创建任务。快速打开后立即关闭不会留下延迟遮罩。
- 每个消费方拥有稳定的 Portal 容器，全屏切换移动该容器，避免重建 Ant Portal 时破坏尚未结束的过渡。
- 弹层内的类型、单位等下拉应挂到当前弹层的容器，保持处于遮罩上方。旧模块的 `Popover/useMetadataPopover.ts` 通过 `TABLE_WRAPPER` 注入该边界。

浏览器回归使用真实 Ant Design Vue、旧物模型 Popover 和类型选择器。执行 `node modules/device-manager-ui/tests/metadataPopover.browser.mjs`，覆盖视口遮罩、真实下拉选择、嵌套关闭、全屏、快速关闭、卸载和宿主 body 样式恢复。测试只启动临时本地夹具，结果与截图写入系统临时目录。

本次修复在修改前的实际断言中复现了遮罩仅覆盖详情内容区的问题。带 `transform` 和 `backdrop-filter` 的祖先改变了原固定定位参照。修复保留弹层确认、取消、字段和权限契约，只调整弹层挂载与资源释放。
