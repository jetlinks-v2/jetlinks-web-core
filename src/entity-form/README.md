# 实体表单扩展

公共入口：`@jetlinks-web-core/entity-form`、`@jetlinks-web-core/field-renderers`、`@jetlinks-web-core/entity-extension`。复用 [Form](../components/Form/README.md) 的草稿、校验、确认、取消与差量提交。业务模块贡献字段组和组件，宿主持有授权读取与一次业务保存。

嵌入已有业务分区时可设置 `showActions=false`、`hideSingleSectionTitle=true`，使用公开 `save/restore/saving` 将同一编辑会话的操作置于宿主标题区；只隐藏单一内部标题，多组字段保留标题，校验和保存失败反馈继续由原表单承接。默认行为保持兼容。

## 原对象分类

`ObjectClassifications` 接收原对象 `id`、`writable` 和 `ClassificationSource`。宿主实现 `read(id, signal)` 和 `replace(id, { expected, selected })`，两者返回同一份 `{ multiple, options, selected }`。组件只展示服务端允许维护的候选项，无候选时隐藏。切换对象会丢弃迟到的响应。

宿主在 `beforeChange` 中处理其他表单尚未保存的内容。保存成功后监听 `saved` 并调用实例字段的 `refresh()`，切换对象前检查分类组件的 `beforeLeave()`。字段可见性以服务端重新返回的实例模型为准。

## 按实例显示对象字段

```vue
<ObjectExtensionFields type="space" :id="space.id" :writable="canUpdate" ref="extensions" />
```

从 `@jetlinks-web-core/entity-form` 导入。宿主切换对象前等待 `extensions.beforeLeave()`，变更分类或依赖属性后调用 `refresh()`。只按实例 `providers` 返回的授权属性生成表单。没有字段时不显示空组。主体 `entityEdit` 和属性 `edit` 需指向同一个可用命令且输入路径完全匹配，否则只读。由宿主一次性提交变化的字段，失败保留草稿。基础编辑、地图、树结构和业务档案均有各自的提交入口。

业务注册 `entityFormExtensions` 时，`scope: 'subject'` 只匹配原主体，`scope: 'application'` 只匹配类型应用。省略时沿用已有匹配方式。贡献的 `source.extensionKey` 必须对应服务端返回的组。自定义控件通过 `fieldRenderers` 注册，不能借控件增加属性或授权。需要独立版本或业务流程时走 [objectPages](../components/ObjectPage/README.md)。

类型目录可通过 `metadata.expands.appliesTo` 发现条件，成员额外保留 `sourceAppliesTo` 表示来源范围。二者按交集理解。新建页调用 `availableForForm(metadata, 'create')` 排除尚未由来源确认的对象、字段和动作。实例页只消费授权模型，不在浏览器拼 SQL 或模拟归属查询。条件字段的 `sortable` 为 `false`。旧的无条件字段按原规则展示。

## 模块接入

将以下资源合并到模块现有 register.ts 的一次注册：

```ts
import { defineAsyncComponent } from 'vue'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import type { ModuleResource } from '@jetlinks-web-core/types/module'

const resource = {
  moduleId: 'maintenance',
  fieldRenderers: {
    report: { label: () => '维护说明', valueTypes: ['string'],
      editor: defineAsyncComponent(() => import('./ReportEditor.vue')) },
  },
  entityFormExtensions: {
    organization: { point: 'entity:org:information', contractVersion: 1,
      source: { extensionKey: 'maintenance' }, label: () => '维护信息', order: 10,
      fieldUI: { report: { renderer: 'maintenance/report' } } },
  },
} satisfies ModuleResource
moduleRegistry.register(resource.moduleId, resource)
```

替换用 `{ override: true }`，卸载用 unregister，资源变化共用原注册单例。扩展点是稳定语义名称，与页面路由无关；组织公开常量在 authentication-manager-ui 的 contracts/organization.ts。分组按 order 和资源 ID 排序；重复贡献同一组时保留展示并禁止冲突字段编辑，不按加载顺序覆盖。

贡献只装饰服务端已授权返回的字段，不增加字段或权限。未被贡献声明的动态 schema 自动进入默认扩展区，新增后端字段无需前端枚举。

同一原对象有多份业务资料时，宿主同时传入 `businessTypeId` 与 `context.subject/application`。模块的贡献可用 `businessTypeIds` 限定明确的业务类型；旧贡献省略该条件时保持原实体范围。两份资料即使使用相同的 schemaKey、fieldId，也按各自应用 ID 绑定值、草稿及修订，不因字段同名共享展示配置。

```ts
entityFormExtensions: {
  propertyContact: {
    point: 'entity:space:information', contractVersion: 1,
    businessTypeIds: ['property-project'],
    source: { extensionKey: 'contacts' }, label: () => '物业联系资料',
    fieldUI: { manager: { renderer: 'property/person-reference' } },
  },
}
```

业务模块后端拥有资料定义、字段语义及维护动作，前端模块只贡献布局和 display/editor。组件接收原 PropertyMetadata（含语义、引用、单位等）、精确路径、原对象和资料应用上下文；不按中文字段名推测类型，也不在字段组件发起保存或扩大权限。动态 schema 可显式引用已注册 renderer；没有定制时沿原值类型展示。整页专业工作流沿原 objectPages/objectPresentations 接入，不另建资料组件注册表。

## 编辑器契约

FieldEditorProps 提供 modelValue、context、disabled、readonly。编辑器通过 update:modelValue 更新草稿，通过 validation(message | undefined) 报告错误，不请求保存接口。展示组件接收 value 和同一 context，保留原始 metadata、精确路径与 options。

FieldRendererDefinition 可提供 display、editor、validate、validateOptions。公共边界处理异步加载和异常。显式组件缺失、类型不兼容或配置无效时保留值并停止该字段编辑；未指定时使用默认类型编辑器。原 Form 插槽优先级保留。

## 宿主契约

宿主用 bindEntityProperties(properties, providerId) 绑定获准读取的原 PropertyMetadata，将原实体值、逐绑定 access、point、mode 和 submit(patch) 传给 EntityFormExtensions。默认仅查看，列 insertable/updatable 与明确写授权取交集。混合依附表为 binding 指定实际 operation，不能从空值推断记录不存在。

UI key 包含来源身份；`customFields.online.alarm.limit.high` 对应精确路径 `['customFields', 'online', 'alarm.limit.high']`，最后的点仍属于字段名。不同组同名字段互不覆盖。

更新使用 changes → toPatch，FormRenderer 原 full/patch 模式保持完整快照收集和差量保存；collectChanges() 只收差异。创建使用 Form 的 create 模式，收集并提交全部已授权创建值，包含未修改的初始值，排除只读、隐藏和未输入值，允许无改动创建。EntityFormExtensions.collect() 结束编辑并校验后，按创建或更新返回对应业务输入，失败为 undefined，更新无差异为 `{}`。showActions=false 可让原创建弹窗统一确认，仍使用同一草稿和校验。

切换记录应重置或重新挂载表单；离开、切换和刷新前的未保存修改保护归宿主。刷新获准元数据即可发现在线新增字段。

## 动态定义

entity-extension 导出 ExtensionSchema/ExtensionField、createExtensionSchemaApi、useExtensionSchemaEditor 和 FieldRendererSelect。hook 注入 API 与文案函数，保留原 schema 草稿及 expected-version CAS，本体模块沿薄适配使用。

提示持久化为 `field.expands.ui = { renderer: 'moduleId/localKey', options: {} }`，只存 ID 与 JSON 配置。组贡献的 fieldUI 优先于元数据提示。字段定义完成时校验组件类型和配置；后端独立执行定义、授权和数据校验，注册组件不授予 schema 权限。

生产宿主：工作区 `runtime-ui/modules/authentication-manager-ui/views/system/Department/information/`；双模块贡献：`tests/fixtures/entityFormModules.ts`；真实服务运行方式：工作区 `runtime/test-service/README.md`。独立服务模拟身份不代替生产授权验收。
