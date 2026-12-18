# 对象业务整页

编辑宿主只承载与当前对象一起维护的业务信息：动态字段和模块自有表单。统计概览、运行状态、告警等查询内容走普通 objectPages，不声明 businessProfile，也不注册 QueryObjectBusinessProfiles。只读权限不会改变业务资料的归属；不能通过 readonly、缺少 record/typeBinding 或有无保存按钮推断内容用途。设施概览样本使用独立普通对象页面，编辑预览只加载真实维护扩展。

模块通过已有 `moduleRegistry.register(moduleId, { objectPages: { 'facilities.operations': definition } })` 注册整页，页面稳定 ID 是资源 key。使用方只依赖 `@jetlinks-web-core/components/ObjectPage`；本体资源配置保存 `kind: 'module'`、`pageRef`、`parameters`，不保存组件、URL、实例数据或代码。

`ObjectPageDefinition` 提供国际化 name/description、可选 icon、objectTypes/businessTypes 选择提示及 component。异步页面使用 Vue `defineAsyncComponent`。`settings` 可选，接收 `modelValue/context/disabled`，在原位编辑确认后发出 `update:modelValue` 更新宿主草稿，不自行保存。参数不得包含密钥；业务校验与授权继续归 owner。

`default: true` 可声明未配置对象的业务默认页。宿主仅在没有公共默认页、没有个人页面选择，且用户未明确选择“系统默认”时采用唯一适用声明；同一上下文多个匹配声明时回退通用页面，不能按模块加载顺序选择。`defaultObjectPage()`只负责这个唯一匹配判定，业务模块不应借此覆盖宿主布局或保存页面。

`ObjectPageHost` 传递原对象 `object`、可选 `businessTypeId`、parameters、active、preview、refreshKey，转发 open 导航。预览禁止动作和业务写入，owner 必须按 preview 禁用执行入口；active=false 时暂停后台观察，卸载时释放订阅。refreshKey 仅请求重读，不执行动作。页面可 expose `beforeLeave()` 阻止丢失草稿，宿主在切页和切对象前调用。缺失、不适用和加载失败保留配置引用；冲突页面停止解析，不依赖注册顺序。前端选择提示不授予权限。

整页可复用公开值组件和对象运行时；业务数据读取、计算、授权与操作仍由业务 owner 负责。指标等能力模块也可通过 `objectPresentations` 贡献成员展示、操作 editor、查询配置和分区。消费者不导入能力模块私有组件，也不在本体内按 provider 名称写分支。

页面可在同一 `objectPages` 定义中声明可选 `headerItems`。`navigation` 提供稳定局部 id、模块 i18n label 和从 `ObjectPageProps` 取得完整 `ObjectReference` 的 target；无目标不显示，点击仅沿 `open` 转发。`operation` 提供原 `ObjectMemberSelection`，标签、输入和 query/action 分类从原实例元数据取得。查询复用 ObjectDataExplorer，修改复用 ObjectActions/ObjectOperationDialog 和原 capability runtime；不接受另一份 schema、权限名或 execute 回调。runtime 保留起点对象上下文，按原 binding 解析目标；parameters 包含页面 parameters 及原 object/profile 上下文，可使用现有 ParameterBinding。局部 id 冲突的入口均不显示；preview 和 inactive 禁止触发。缺少元数据时提示重试，不按字段名推测动作。未声明的页面保持原行为。

ObjectPageHost 默认呈现标题入口；业务分区通过 `showHeaderItems=false` 将相同入口放入 ContentPanel 的标题区，使用宿主 expose 的 context/headerItems 保持原匹配、刷新和可用性。标题区组织导航、领域操作和现有 dirty 时的保存/取消，正文只绘制业务内容。

ObjectBusinessProfiles 默认 `appearance="card"` 保留独立分区；已由详情宿主提供共同表面时，可使用 `appearance="sections"`，按连续分区和组间分割线呈现，避免重复套卡片。真实对象名称/摘要由详情宿主通过 DetailHeader 提供，业务分区标题采用较低字体层级；公共层不指定哪个业务模块更重要。

`ObjectBusinessProfiles` 消费中立 `/relation/objects/{type}/{id}/profiles` 投影，按获准资料展示独立分区；后台公共对象命令合并类型应用默认来源和已注册对象能力的资料查询。分类不会产生资料分区。它复用 entityFormExtensions 与 fieldRenderers，不拥有另一套 schema、注册表或持久化。字段 UI 可按 businessTypeId 贡献，原对象、应用身份、字段修订及授权上下文传到现有表单。

公开 refresh 会重读目录，并通过已有 ObjectPageHost.refreshKey 请求无草稿的业务页面重读自身内容；模块应响应 refreshKey，刷新不执行写动作。业务页面的 open 事件沿资料分区和根宿主转发，调用方按原对象引用决定导航。

每份资料的稀疏补丁通过原 owner 的修订比较保存；保存 A 保留未变化 B 的表单实例和录入草稿。刷新收敛已撤权资料，不将授权失败当空成功。宿主在切对象、切分区和离开前等待 `beforeLeave()` 的异步结果，返回 false 时停止动作；浏览器关闭保护由组件维护。独立 HTTP 验证可注入 `ObjectBusinessProfileSource` 传输适配，业务保存规则仍由真实服务执行。

整份资料也沿已有 `objectPages` 贡献：定义中显式设置 `businessProfile: { providerId: '业务来源', profileKeys: ['稳定资料标识'] }`，可再限制 objectTypes；类型应用页面仍可附加 businessTypes 约束。资料实例 ID 和标题不用于页面匹配。普通工作台不自动挂入资料区。匹配唯一页面后沿 ObjectPageHost 装载；多个匹配不按顺序覆盖，缺失/加载失败保留引用；只有带 typeBinding 的资料提供通用字段入口，独立档案显示缺页提示。迟到注册不会替换已有草稿；模块草稿发生页面冲突时保留内容并拒绝提交，取消后重新解析当前注册结果。

业务视图页通过 `ObjectPageProps.profile` 接收 `{ profile, save? }`。profileKey 标识来源内的视图定义，不是对象类型或本体语义标识；可选 record 引用原业务对象，不要求是档案，也不隐含导航或 CRUD 授权。record 与 typeBinding 均为可选，不据此扩大编辑宿主的内容范围。类型应用专属内容位于可选 typeBinding，只有它提供 save(patch)；独立业务对象自行调用原业务动作。save 返回已提交回执，模块沿原表单提交结果接纳服务端规范化值作为新基线；使用元数据表单时通过原绑定转换不透明 UI key。模块发出 `dirty-change`，可 expose `save/restore/saving` 让宿主在统一分区标题旁显示局部操作；复杂业务动作仍由模块按实际 owner 授权。`beforeLeave` 可阻止离开；未保存提示由宿主管理，避免模块重复提示。模块内容不重复绘制分区业务标题。

默认资料分区使用 ContentPanel；无修改时不显示保存/取消，单一内部表单标题隐藏，多组字段保留分组。没有字段或模块内容的有效类型应用不生成空正文；现实类别按已应用修订的 classificationScheme 判定，旧定义不根据名称或字段反推用途。`applications` 插槽接收获准资料投影，完整分类/应用摘要由宿主调用原类型应用查询。默认传输适配只处理类型应用字段：将现有表单草稿转为 `expectedRevision + changes`，接纳 owner 已提交的 `{ revision, values }`，再映射回同一表单会话；不向请求传 extensions。其他专业聚合沿模块的原来源/动作及已有 ObjectPages 接入，不强制写入类型绑定。后续读取失败单独提示刷新失败，不让成功保存进入重提交流程。

资料字段使用 `fieldLayout="inline"` 保持标题和值同行及一致字号/行高，窄容器自动上下排列。模块整页可复用同一表单公开能力；分区标题保留操作所需高度，进入编辑不挤动字段。参考依据：[OpenUI5 ObjectPageSection](https://github.com/SAP/openui5/blob/master/src/sap.uxap/src/sap/uxap/ObjectPageSection.js)、[Ant Design Descriptions](https://github.com/ant-design/ant-design/blob/master/components/descriptions/index.en-US.md)、[JSON Forms renderers](https://jsonforms.io/docs/tutorial/custom-renderers/)、[Backstage extensions](https://backstage.io/docs/frontend-system/architecture/extensions/)。只采用层级、阅读布局与扩展边界，具体交互沿平台组件。
