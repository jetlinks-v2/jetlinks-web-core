# 对象业务整页

模块通过已有 `moduleRegistry.register(moduleId, { objectPages: { 'facilities.operations': definition } })` 注册整页，页面稳定 ID 是资源 key。使用方只依赖 `@jetlinks-web-core/components/ObjectPage`；本体资源配置保存 `kind: 'module'`、`pageRef`、`parameters`，不保存组件、URL、实例数据或代码。

`ObjectPageDefinition` 提供国际化 name/description、可选 icon、objectTypes/businessTypes 选择提示及 component。异步页面使用 Vue `defineAsyncComponent`。`settings` 可选，接收 `modelValue/context/disabled`，在原位编辑确认后发出 `update:modelValue` 更新宿主草稿，不自行保存。参数不得包含密钥；业务校验与授权继续归 owner。

`default: true` 可声明未配置对象的业务默认页。宿主仅在没有公共默认页、没有个人页面选择，且用户未明确选择“系统默认”时采用唯一适用声明；同一上下文多个匹配声明时回退通用页面，不能按模块加载顺序选择。`defaultObjectPage()`只负责这个唯一匹配判定，业务模块不应借此覆盖宿主布局或保存页面。

`ObjectPageHost` 传递原对象 `object`、可选 `businessTypeId`、parameters、active、preview、refreshKey，转发 open 导航。预览禁止动作和业务写入，owner 必须按 preview 禁用执行入口；active=false 时暂停后台观察，卸载时释放订阅。refreshKey 仅请求重读，不执行动作。页面可 expose `beforeLeave()` 阻止丢失草稿，宿主在切页和切对象前调用。缺失、不适用和加载失败保留配置引用；冲突页面停止解析，不依赖注册顺序。前端选择提示不授予权限。

整页可复用公开值组件和对象运行时；业务数据读取、计算、授权与操作仍由业务 owner 负责。指标等能力模块也可通过 `objectPresentations` 贡献成员展示、操作 editor、查询配置和分区。消费者不导入能力模块私有组件，也不在本体内按 provider 名称写分支。
