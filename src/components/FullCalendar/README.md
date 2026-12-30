# FullCalendar 使用说明

系统日历组件，按月加载事件并支持选择日期或快速重置。

#### Props

| 参数 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| `selectable` | 是否允许选择 | `boolean \| string` | false |
| `preview` | 预览模式 | `boolean` | false |

#### 事件

| 事件 | 说明 | 回调参数 |
| --- | --- | --- |
| `selectDate` | 选择日期或日期范围 | `(value)` |
| `resetRapid` | 重置快速选择 | `()` |

#### 用法

~~~vue
<FullCalendar selectable @select-date="onSelectDate" />
~~~

#### Rules

- `/system/ps/calendar` 的“确认”按钮使用既有 `system/Calendar:add`（新增）权限，由 `j-permission-button` 在无权限时置灰并阻止点击；保留 `selectable` 禁用条件及原保存事件，不新增菜单权限或修改接口。
- 事件数据来自系统日历接口，页面不直接修改内部缓存。
- 首次加载显示工具栏和七列网格骨架。切换到未加载的月份时保留工具栏，网格显示骨架。加载失败时可重试当前月份，切月前发出的请求不会覆盖当前视图。
- preview=true 时隐藏编辑动作，只用于查看。

日期窗口和取消清理见 [useCalendarEvents](useCalendarEvents.ts)。快速作用以左闭右开日期范围计算，每日最多 5 个标签。保存时会显式提交已清空的日期。
