# RemoteComponent 使用说明

从 moduleRegistry 加载目标模块已注册组件，并透传 props、事件和插槽。

#### Props

| 参数 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| `remoteName` | 模块名称 | `string` | 必填 |
| `componentName` | 组件名称 | `string` | 必填 |
| `componentProps` | 组件 props | `Record<string, unknown>` | {} |
| `componentEvents` | 组件事件 | `Record<string, Function>` | {} |
| `timeout` | 加载超时毫秒数 | `number` | 10000 |

#### 事件

- 无自定义事件。

#### 用法

~~~vue
<RemoteComponent
  remote-name="visualization-resources"
  component-name="ResourcePreview"
  :component-props="{ id }"
/>
~~~

#### Rules

- remoteName 必须已在 moduleRegistry 注册。
- 组件注册与权限校验由模块负责，页面不要复制加载逻辑。
