# 对象业务整页

模块通过已有 `moduleRegistry.register(moduleId, { objectPages: { 'facilities.operations': definition } })` 注册整页，页面稳定 ID 是资源 key。使用方只依赖 `@jetlinks-web-core/components/ObjectPage`；本体资源配置保存 `kind: 'module'`、`pageRef`、`parameters`，不保存组件、URL、实例数据或代码。

`ObjectPageDefinition` 提供国际化 name/description、可选 icon、objectTypes/businessTypes 选择提示及 component。异步页面使用 Vue `defineAsyncComponent`。`settings` 可选，接收 `modelValue/context/disabled`，在原位编辑确认后发出 `update:modelValue` 更新宿主草稿，不自行保存。参数不得包含密钥；业务校验与授权继续归 owner。

`ObjectPageHost` 传递原对象 `object`、可选 `businessTypeId`、parameters、active、preview、refreshKey，转发 open 导航。预览禁止动作和业务写入，owner 必须按 preview 禁用执行入口；active=false 时暂停后台观察，卸载时释放订阅。refreshKey 仅请求重读，不执行动作。页面可 expose `beforeLeave()` 阻止丢失草稿，宿主在切页和切对象前调用。缺失、不适用和加载失败保留配置引用；冲突页面停止解析，不依赖注册顺序。前端选择提示不授予权限。

整页组合统一 `ObjectMemberValue/ObjectContentGroup/ObjectOperationDialog/ObjectOverview` 与对象 runtime；指标等能力模块通过 `objectPresentations` 贡献成员展示、操作 editor、查询配置和分区。消费者不导入能力模块私有组件，也不在本体内按 provider 名称写分支。业务模型与运行授权仍由原 relation/things/业务来源负责。

`ObjectBusinessProfiles` 消费中立 `/relation/objects/{type}/{id}/profiles` 投影，按实际有效应用展示独立资料分区；后台沿原命令路由访问类型/资料 owner。它复用 entityFormExtensions 与 fieldRenderers，不拥有另一套 schema、注册表或持久化。字段 UI 可按 businessTypeId 贡献，原对象、应用身份、字段修订及授权上下文传到现有表单。

每份资料的稀疏补丁通过原 owner 的修订比较保存；保存 A 保留未变化 B 的表单实例和录入草稿。刷新收敛已撤权资料，不将授权失败当空成功。宿主在切对象、切分区和离开前等待 `beforeLeave()` 的异步结果，返回 false 时停止动作；浏览器关闭保护由组件维护。独立 HTTP 验证可注入 `ObjectBusinessProfileSource` 传输适配，业务保存规则仍由真实服务执行。

整份资料也沿已有 `objectPages` 贡献：定义中显式设置 `businessProfile: true` 和 `businessTypes: ['实际资料类型']`，可再限制 objectTypes。普通工作台不自动挂入资料区。匹配唯一页面后沿 ObjectPageHost 装载；多个匹配不按顺序覆盖，缺失/加载失败保留引用并提供通用字段入口。迟到注册不会替换已有草稿；模块草稿发生页面冲突时保留内容并拒绝提交，取消后重新解析当前注册结果。

资料页通过 `ObjectPageProps.profile` 接收 `{ profile, save(patch) }`，包含获准字段、值、应用身份和修订。save 返回已提交回执，模块沿原表单提交结果接纳服务端规范化值作为新基线；使用元数据表单时通过原绑定转换不透明 UI key。模块发出 `dirty-change`，可 expose `save/restore/saving` 让宿主在统一分区标题旁显示局部操作；复杂业务动作仍由模块按实际 owner 授权。`beforeLeave` 可阻止离开；资料未保存提示由宿主管理，避免模块重复提示。模块内容不重复绘制分区业务标题。

默认资料分区使用 ContentPanel；无修改时不显示保存/取消，单一内部表单标题隐藏，多组字段保留分组。没有字段或模块内容的有效应用不生成空正文；这不据此判定现实类别，应用/类别摘要由宿主使用正式类型语义呈现。`applications` 插槽可读取全部获准应用。默认传输适配只处理类型应用字段：将现有表单草稿转为 `expectedRevision + changes`，接纳 owner 已提交的 `{ revision, values }`，再映射回同一表单会话；不向请求传 extensions。其他专业聚合沿模块的原来源/动作及已有 ObjectPages 接入，不强制写入类型绑定。后续读取失败单独提示刷新失败，不让成功保存进入重提交流程。

资料字段使用 `fieldLayout="inline"` 保持标题和值同行及一致字号/行高，窄容器自动上下排列。模块整页可复用同一表单公开能力；分区标题保留操作所需高度，进入编辑不挤动字段。参考依据：[OpenUI5 ObjectPageSection](https://github.com/SAP/openui5/blob/master/src/sap.uxap/src/sap/uxap/ObjectPageSection.js)、[Ant Design Descriptions](https://github.com/ant-design/ant-design/blob/master/components/descriptions/index.en-US.md)、[JSON Forms renderers](https://jsonforms.io/docs/tutorial/custom-renderers/)、[Backstage extensions](https://backstage.io/docs/frontend-system/architecture/extensions/)。只采用层级、阅读布局与扩展边界，具体交互沿平台组件。
