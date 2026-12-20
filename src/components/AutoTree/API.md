<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# AutoTree 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-autotree"></a>
## AutoTree

继承 Ant Tree 的节点、事件与实例能力，适配容器高度。带关键字和节点菜单的侧栏用 NavigationTree。

- 基础组件 · 保留 · [源码和类型](index.vue) · 全局 `AutoTree`
- 类型　`InstanceType<typeof AutoTree>['$props']`
- Props　`multiple?: boolean`、`disabled?: boolean`、`showLine?: boolean | { showLeafIcon: boolean; }`、`autoExpandParent?: boolean`、`checkStrictly?: boolean`、`checkable?: boolean`、`defaultExpandAll?: boolean`、`defaultExpandParent?: boolean`、`defaultExpandedKeys?: Key[]`、`expandedKeys?: Key[]`、`checkedKeys?: Key[] | { checked: Key[]; halfChecked: Key[]; }`、`defaultCheckedKeys?: Key[]`、`selectedKeys?: Key[]`、`defaultSelectedKeys?: Key[]`、`selectable?: boolean`、`loadedKeys?: Key[]`、`draggable?: boolean`、`showIcon?: boolean`、`icon?: ((nodeProps: AntdTreeNodeAttribute) => any)`、`replaceFields?: FieldNames`、`blockNode?: boolean`、`onUpdate:selectedKeys?: ((keys: Key[]) => void)`、`onUpdate:checkedKeys?: ((keys: Key[]) => void)`、`onUpdate:expandedKeys?: ((keys: Key[]) => void)`、`focusable?: boolean`、`virtual?: boolean`、`children?: any`、`switcherIcon?: any`、`prefixCls?: string`、`openAnimation?: any`、`onDoubleclick?: NodeMouseEventHandler`、`activeKey?: Key`、`tabindex?: number`、`treeData?: DataNode[]`、`fieldNames?: FieldNames`、`expandAction?: ExpandAction`、`allowDrop?: AllowDrop<DataNode>`、`dropIndicatorRender?: ((props: { dropPosition: 0 | 1 | -1; dropLevelOffset: number; indent: number; prefixCls: string; direction: Direction; }) => any)`、`onFocus?: ((e: FocusEvent) => void)`、`onBlur?: ((e: FocusEvent) => void)`、`onKeydown?: EventHandler`、`onContextmenu?: EventHandler`、`onClick?: NodeMouseEventHandler`、`onDblclick?: NodeMouseEventHandler`、`onScroll?: EventHandler`、`onExpand?: ((expandedKeys: Key[], info: { node: EventDataNode; expanded: boolean; nativeEvent: MouseEvent; }) => void)`、`onCheck?: ((checked: Key[] | { checked: Key[]; halfChecked: Key[]; }, info: CheckInfo) => void)`、`onSelect?: ((selectedKeys: Key[], info: { event: "select"; selected: boolean; node: EventDataNode; selectedNodes: DataNode[]; nativeEvent: MouseEvent; }) => void)`、`onLoad?: ((loadedKeys: Key[], info: { event: "load"; node: EventDataNode; }) => void)`、`loadData?: ((treeNode: EventDataNode) => Promise<any>)`、`onMouseenter?: ((info: NodeMouseEventParams) => void)`、`onMouseleave?: ((info: NodeMouseEventParams) => void)`、`onRightClick?: ((info: { event: MouseEvent; node: EventDataNode; }) => void)`、`onDragstart?: ((info: NodeDragEventParams) => void)`、`onDragenter?: ((info: NodeDragEventParams & { expandedKeys: Key[]; }) => void)`、`onDragover?: ((info: NodeDragEventParams) => void)`、`onDragleave?: ((info: NodeDragEventParams) => void)`、`onDragend?: ((info: NodeDragEventParams) => void)`、`onDrop?: ((info: NodeDragEventParams & { dragNode: EventDataNode; dragNodesKeys: Key[]; dropPosition: number; dropToGap: boolean; }) => void)`、`onActiveChange?: ((key: Key) => void)`、`filterTreeNode?: ((treeNode: EventDataNode) => boolean)`、`motion?: any`、`height?: number`、`itemHeight?: number`、`direction?: Direction`、`rootClassName?: string`、`rootStyle?: CSSProperties`、`density?: "default" | "compact"`
- Emits　—
- Slots　`icon`、`title`、`switcherIcon`、`titleRender`、`default`、`leafIcon`、`Ant Tree 透传槽`
- Expose　透传 Ant Tree 实例，包括 scrollTo
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/authentication-manager-ui/views/system/DocumentManagement/index.vue L11](../../../../modules/authentication-manager-ui/views/system/DocumentManagement/index.vue#L11)（模块）

```ts
import { AutoTree } from '@jetlinks-web-core/components'
```

```vue
<AutoTree :tree-data="nodes" @select="select" />
```
