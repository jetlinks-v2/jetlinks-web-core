# ObjectNavigator

对象目录的分页列表和完整授权树，组合 NavigationTree、StreamList 与 ObjectSelectOption。只定位和选择对象，不执行路由、指标或关系操作。

```vue
<ObjectNavigator
  type="device"
  :value="selected"
  @select="selected = $event"
  @resolve="resolveSavedReference"
/>
```

- value 与 select 使用 ObjectReference（type/id/name）；业务类型筛选不能改变真实 type/id。
- 默认沿 relation 分页查询；已有 ObjectPresentation.directory 提供完整授权树时可直接使用。hierarchy 元数据本身不会启动全量读取。
- source 是实例级的原 owner 查询适配：`{mode:'list',query(query,signal)}` 返回 `{data,total? ,hasMore?}`；或复用 `{mode:'tree',load(signal?)}` 返回完整授权树。固定业务范围必须同时应用于分页、搜索与精确 ID 查询。范围改变时提供新的响应式 source。
- list 每次读取 20 条，按内容区滚动补充；total 沿原响应使用，不另查 count。没有 total 的有限数组接口可以报告 hasMore。空页停止加载，失败保留已加载记录并重试原游标。StreamList 负责可见区域与帧缓冲，不把分页请求描述为服务端持续流。
- 完整树只读取一次、搜索本地执行；不是分支懒加载。大目录可使用公共 hook 与既有 AutoTree；关系分支树继续由原 owner 按分支读取，不转换成完整树。
- resolve 报告 pending/ready/unavailable/error/empty；只代表保存引用在当前范围的确认结果。未返回对象不能区分无权、删除等原因；保留原标识。只有 select 是用户选中，恢复不执行业务动作。
- 已加载行可直接确认；页外选择才精确查询。类型、来源与可信请求上下文切换会取消并隔离旧请求，隐藏页暂停读取，卸载释放会话。没有全局目录缓存或逐节点补查。
- actions、after-search 留给宿主收起按钮、全部范围等；row 插槽仅替换行内容，滚动、按钮、选中及键盘仍由 core 管理。

`useObjectNavigator` 可供已有工作区复用会话；`ready()` 等待当前首批读取，`refresh()` 明确重读，`search()` 提交本次关键词，`loadMore()` 只追加下一批。外部搜索可通过 input.search 提供 text/field；已由原来源读取的完整扁平目录可使用原 ObjectHierarchy 解释父字段。ObjectNavigatorContent 是无查询编排的共享呈现，保留宿主已有工具栏。
