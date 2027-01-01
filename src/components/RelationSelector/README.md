# RelationSelector

单列逐级选择“从某对象沿关系找到另一个对象”的描述。指定目标类型时，选到目标类型即提交，选择中间类型则原位进入下一层。未限定类型时，点击关系逐层浏览，点“直接使用”选定当前层，到达最大层数时点击末层关系即选定。返回仅浏览，关闭保留原配置。正反向名称来自基础关系目录，组件不依赖本体或其他业务 UI 模块。

放入已有的字段或动作浮层时可使用 `embedded`。组件直接显示目录与面包屑，宿主负责浮层开关。点击“选用此目标”才选中当前层。若起点是运行时变量，设置 `options.navigation.preview = false`，仅按授权目录查找可达路径。真实目标在运行时解析，不用变量标识查询实例。

```vue
<RelationSelector v-model:value="value" :options="{
  origins: [{ key: 'input', label: '当前对象', root: {
    objectType: sourceType, objectSource: { source: 'upper', upperKey: 'input.objectId' }
  } }],
  targetTypes: expectedTypes,
}" />
```

- `value`：既有 `VariableObjectSpec`；固定起点可直接使用 `objectId`。`related.next` 支持多层，反向保存在本段 `options.reverse`。
- `options.origins`：由调用方声明的起点。相同类型的不同变量分别使用不同 key，按真实根身份回显。
- `options.targetTypes`：允许的终点类型；省略允许任意类型，空数组不允许提交终点。零跳与同类型重复均可表达。
- 在句中选择时可传 `inline` 收起边框和清空按钮，传 `defaultOpen` 在挂载时展开。可用 `footer` 插槽补充切换起点等入口。普通表单的选择与清空行为保持不变。
- `options.navigation: { members }` 可选。传入当前身份有权读取的 `ObjectMember[]` 和 `targetTypes` 后，选择器按目标查找关系路径，也可在末尾接唯一的默认引用。总计最多四步。固定起点按授权结果预览，多结果会提示，仍由用户明确选择。变量起点在执行时校验。个别目标目录或路径的预览失败时，仅保留已验证的其他路径，并提示可逐步选择。
- `@jetlinks-web-core/object-capability/references` 导出 `defaultNavigationReference(sourceType, targetType, members)`。只有恰好一个匹配的引用声明 `metadata.expands.reference.defaultNavigation === true` 时返回成员。缺少声明或有多个默认时保留逐步选择。已有路径继续按原 `options.reference.providerId` 和 `property` 回显。
- `disabled` / `readonly`：不可修改，不打开浮层。
- `readonly` 可提供 `display` 插槽，接收 `text/labels/invalid/failed`，用于宿主的阅读或复合编辑入口；关系名称仍由本组件解析，不渲染默认按钮，也不打开关系编辑浮层。
- 事件：`update:value`、`change`；清空输出 `undefined`。不会在未完成路径时发出更新。
- 多跳：选到合法终点自动完成；重开后可从底部“继续查找”进入更多层。面包屑支持回到前面换选，搜索仅筛选当前层。
- 选取不修改关系，不绑定对象，不发送通知，不将样例 ID、显示名称或图标混入协议。
- 目录请求走平台请求上下文，缓存限于组件实例并在语言变化时清空；权限与实例查询仍由数据提供方负责。

开发验证页：`/#/relation-selector/lab`，要求登录，仅开发环境注册。可搜索真实样例对象，查询当前路径结果并查看配置；预览至多 20 条，额外一条用于识别截断，无总数和无限分页承诺。

方案与阶段验证见 [关系对象选择器设计](../../../docs/关系对象选择器设计.md)。

### 预览与执行

选择器只提交起点和关系描述。需要受控预览时，在已知真实起点后使用 `objectCapabilitiesApi(context).resolve(spec, signal, 2)`。仅在 `limited=false` 且返回一个对象时按该实例读取动作。以触发变量为起点时保存变量和路径，不保存预览实例。实际执行仍在服务端解析和授权。

使用有界对象选择时传入 `maxSteps: OBJECT_SELECTION_MAX_STEPS`，与服务端 `ObjectSelectionSpec` 的四跳限制保持一致。通过 `selectionTargetType(related)` 校验已保存的有向路径并取得终点类型。无效或超限的路径返回 `undefined`，调用方应保留原值并阻止提交。其他关系编辑场景可省略 `maxSteps`。
