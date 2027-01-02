# ConditionFilter

[组件契约与真实用法](API.md) · [场景选型](../README.md) · [提交调度](useConditionSubmission.ts) · [选项回显](useConditionLookups.ts) · [值转换](termEditing.ts)

## 按对象查询声明接入

从 `@jetlinks-web-core/components` 导入 `objectCapabilitiesApi`、`loadObjectQueryFields` 和 `querySpecFields`。已有静态声明时直接用 `querySpecFields(spec)`。需要按当前权限发现字段、搜索动态候选或还原保存的条件时，传入同一个客户端和查询目标。

```ts
const api = objectCapabilitiesApi({ request })
const fields = await loadObjectQueryFields(api, { objectType }, signal)
// 将 fields 传给 ConditionFilter，使用 change 事件的 filter 发起查询。
const page = await api.queryInstances(objectType, { ...filter, pageIndex: 0, pageSize: 20 }, signal)
```

身份查询的 `countInstances` 和 `streamInstances` 使用同一查询参数。流式接口按 JSON 接收数组。类型成员从 `api.typeQueries(objectType)` 选择，实例成员从 `api.instanceQueries({ type, id }, providerId)` 选择，两者都保留服务端的来源与绑定信息。

```ts
const source = { member: selected.member, arguments: args }
const fields = await loadObjectQueryFields(api, { source, input }, signal)
// input 来自命令输入的 id。合并到该输入，并保留其他参数。
const rows = await api.queryMember({
  member: source.member,
  arguments: { ...args, [input]: { ...args[input], ...filter } },
}, signal)
```

根声明省略 `input`，查询参数合入 `arguments` 根部。指定输入只读取该输入的 `expands.querySpec`。未声明返回 `undefined`，明确无字段返回 `[]`，请求失败向上抛出。切换查询、范围参数或语言时重新加载，取消旧请求。授权、参数绑定和动态来源选择由服务端负责。

字段沿用声明中的列标识和操作符。无参操作符省略 `value`，具名参数保留对象结构，嵌套条件按操作符的子声明编辑。原生条件同时带自身比较和子组时，按 EZORM 的连接顺序保留两者。动态字段按页读取 `no-paging` 数组，精确引用和语义组仅用原列标识回显。普通手工字段、旧路由与原有目录接口继续可用。

`v-model`、单独绑定 `where` 和组件的 `setTerms`、`setFilter`、`setWhere` 都使用当前编辑条件解析字段。首次回显不触发查询。加载期间以最新输入为准，只对未改动的条件按当前声明恢复类型。切换来源后，旧字段仅用于过渡显示。

恢复或重新解析 `QuerySpec` 字段时，组件按当前操作符、参数形态、必填参数和子字段声明核对已保存的条件。字段未就绪或条件已失效时保留原条件，暂停查询和路由保存，直到重新解析成功、修正或删除条件。已声明但尚未填完的条件在重绑、重新挂载后仍可编辑。切换来源时，同一个条件的空草稿与无参操作不能互相转换。

动态字段保存路由时，在 `change` 回调中读取组件实例的 `getRouteQuery()`。它用已解析字段和原始编辑值调用 `encodeConditionFilterQuery`，保留扩展无参操作符和未转义的文本，不重复加载字段。返回 `undefined` 时保留原路由，返回空字符串时可清除筛选。恢复时将 `decodeConditionFilterQuery(q, fields)` 的结果作为编辑条件传入。已有完整字段定义的页面仍可直接使用原编解码函数。

原生 `QueryParamEntity/Term` 的叶条件可能包含空 `terms: []`。有列名且子条件为空时仍按叶条件回显。嵌套操作符的标签、摘要和提交使用相同的条件归一化规则，保留混合节点的自身比较、子组和连接顺序。仅回显不会改写宿主模型。

`querySpecFields(spec)` 同时生成操作符标识列表 `termTypeOptions` 和编辑选项 `termOptions`。传入声明数组时默认取交集，沿用首份声明的顺序。字段值域、单位、操作数形态和命令参数须兼容，子查询递归取交集。具名参数按标识、值域和必填约束匹配。未声明参数形态的标准操作符沿用内置规则，未知单值操作符需要提供输入元数据。

每个复合操作符从自己的 `value.expands.querySpec` 读取子条件。`latest` 继续向旧调用方提供字段级 `nestedTermType` 和 `nestedFields`，没有子声明时不可用。查询与新路由使用原字段 ID，读取历史短别名时优先匹配实际列名和显式别名。授权、字段发现和查询执行由来源负责。

`querySpecFields` 和目录检索通过 `conditionValueSearch` 生成数值字段，统一从快捷输入、数值编辑器和表达式读取十进制值。属性的 `min`、`max` 描述量程，比较阈值不受单个来源量程限制。能安全转换的值仍使用数字，大整数和高精度小数以十进制字符串传递，范围和集合逐项沿用同一规则。

多来源列表按来源独立执行条件时，可用 `querySpecFields(specs, 'union')` 展示各来源声明的字段并集。同一字段的类型、单位、操作符与参数形态仍须在声明它的来源间兼容。调用方须在不支持该字段的来源上将对应条件视为假，保留所在分组及与或关系。

切换范围后，可对已提交条件和未提交草稿分别调用 `rebindQueryTerms(terms, before, after)`。仅当新旧字段声明了相同且唯一的 `expands.querySemanticKey`，值域兼容且两边都支持该操作符时，才替换简单叶条件的查询列。枚举按编码集合比较，不依赖标签和顺序。相同语义和单位的数值可共用十进制编辑器。条件组保持原结构。缺少声明或存在歧义时沿用原字段失效提示，不按名称推测或丢弃条件。

远程候选可携带标准字段 `field`，其 `dataIndex` 用作条件的稳定查询列；通过 `search.resolveFields(columns, { signal })` 批量恢复动态字段名称、类型与操作符。候选可显示图标、来源说明及示例，失效或解析失败的字段不能静默丢弃。操作符菜单采用平铺选项、含义图标和简短示例，数值示例沿用字段单位，展示文案随中、英、日文切换。

重新加载字段或切换查询范围时，旧定义只用于保留标签。即使增删其他条件，仍需当前范围确认动态字段后才能提交。解析失败时保留错误与重试入口，过期响应不生效。首次回显不自动查询。外部同步或编辑条件时若字段尚未就绪，解析成功后按最新有效条件提交一次。

`search.type: 'duration'` 以非负整数毫秒保存，编辑时可选择天、小时、分钟、秒或毫秒。用户切换单位时保留输入数字，以新单位更新查询毫秒值，例如“1 小时”切到“天”变为“1 天”。范围两端使用同一单位，集合中每项可独立选择单位，提交非空毫秒数组。语言切换只更新单位标签，不改变数值。路由及外部毫秒值恢复时，仍按实际值选择可精确表示的显示单位。

数值字段复用 `search.componentProps.addonAfter` 的字符串后缀，在条件值、范围、集合回显及提示中显示单位；编辑器和回显使用同一声明。自定义 `formatValuePreview` 继续优先，查询与分享只保存原始数值。

`durationText` 用于条件的精确回显；阅读结果使用 `durationSummaryText`，按天、小时、分钟、秒、毫秒分解并最多展示两个非零单位。摘要省略更小余数，不参与查询或分享，接口与查询值仍保留毫秒精度。两种格式复用同一组国际化单位。

字段说明在编辑弹层内打开时保持在其上方，避免查询意图被编辑器遮挡；Tab 进入说明、Escape 返回触发按钮的键盘行为保持一致。

## 远程候选浏览与最近使用

`search.loadSuggestions(keyword, { field, terms, signal, pageIndex })` 在打开下拉时接收空关键词，支持直接浏览。返回数组表示一次性候选；返回 `{ items, hasMore }` 表示按需分页，`pageIndex` 从 0 开始。接近底部或点击“继续加载”时读取下一批，不查询总数，不截断已加载候选，也不一次下载全部数据。切换关键词、关闭下拉或卸载时取消旧请求，迟到响应不写入当前候选；追加保持焦点和滚动位置，失败保留已显示内容并可重试。

提供 `search.resolveFields` 的动态字段源启用最近使用：用户主动选择候选时，以源字段 `dataIndex` 为范围，在浏览器 `localStorage` 中最多保留 10 个去重的字段引用，再次选择时前移。存储键为 `condition-filter:recent:{dataIndex}`；不保存名称、条件值或完整元数据，路由回显不更新记录。浏览时通过该源的 `resolveFields` 批量读取当前语言及权限下的定义，已删除或不可见项不展示，浏览器存储不可用不影响选择。无关键词时按“最近使用、普通字段、其他远程候选”排列，有关键词时沿匹配排序；重复候选按字段和候选引用去重。

设备列表由 `device-manager-ui/views/device/list/hooks/latestCatalogField.ts` 接入，沿现有 `/relation/objects/catalog/_query/no-paging` 的稳定排序，每次读取 20 个声明，根据原始声明条数判断后续批次；不发送空关键词条件，不遍历设备或读取值表。来源图标、说明、通用值编辑和中英日文继续复用既有实现。操作符沿 `termTypeOptions` 声明完整集合，复用通用标签及按类型推荐的默认值；不能另以只含有记录／无记录的 `termOptions` 覆盖完整集合。


默认采用有界编辑模式（`compact=true`）：直接在原输入框输入，条件放得下时仍为内联编辑；内容超出可用宽度且正在编辑时，同一个编辑器悬浮展开，固定原输入框占位高度，不推动右侧动作或下方结果。完成或离开后，原字段/操作符/值标签保持原样，超出部分裁切，仅在实际条件内容被遮挡时，以“展开条件”打开完整编辑器，空白输入区不计为隐藏条件；全文提示保留 AND/OR、显式分组和已有选项名称。单一根节点以可收缩的 flex basis 为同排动作预留空间。浮层以条件正文、右侧固定动作栏和底部完成区的网格排布；需要始终内联换行时可显式传 `:compact="false"`。两种模式共用原有草稿、输入法、防抖/确认提交、远程选项及 where/路由编码契约。

```vue
<ConditionFilter v-model="terms" :fields="fields" @change="query" />
```

悬浮展开或显式内联换行时，条件在可用宽度内换行，单个条件的字段、操作符和值也能换行。条件内容默认最多占 `7.5rem`，超出后在输入区内滚动，清空与搜索按钮保持在顶部；可用 `--condition-filter-max-height` 调整内容上限。宿主工具栏应允许换行并设置 `min-width:0`，状态数量和操作组保持各自完整的点击区域，不以压缩单个条件的文字来容纳同行内容。

输入框式通用筛选条件组件，适合构建类似 GitHub / YouTrack 的交互式条件筛选。

从当前版本开始，推荐使用独立的 `fields` schema；`columns` 仍保留为兼容旧 `SearchItem` 的接法。

## 功能

- 单输入框内展示多个条件 Token
- 点击后先选字段，再根据字段类型选择操作符和值
- 条件类型由调用方通过字段 `search.termOptions` / `search.termTypeOptions` 指定
- 未显式指定 `termTypeOptions` 时，组件会按字段类型自动补齐常用条件（如字符串的包含/等于/为空）
- 新增条件按字段类型推荐操作符：连续数字（含时长）优先“大于”，日期优先“范围”，枚举和布尔优先“为”，显式多选优先“属于”，文本优先“包含”。推荐仅从支持的操作符中选择；精确匹配等用途由字段通过 `defaultTermType` / `recommendTermType` 显式声明，不按字段名、标题或单位猜测。已有条件保持原操作符，主编辑器和快捷添加共用此规则。
- 值输入支持调用方通过 `value-editor` 插槽完全接管
- 输出 `QueryParamEntity` 可直接使用的 `terms` 结构
- 同时输出线性 `where` 表达式
- 支持通过 `v-model` 的 `terms` 或 `where` 反显
- 支持 `terms` 分组 AST，并在路由中自动兼容 `v1` / `v2` 编码
- 选项面板的 `label/name/description/icon` 支持字段名或函数回调

## 树形选项回显

树形选项按原始值递归查找 `children`，Token 与 Tooltip 显示从根节点到匹配节点的完整层级，例如 `一级组织/二级组织/三级组织`；多选显示各节点的完整路径。产品列表“所属组织”的二级、三级节点也使用此规则，避免回显原始查询 JSON。Owning module 为运行时前端 `jetlinks-web-core`，实现入口为 `src/components/ConditionFilter/option-display.ts#findOptionPathByValue` 与 `ConditionFilter.vue#getOptionLabel`、`hasResolvedOptionValues`。

递归查找保留祖先路径，回显按 `/` 拼接；标签回显与已解析选中值判断使用同一查找结果。保留节点值、树数据、查询转换与组件 API；未匹配值保持原有回退显示。改动仅在 `runtime-ui/jetlinks-web-core`，产品业务页面和运营端 `ui/` 未修改。

验证：`node --test tests/conditionFilterScheduling.test.mjs` 的 11 项回归全部通过，原实现已复现二级节点回显 JSON；回归覆盖一级至三级路径与 Tooltip、多选、静态和异步选项、已加载子节点识别、`0` / `false`、未匹配值回退及查询输出值保持一致。本地 `http://192.168.35.97:9201/#/resources/devices/products` 实际选择三级组织回显 `一级组织/二级组织/三级组织`。

`pnpm --dir runtime-ui --filter jetlinks-web-core build -- --module-name device-manager-ui` 生产构建通过（11,074 个模块，仍有既有资源路径、CSS 注释和大包告警），`git diff --check` 通过。修改前后执行 `pnpm exec vue-tsc -p tsconfig.json --noEmit` 均为相同的 556 个既有诊断（忽略行号位移），未新增错误；完整类型检查仍受这些错误阻断，修复后需在 `runtime-ui/jetlinks-web-core` 重跑同一命令。工作区未提供 lint 脚本；完整工作区生产打包未执行，发布前可在同目录执行 `pnpm build`。

## 快速输入候选

字段菜单只展示业务名称和说明。直接输入时，字段名称、别名及已加载的选项按精确匹配、前缀匹配、包含匹配排序，同等匹配保留已配置顺序。未命中的文本字段保留快捷输入后备，不根据字段 ID 猜测用户意图。多个选项都匹配时仅打开带关键词的选择面板，不自动选择；选项提示使用显示名称。排序不预取远程目录。

自定义编辑器通过 `formatValuePreview` 完整描述条件且仅允许一种操作时，Token 和摘要省略重复的操作符；空值操作和已有的其他操作仍完整显示，查询语义不变。

文本关键词从一个非空字符开始生成快捷筛选候选，单字符数字、中文和英文均可使用。匹配文本字段名称时仍优先选择字段；空白输入仅显示字段列表，不生成带值条件。条件操作符及提交结构保持原有语义。

实现入口为 `runtime-ui/jetlinks-web-core/src/components/ConditionFilter/ConditionFilter.vue#getFieldQuickSuggestion`，Owning module 为运行时前端 `jetlinks-web-core`；关系配置页使用该公共能力，其他运行时页面的文本快捷候选同步支持单字符。运营端 `ui/` 不在本次修改范围。

验证：关系配置页输入 `1`、`测`、`x` 和 `12` 均显示文本候选，输入 `正` 保留字段名称匹配，空白输入不生成带值候选；选中“正向关系名称包含 1”正常生成条件，选中“包含 4”返回暂无数据，清空后恢复原记录。`node --test tests/conditionFilterScheduling.test.mjs` 的 9 项回归全部通过；组件脚本、模板、样式编译及 `git diff --check` 通过。修改前后执行 `pnpm exec vue-tsc -p tsconfig.json --noEmit` 均有相同的 556 个既有诊断（忽略行号位移），未新增错误。工作区无 lint 脚本；完整生产构建未执行，发布前需在 `runtime-ui/jetlinks-web-core` 执行 `pnpm build` 验证。

## 基础示例

字段可通过 `help: () => VNodeChild` 提供包含来源和导航的悬浮说明。内容在打开时挂载、关闭时卸载；公共组件只负责悬浮交互，不读取业务接口。来源加载、权限及跳转由字段提供方负责。此能力不增加条件标签占位，也不进入查询和路由编码。

目录来源可通过模块的 `catalogFieldHelp` 注册表按 `providerId` 声明说明组件，组件接收 `entry: ObjectCatalogEntry`。宿主沿已有模块注册能力加载，不直接依赖其他业务模块的实现或根据字段名称判断来源。键盘聚焦标签后可用 Tab 进入说明，Esc 关闭并返回标签。

```vue
<template>
  <ConditionFilter
    v-model="terms"
    v-model:where="where"
    :fields="fields"
    @change="onFilterChange"
  />
</template>

<script setup lang="ts">
import { ConditionFilter } from '@jetlinks-web-core/components'

const terms = ref([])
const where = ref('')

const fields = [
  {
    title: '名称',
    dataIndex: 'name',
    search: {
      type: 'string',
      termTypeOptions: ['like', 'eq', 'not'],
    },
  },
  {
    title: '状态',
    dataIndex: 'state',
    search: {
      type: 'select',
      options: [
        { label: '在线', value: 'online' },
        { label: '离线', value: 'offline' },
      ],
    },
  },
  {
    title: '创建时间',
    dataIndex: 'createTime',
    search: {
      type: 'date',
    },
  },
]

const onFilterChange = ({ filter, where }) => {
  console.log(filter.terms, where)
}
</script>
```

## 自定义值输入

### 字段内复合条件与时长

`search.nestedFields` 声明复合条件的内部标准字段，`search.nestedTermType` 指定对应操作符，例如 `latest`。该操作符的值为 `ConditionFilterTerm[]`，编辑、摘要、确认及查询转换都复用标准条件树；内部值的 `like` 转义等规则只在输出时执行，路由保留原始编辑值。业务提供字段和操作符，公共组件不识别设备状态或离线阈值。

内部字段可使用 `search.type: 'duration'`，以 ms/s/min/h/d 编辑并提交安全整数毫秒，1d 等于 24h；支持普通数值比较与有序范围，不使用日历天换算。动态目录字段需要无 schema 冷启动恢复时，应将 `search.routeAlias` 设为稳定 `dataIndex`，避免依赖尚未加载的短别名映射。

值编辑弹层关闭后销毁编辑器，重新打开时根据当前条件重建；自定义编辑器应从传入值恢复选择，在卸载时丢弃未完成的异步回填。

字段使用 `search.type: 'component'` 时，自定义组件通过 `update:value` 更新值；如有自己的确认按钮，在更新值后发出无参数的 `submit` 事件。筛选器以最新值立即确认、合并待执行的自动搜索并关闭弹层。只更新值、不发出 `submit` 时，仍沿用原有输入更新策略；插槽编辑器继续使用下述 `submit` 回调。

```vue
<ConditionFilter v-model="terms" :fields="fields">
  <template #value-editor="{ field, value, setValue, submit }">
    <MyFilterValueEditor
      :field="field"
      :value="value"
      @update:value="setValue"
      @submit="submit()"
    />
  </template>
</ConditionFilter>
```

## 自定义反显文本

```vue
<ConditionFilter v-model="terms" :fields="fields">
  <template #value-preview="{ field, term, text }">
    {{ field?.title }}: {{ text || term.value }}
  </template>
</ConditionFilter>
```

## 默认条件策略

操作符候选按字段类型推导，字段可通过 `termOptions` / `termTypeOptions` / `termFilter` 显式声明适用范围；不会根据 `id` 等字段名称增删操作符。声明只影响新增和编辑选项，已保存条件、分享链接和查询输出保持原契约。

按字段类型推导的默认操作符为：

- `string`：`包含`、`不包含`、`为`、`不为`、`为空`、`不为空`；`包含`和`不包含`会在输出查询参数时自动补齐值两端的 `%`
- `number`：`为`、`不为`、`大于`、`大于等于`、`小于`、`小于等于`、`为空`、`不为空`
- `select/tree/treeSelect`：`属于`、`不属于`、`为`、`不为`、`为空`、`不为空`
- `date/time`：`处于范围`、`大于等于`、`小于等于`、`为`、`为空`、`不为空`

操作符下拉会显示一行用途说明，选中后的操作符 Token 支持悬浮查看完整解释。


### Search 字段处理兼容

以旧 `Search` 的 `columns[].search` 配置作为 `ConditionFilter` 的 `columns` 时，查询输出按以下顺序处理：`rename`、`handleValue(value, term)`、`like` / `nlike` 的 `\\` 与 `%` 转义及通配符补齐、`handleTerms(term)`。`handleParamsItem` 仍是 `ConditionFilter` 的终端自定义转换入口，配置后优先执行。

同时兼容 `format`、`options`、`first`、`sortIndex`、`defaultTermType`、`defaultValue`、`defaultOnceValue`、`termOptions`（对象或字符串数组）、`termFilter`、`componentProps`、`components` 与 `isBtw`。其中 `format` 会适配到日期组件的 `componentProps.format`；`defaultOnceValue` 仅首次初始化，`clear()` 后不会恢复；`defaultValue` 会在初始化与 `clear()` 后恢复；`span` 仅保留类型兼容，不参与新组件布局。

## 分组 AST

```ts
import type { ConditionFilterExpression } from '@jetlinks-web-core/components/ConditionFilter'

const terms: ConditionFilterExpression = [
  {
    column: 'status',
    termType: 'in',
    value: ['idle'],
  },
  {
    type: 'and',
    terms: [
      {
        column: 'name',
        termType: 'like',
        value: '123',
      },
      {
        column: 'creatorId',
        termType: 'eq',
        value: '1199596756811550720',
        type: 'or',
      },
    ],
  },
]
```

- 当前默认使用更紧凑的 `v3`
- `decodeConditionFilterQuery` 同时兼容 `v1` / `v2` / `v3`
- 可通过 `resolveConditionFilterRouteVersion(terms, fields)` 判断当前会落哪一版编码

### 路由别名

可通过 `search.routeAlias` 为字段指定更短的路由别名，以进一步压缩 `q` 参数：

```ts
{
  title: '名称',
  dataIndex: 'name',
  search: {
    type: 'string',
    routeAlias: 'n',
  },
}
```

## 选项展示回调

```ts
const fields = [
  {
    title: '创建人',
    dataIndex: 'creatorId',
    search: {
      type: 'select',
      optionPanel: {
        optionFields: {
          label: item => item.name || item.username || item.id,
          description: item => item.username,
          icon: () => 'UserOutlined',
        },
      },
    },
  },
]
```

## Props

条件值保留原始标量类型，包括布尔 `false`。自定义值编辑器通过既有 `update:value/change/submit` 契约交回原值，不把布尔值转成字符串或空值。

| 名称 | 类型 | 说明 |
| --- | --- | --- |
| `fields` | `ConditionFieldSchema[]` | 推荐使用的独立字段 schema |
| `columns` | `SearchItem[]` | 兼容旧搜索体系的字段配置，内部会自动适配到 `fields` |
| `modelValue` | `TermsItem[]` | `QueryParamEntity.terms` 结构 |
| `where` | `string` | 首次传入或外部改写的非空表达式优先用于回显。双向绑定时组件自身输出不覆盖后续的 `terms` 更新 |
| `placeholder` | `string` | 空状态提示 |
| `disabled` | `boolean` | 禁用状态 |

## 事件

- `update:modelValue` 同步原始编辑草稿。字段加载或解析失败期间仍同步用户对结构化条件的修改。由 `where` 临时解析出的值待字段类型确认后再回传。
- `update:where` 等字段解析完成后再输出，与本次查询使用相同的值转换。含比较符的文本和数字、布尔外观的字符串会加引号，回显按字段声明恢复时长、布尔和枚举的原始值。仅在全部条件可以用线性表达式描述时输出完整的 `where`。有结构化对象或无法表达的复合操作符时返回空字符串，保存、恢复与执行仍使用完整的 `terms`。
- `change`：输出 `{ terms, filter, where }`。其中 `terms` 与 `filter.terms` 已完成字段映射、值转换及 `like` / `nlike` 的通配符转义，可直接作为接口请求条件；调用方只能追加业务固定条件，不能再次传入 `buildQueryFilter`，否则 `%a%` 会被重复转义为 `%\\%a\\%%`。
- `search`：兼容旧 `Search` 回调，输出 `{ terms: [{ terms }] }`；用于只替换组件标签并保留既有 `@search` 处理函数

`v-model` 回传的是用于编辑和回显的原始条件；调用方如果绕过 `change` 自行发起查询，应且只应对该原始条件调用一次 `buildQueryFilter`。不要混用两种条件形态。

### 自动搜索与编辑态

自动搜索仅在有效查询条件变化时触发。新增或调整未填值条件、取消空条件只更新编辑态；填入有效值、修改或清空已生效条件，以及选择 `isnull` / `notnull` 等无值条件仍会触发搜索。手动搜索按钮仍可重复执行查询。

多选面板允许连续勾选。取消最后一项后可以继续选择，关闭面板时移除仍为空的条件。若剩余条件与上次提交不同，自动查询一次。

实现入口为 `ConditionFilter.vue` 的自动搜索监听：比较 `payload.terms` 的前后值，沿用现有查询转换与防抖机制。验证：组件脚本、模板编译与 20 项交互事件检查通过，覆盖文本、选项、范围、`0` / `false`、无值条件、删除、清空及防抖；本地设备列表选择设备名称后保持编辑框，提交“测试”后从 4 条筛选为 1 条，清空后恢复 4 条；`git diff --check` 通过。工作区无 lint 脚本；在 `jetlinks-web-core` 执行 `pnpm exec vue-tsc -p tsconfig.json --noEmit` 仍有 557 个既有错误，与修改前基线诊断完全一致（忽略行号位移），未新增错误。生产构建 `pnpm build` 在转换 23,956 个模块后触及配置的 8 GB Node 堆内存上限，以 `JavaScript heap out of memory` 退出（134）；完整生产打包尚未验证，需在资源充足的环境重跑该命令。

调用方兼容限制：`runtime-ui/modules/device-manager-ui/views/device/list/components/IotDeviceAssetSearchBar.vue` 的 `skipNextSearch` 会无条件跳过切换字段后的下一次查询；空条件不再搜索后，该标记可能误吞随后填值的首次有效搜索。页面已复现此情况，后续需改为只跳过对应的查询内容。本次范围仅为通用组件，不调整设备列表封装、后端接口、条件结构、路由编码或运营端。

#### 查询触发策略

字段就绪后，快捷添加、日期/枚举选择、删除和外部条件同步立即查询，连续输入等待 260ms。确认动作取消待执行的输入任务并提交最新完整条件，同一轮更新合并为一次查询，相同有效条件不重复自动请求。手动搜索允许刷新。默认编辑模型在初始化时回传，供调用方追加条件时保留默认时间范围。

范围要求两个完整端点，集合要求非空且每一项都有有效值。范围切换到集合时只保留已填写的端点，未完成的条件不进入查询或路由。

恢复旧路由时，集合中的 `null` 占位会被移除，例如 `[32, null]` 恢复为 `[32]`。动态字段和复合操作符的子条件在声明就绪后按同一规则处理。保留 `0`、`false` 和文本集合中的显式空字符串，空字符串显示为 `""`。查询和路由共用有效条件，路由仍保存原始编辑值并沿用原格式。

复合条件确认、查询和路由保存使用同一棵有效条件树。未填写的比较、半填的范围或空集合不影响同组已填写的条件。面板确认保留原始值，文本通配符只在生成查询时转义。已失效的字段或操作符不能当作空草稿丢弃。

旧版复合条件若仅剩集合的 `null` 占位，组件保留异常条件并暂停提交。解码时已能确认的无效外层集合仍抛出 `TypeError`，调用方应停止该次查询，避免扩大筛选范围。

内部 `ConditionFilterSubmitOptions.source` 区分 `input` / `commit`，不进入查询参数；公共 `change/search` 参数保持原结构。行内文本在 Enter/失焦时确认，中文输入法 Enter 不提交中间草稿；数值面板连续修改防抖，Enter/关闭面板立即确认。远程选项关键词保持独立防抖。实现入口为 `ConditionFilter.vue` 和 `ConditionEditorPanel.vue`，回归入口为 `tests/conditionFilterScheduling.test.mjs`。

### 字段切换的选项值

实现与范围：仅在通用组件 `ConditionFilter.vue#canReuseFieldValueOnSwitch` 补齐选择型字段的值域检查，复用 `hasResolvedOptionValues` 判断旧值是否存在于目标字段的已解析选项中。不同字段的编辑器类型相同不代表选项值兼容；无法确认旧值有效时清空并打开目标字段的选项面板，多选值必须全部有效才保留。同一字段重选以及文本、数值、日期的兼容值复用保持现有行为，不改业务页面、查询结构或选项接口。

验证：组件脚本、模板编译和 13 项字段切换回归检查通过，覆盖静态与未加载的远程选项、兼容选项、部分无效的多选、单选、自定义选项值字段、`0` / `false`、同字段重选、文本/数值/日期复用以及未填值不搜索。产品列表已复现修复前的 `device` 原始值显示；修复后“设备类型 = 直连设备”切换为“网关类型”会显示“输入筛选值”并打开网关选项，重选“MQTT直连接入”后显示正确标签。`git diff --check` 通过；重新执行 `pnpm exec vue-tsc -p tsconfig.json --noEmit` 仍为与基线一致的 557 个既有错误，未新增诊断。工作区无 lint 脚本；本轮未重复全量构建，前次 8 GB 堆内存不足的限制仍适用，完整生产打包需在资源充足环境执行 `pnpm build` 验证。

## 插槽

- `value-editor`：接管值输入，组件只负责字段/操作符/提交流程
- `value-preview`：自定义 Token 中的值反显

## Expose

- `getTerms()`
- `getFilter()`
- `getWhere()`
- `getRouteQuery()`
- `setTerms(terms)`
- `setFilter({ terms })`
- `setWhere(where)`
- `clear()`
