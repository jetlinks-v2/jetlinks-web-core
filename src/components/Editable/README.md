# Editable 使用说明

`InputEditable` 的文字和多行输入继承宿主字体、字号及行高。宿主可用 `textStyle` 的 `--input-editable-height` 指定紧凑槽位；文本域填满实际槽位，不受 Ant Design 默认最小高度反向撑高。多行内容继续按阅读段落增高至既有上限后内部滚动，读写两态的行数与字体保持一致。

`InputEditable` 和 `I18nTextEditable` 通过 `dirty-change(boolean)` 向整体保存的宿主报告未确认输入；仅打开编辑器或翻译面板不算修改。公开的 `commit(): Promise<boolean>` 确认当前输入，不依赖失焦，也不主动抢焦点；返回 `false` 表示校验失败或仍在提交，宿主应保留当前编辑器并停止整组保存。多语言组件会连同打开的翻译草稿一起校验和确认，保留其他语言及字段；`edit()` 可激活名称。接口不增加后端写入，持久化仍遵循原有 `save` 回调或宿主整体提交。

轻量字段编辑器，按 type 切换输入框、数字框、选择器、日期和时间范围。详情模式的选择器激活后直接展开候选；显式 `componentProps.open/defaultOpen: false` 仍可只激活输入，连续表单模式不会自动展开。展开不确认或保存当前值。

#### Props

| 参数 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| `value` | 字段值 | `unknown` | - |
| `type` | 编辑控件类型 | `string \| number \| select \| date \| time \| dateRange \| timeRange` | string |
| `componentProps` | 透传底层控件 props | `object` | {} |

#### 事件

| 事件 | 说明 | 回调参数 |
| --- | --- | --- |
| `update:value` | 值变化 | `(value)` |
| `change` | 值提交 | `(value)` |

#### 方法

组件实例的 `edit(): Promise<void>` 进入编辑并聚焦控件，适用于新增后立即输入；禁用时不生效，聚焦保留容器滚动位置。

#### 用法

~~~vue
<Editable v-model:value="name" type="string" />
<Editable v-model:value="state" type="select" :component-props="{ options }" />
~~~

#### Rules

- 单行文字 / 数字在 Enter 或焦点离开整个字段时提交；输入法确认不提交，Esc 取消。
- 单选 / 日期 / 时间及范围由底层控件的 `change` 确认最终值。弹层内移动焦点不退出，Enter 选择候选或日期，第一次 Esc 关闭弹层，随后 Esc 可取消字段编辑。
- Select 的 `multiple` / `tags` 模式保留整组草稿，候选浮层内的保存按钮或 Ctrl / Cmd + Enter 确认，取消 / Esc 回退；普通失焦不提交。编辑槽位使用单行文字摘要，标签、候选与确认动作不增加字段高度。
- componentProps 只透传给对应 Ant Design Vue 控件。
- `componentProps.onDropdownVisibleChange`（选择器）及 `onOpenChange`（日期／时间）在内部同步弹层状态后调用，保留底层开关通知；回调不确认或保存字段值。

时间范围复用 Ant Design Vue 具名导出的 `TimeRangePicker`。范围控件有两个输入，宿主应通过其 `placeholder` 数组提供含业务上下文的起止名称；不能只凭外层的字段名称认为两个输入都已命名。可清空值的展示插槽应同时处理 `null` / `undefined`，不要直接对范围值调用 `join`。

选择器与日期 / 时间的阅读槽位预留同一尾部图标空间；数字槽位预留步进按钮空间，空文本保留可输入的最小槽位。阅读与编辑共用字体、字重、文字起点和垂直对齐，日期 / 时间范围使用相同分隔符及等宽数字，激活编辑不会将完整值压成半截或改变相邻字段的位置。候选面板沿用平台选项的 160px 最小可读宽度，并受视口边界约束，不随短值缩成窄条；普通选项仍保留原生虚拟滚动。图文选项继续使用 `SelectOption` 的布局。宿主显式传入的 `dropdownStyle/dropdownAlign/dropdownMatchSelectWidth` 仍优先。

键盘确认 / 取消后焦点回到编辑入口，普通失焦提交尊重新的焦点。默认将选择 / 日期浮层挂在编辑区域，`getPopupContainer` 仍可由调用者覆盖；公共浮层开关事件与会话校验共同避免误提交。销毁、取消或重新开始编辑后，旧会话的排队失焦不再提交。

`InputEditable` 保留默认图标编辑入口；`trigger="text"` 使用文字按钮直接进入编辑。两种入口均支持 Enter/失焦提交、Esc 取消和禁用状态。可选 `save(value): boolean | Promise<boolean>` 用于异步提交，返回 `false` 或抛错均保留草稿与编辑态；调用方的 `error` 优先展示，否则使用通用失败信息。提交锁避免重复写入，销毁后的排队提交与迟到结果失效；不能由忽略回执推导服务器已撤销写入。未传 `save` 的既有调用仍通过 `update:value/change` 提交。`label` 提供输入和编辑入口的无障碍名称。

保存反馈默认关闭，通过 `save-feedback` 按需开启。修改时显示未保存图标，异步提交至少展示 500ms 的旋转图标；`save` 回调确认成功后显示绿色对勾，约 2 秒后消失（最后 200ms 淡出）。请求慢于 500ms 时直接等待实际结果，不叠加额外延迟；失败保留草稿、未保存标记和字段错误。重新编辑、取消、关闭开关或卸载会清理成功提示。未传 `save` 的本地提交不显示后端保存成功反馈。

启用保存反馈后，图标位置始终保留相同宽度，状态显隐只改变内容。草稿恢复原值、开始或结束保存、成功提示消失时，不撤销占位或切换输入的尾部内距，避免输入框及相邻字段跳动。

自定义原位选择器可组合本目录公开的`useSaveFeedback`与`SaveFeedback.vue`，复用同一反馈时长、图标和减弱动效支持。hook读取`enabled/saving/dirty` getter；请求开始前调用`minimumFeedback()`并立即发起真实请求，回执返回后等待该最短展示，成功才调用`markSaved()`；取消或重开调用`resetFeedback()`。hook卸载时清理成功和最短展示计时器，不拥有业务请求或保存基线。宿主为图标预留固定槽位，反馈不改变字段及相邻元素的尺寸。

`InputEditable.edit()`允许宿主激活并聚焦当前原位控件，权限和提交保护仍由组件执行。`actionPlacement="inside"`让action插槽与保存反馈共用容器尾部位置，移除外置图标列及额外间距；插槽同时获得feedback/submitting。I18nTextEditable使用该布局，国际化图标、未保存点与保存反馈共用位置，不在名称后额外预留一列。其`editRequest`递增时激活当前字段，适合就近面板打开后直接输入，字段保存或取消后恢复阅读。

`InputEditable`与`I18nTextEditable`的可选`fitMinSize`指定单行阅读文字的最小字号，复用`AutoFitText maxSize="inherit"`在剩余宽度中适配；默认不开启，不应用于多行文字。图标、尾部操作、行高与编辑输入保持宿主字号，已接受文本继续提供自然宽度占位。达到下限后仍省略，宿主保留完整值提示。

```vue
<InputEditable v-model:value="name" :save="saveName" save-feedback />
```

`Editable` 与 `InputEditable` 的单行编辑均由已接受的阅读内容继续占位；未确认草稿在原槽位内编辑，不横向撑开邻居，确认后的新值才参与阅读布局。多行模式仍使用容器宽度并按草稿调整高度。两者保留原字体、字重、行高和基线，通过 `--inline-edit-max-width` 设置视觉宽度上限，默认不超过容器，不限制可提交的文字长度。阅读态 hover / 键盘聚焦只显示浅底，不改变文字颜色或增加链接下划线；宿主提供编辑图标时使用 `inline-edit-trigger__icon`，预留图标位置，悬停或聚焦时显示，触屏常显。编辑态保留下划线，焦点和错误分别使用平台主题色。`InputEditable` 的 `action` 插槽接收 `value/editing/cancel`，焦点在输入与动作间移动时不提交，离开整个字段后才提交。

`I18nTextEditable` 复用上述输入与样式，短译名在就近面板编辑，手机使用底部面板；共享 `I18nTextDialog` 同样适配手机。一次编辑期间保持打开时的容器类型，尺寸切换不重建编辑器或丢失草稿，关闭后再次打开才采用新尺寸对应的容器。语言选项和顶部语言菜单共用 `src/locales/languages.ts`；从文字输入进入多语言面板时接续未提交草稿，确认后统一发出值与翻译变更，取消或关闭不提交。缺失翻译仅以回退文案提示，不复制为已填写译文；保存保留未展示语言及其他字段的数据。`I18nTextField` 继续使用独立弹窗，适合表单和长文本。

`I18nTextEditable`的可选`save({ value, i18nMessages })`同时承接当前文字和整组翻译的异步持久化；返回false或抛错保留草稿，成功回执后才发出原有更新事件。`saveFeedback`复用公共保存反馈。翻译编辑器、共享对话框的可选`save(messages)`同样等待回执，等待期间锁定输入、语言切换和取消，失败就近显示错误并可重试；销毁或切会话后的迟到回执不再更新字段。未配置save的既有表单仍只同步本地草稿。

`InputEditable` 和 `I18nTextEditable` 的 `textarea` 默认关闭；开启后按段落阅读，编辑保持内容区宽度及原有字体，高度随内容增长至 `--inline-edit-max-height`（默认 16rem）后内部滚动。Enter 换行，Ctrl / Cmd + Enter 或就近的保存按钮提交，Esc / 取消恢复基线，普通失焦保留草稿。多语言编辑仍共享同一会话，切换语言不提交。

## 按场景选择提交边界

| 场景 | 确认与取消 |
| --- | --- |
| 短文字、数字片段 | Enter / 整体失焦提交；Esc 取消；步进按钮属于同一字段 |
| 单选、日期、时间及范围 | 使用原生控件确认事件；浮层的 Enter / Esc 优先属于控件 |
| 多选、标签、长文本 | 明确保存 / 取消，Ctrl / Cmd + Enter 快捷保存；失焦保留草稿 |
| Switch、Radio 等原子选择 | 经业务契约允许时，在已确认的 change 中提交；键盘行为由原控件负责 |
| 复合输入 | 内部移动焦点不提交；宿主选择整体失焦或显式确认，并对整个值校验 |
| 宿主自定义的文件、头像、图标、日期对话框 | 浏览、选择与临时预览不等于保存；在控件既有确认事件中提交，取消不改保存基线 |
| 多语言 | 按整组校验和提交；切换语言不保存，确认期间锁定输入，取消使迟到校验失效 |
| 首次录入 / 整表提交 | 使用正常表单或 `InlineEditForm mode="form"`，字段变化只更新草稿 |

连续卡片编辑可对 `InputEditable`、`I18nTextEditable` 和 `Editable` 使用 `mode="form"`：公共下划线输入常驻，不自动抢焦点或打开候选层；文字、数字变化直接更新宿主草稿，选择沿用原生确认，多选/标签仍需确认。此模式不执行 `InputEditable.save`；保存、还原和无候选层时的 Esc 由宿主负责。未传入时保留详情模式的逐字段确认与取消。

单位、格式等单个可自定义值使用 `Editable type="select" allow-custom`，以标量接入，不使用 `tags` 代替单选。候选可按名称和值搜索，未命中时提供“使用…”选项，选择后更新草稿并收起；输入搜索词和 Esc 不改变值，已有自定义值、数值 0 与清空保持原类型。自定义选项插槽的候选层按内容扩展，受视口宽度约束；调用方仍可显式指定下拉宽度与样式。

选择候选默认挂载到当前文档的 body，全屏时挂载到全屏根，避免被滚动卡片裁剪；特殊宿主可通过 `componentProps.getPopupContainer` 显式指定容器。`value` / `onUpdate:value` 由公共组件统一拥有，不通过 `componentProps` 覆盖。

选择器的箭头与清空共用尾部槽位：存在原生清空动作时，悬浮/聚焦显示清空并隐藏箭头，空值仍可看到箭头。清空命中区域为 24px × 控件高度，图标均为 14px，文字不因状态切换改变宽度。候选主文字使用平台 14px/400，辅助说明保持 12px；自定义 `dropdownClassName` 会与公共样式类合并。

数值输入的步进区共用原位底色与下划线，不单独画白底、边框或圆角；尾部宽 24px，上下等高，聚焦可见，悬浮不改变比例。增减、上下限禁用和键盘处理仍由原生 `InputNumber` 承担。

设计依据：[Atlassian Inline edit](https://developer.atlassian.com/platform/forge/ui-kit/components/inline-edit/) 支持自定义输入、显式确认 / 取消和失焦保留编辑；[APG Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) 与 [Date Picker Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/) 定义候选 / 日期确认、取消和焦点归还。上表结合平台既有契约选取提交边界，不表示文献要求所有字段统一自动保存。

文件、头像、图标和业务对象选择不属于 `Editable` 的内置类型，应通过宿主现有控件或 `InlineEditForm` 的 `custom` 插槽接入。选择资源与上传、持久化、权限验证是不同环节；本地弹窗示例不能证明这些服务已接通。场景入口、验证动作及未覆盖边界见[公共组件示例覆盖表](../../../tests/public-ui/README.md#原位编辑场景覆盖)。
