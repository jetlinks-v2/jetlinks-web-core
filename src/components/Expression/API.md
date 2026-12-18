<!-- 由 pnpm docs:components 生成。场景与示例维护在 scripts/components，勿手改此文件。 -->

# Expression 调用契约

[按场景选型](../README.md) · [调用与迁移风险](../../../docs/组件治理清单.md) · [场景说明](README.md)

脚本和模板分列，变量由页面 hook 提供。问号表示可选，横线表示未声明独立接口。透传事件见 on 开头的 Props。类型缩写、动态槽和未命名的回调以源码为准。

<a id="ui-arithmeticsteps"></a>
## ArithmeticSteps

展开算术求值的逐步过程。结构化求值树用 ExpressionProcess。

- 通用业务组件 · 保留 · [源码和类型](ArithmeticSteps.vue) · 全局 —
- 类型　`InstanceType<typeof ArithmeticSteps>['$props']`
- Props　`steps: ArithmeticSteps`、`labels: { value: string; valueHint?: string | undefined; operator: string; constant: string; operators: { value: "add" | "multiply" | "subtract" | "divide"; symbol: string; icon: string; label: string; description: string; }[]; }`、`disabled?: boolean`
- Emits　`change(steps: ArithmeticSteps)`
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/data-collector-ui/views/data-collect/components/workspace/ProcessingFormula.vue L7](../../../../modules/data-collector-ui/views/data-collect/components/workspace/ProcessingFormula.vue#L7)（模块）

```ts
import { ArithmeticSteps } from '@jetlinks-web-core/components'
```

```vue
<ArithmeticSteps :steps="steps" :labels="labels" />
```

<a id="ui-expressionprocess"></a>
## ExpressionProcess

展示表达式的计算节点与解释。只读数学排版用 MathExpressionView。

- 通用业务组件 · 保留 · [源码和类型](ExpressionProcess.vue) · 全局 —
- 类型　`InstanceType<typeof ExpressionProcess>['$props']`
- Props　`explanation: ExpressionExplanation`、`context: ExpressionEditorContext`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/device-manager-ui/views/device/components/PropertyRules/PropertyRuleDiagram.vue L47](../../../../modules/device-manager-ui/views/device/components/PropertyRules/PropertyRuleDiagram.vue#L47)（模块）

```ts
import { ExpressionProcess } from '@jetlinks-web-core/components'
```

```vue
<ExpressionProcess :explanation="explanation" :context="context" />
```

<a id="ui-expressiontrial"></a>
## ExpressionTrial

用样本和 evaluate 回调试算。编辑结构用 MathExpressionEditor。

- 通用业务组件 · 保留 · [源码和类型](ExpressionTrial.vue) · 全局 —
- 类型　`InstanceType<typeof ExpressionTrial>['$props']`
- Props　`modelValue: StructuredExpression`、`context: ExpressionEditorContext`、`evaluate: (request: ExpressionEvaluationRequest) => Promise<ExpressionEvaluation>`、`numeric?: boolean`、`disabled?: boolean`、`samples?: Record<string, unknown>`、`inline?: boolean`、`automatic?: boolean`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听、计时。
- 引用　工作区未命中静态调用，保留现有入口。使用前核实部署方或动态消费者。

```ts
import { ExpressionTrial } from '@jetlinks-web-core/components'
```

```vue
<ExpressionTrial :modelValue="modelValue" :context="context" :evaluate="evaluate" />
```

<a id="ui-latexview"></a>
## LatexView

静态排版已有 LaTeX 片段。需要变量引用或试算用 MathExpressionView 或 ExpressionTrial。

- 通用业务组件 · 保留 · [源码和类型](LatexView.vue) · 全局 —
- 类型　`InstanceType<typeof LatexView>['$props']`
- Props　`latex: string`、`label?: string`
- Emits　—
- Slots　`default`
- Expose　—
- 使用注意　涉及计时。
- 引用　[modules/data-collector-ui/views/data-collect/components/workspace/ProcessingAlgorithmChoice.vue L4](../../../../modules/data-collector-ui/views/data-collect/components/workspace/ProcessingAlgorithmChoice.vue#L4)（模块）

```ts
import { LatexView } from '@jetlinks-web-core/components'
```

```vue
<LatexView :latex="latex"><slot /></LatexView>
```

<a id="ui-mathexpressioneditor"></a>
## MathExpressionEditor

编辑结构化表达式、变量和函数。只读用 MathExpressionView。

- 通用业务组件 · 保留 · [源码和类型](MathExpressionEditor.vue) · 全局 —
- 类型　`InstanceType<typeof MathExpressionEditor>['$props']`
- Props　`modelValue?: StructuredExpression`、`context: ExpressionEditorContext`、`disabled?: boolean`、`conditions?: boolean`、`functionsError?: boolean`、`source?: ExpressionSourceAdapter`、`forceSource?: boolean`、`hideMode?: boolean`、`empty?: boolean`、`autofocus?: boolean`
- Emits　`change(value: MathEditorChange)`、`invalid(value: boolean)`、`update:modelValue(value: StructuredExpression)`、`retryFunctions()`、`referenceHover(value: ExpressionReference | undefined)`
- Slots　`tools`、`view-tools`
- Expose　—
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/data-collector-ui/views/data-collect/components/workspace/ProcessingFormula.vue L3](../../../../modules/data-collector-ui/views/data-collect/components/workspace/ProcessingFormula.vue#L3)（模块）

```ts
import { MathExpressionEditor } from '@jetlinks-web-core/components'
```

```vue
<MathExpressionEditor :context="context" />
```

<a id="ui-mathexpressionview"></a>
## MathExpressionView

按上下文展示数学表达式及代入结果。纯 LaTeX 用 LatexView。

- 通用业务组件 · 保留 · [源码和类型](MathExpressionView.vue) · 全局 —
- 类型　`InstanceType<typeof MathExpressionView>['$props']`
- Props　`node: ExpressionNode`、`context: ExpressionEditorContext`、`facts?: Map<string, ExpressionFact>`、`compact?: boolean`、`showResult?: boolean`、`substitute?: boolean`
- Emits　—
- Slots　`default`
- Expose　—
- 使用注意　涉及DOM/监听、计时。
- 引用　[modules/data-collector-ui/views/data-collect/components/workspace/ProcessingFormula.vue L10](../../../../modules/data-collector-ui/views/data-collect/components/workspace/ProcessingFormula.vue#L10)（模块）

```ts
import { MathExpressionView } from '@jetlinks-web-core/components'
```

```vue
<MathExpressionView :node="node" :context="context"><slot /></MathExpressionView>
```

<a id="ui-expressionexplanation"></a>
## ExpressionExplanation

展示表达式节点说明。求值过程用 ExpressionProcess。

- 通用业务组件 · 保留 · [源码和类型](ExpressionExplanation.vue) · 全局 —
- 类型　`InstanceType<typeof ExpressionExplanation>['$props']`
- Props　`explanation: ExpressionExplanation`、`format: ExplanationFormatter`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　未检测到内置请求、存储或订阅。
- 引用　[modules/rule-engine-manager-ui/components/Metric/MetricExecutionEvidence.vue L12](../../../../modules/rule-engine-manager-ui/components/Metric/MetricExecutionEvidence.vue#L12)（模块）

```ts
import ExpressionExplanation from '@jetlinks-web-core/components/Expression/ExpressionExplanation.vue'
```

```vue
<ExpressionExplanation :explanation="explanation" :format="format" />
```

<a id="ui-expressionview"></a>
## ExpressionView

呈现历史表达式文本。数学排版用 MathExpressionView。

- 通用业务组件 · 保留 · [源码和类型](ExpressionView.vue) · 全局 —
- 类型　`InstanceType<typeof ExpressionView>['$props']`
- Props　`node: ExpressionNode`、`context: ExpressionEditorContext`、`explanation?: ExpressionExplanation`、`format?: ExplanationFormatter`、`compact?: boolean`、`showResult?: boolean`、`substitute?: boolean`
- Emits　—
- Slots　—
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/rule-engine-manager-ui/components/Metric/template/formula/TemplateFormulaDisplay.vue L3](../../../../modules/rule-engine-manager-ui/components/Metric/template/formula/TemplateFormulaDisplay.vue#L3)（模块）

```ts
import ExpressionView from '@jetlinks-web-core/components/Expression/ExpressionView.vue'
```

```vue
<ExpressionView :node="node" :context="context" />
```

<a id="ui-expressionworkspace"></a>
## ExpressionWorkspace

放大表达式编辑或预览工作区。行内编辑用 MathExpressionEditor。

- 通用业务组件 · 保留 · [源码和类型](ExpressionWorkspace.vue) · 全局 —
- 类型　`InstanceType<typeof ExpressionWorkspace>['$props']`
- Props　`node: ExpressionNode`、`context: ExpressionEditorContext`、`explanation?: ExpressionExplanation`、`format?: ExplanationFormatter`、`editable?: boolean`、`stationary?: boolean`、`hideHeading?: boolean`
- Emits　`expandedChange(value: boolean)`
- Slots　`default`
- Expose　—
- 使用注意　涉及DOM/监听。
- 引用　[modules/rule-engine-manager-ui/components/Metric/template/formula/TemplateFormulaDisplay.vue L11](../../../../modules/rule-engine-manager-ui/components/Metric/template/formula/TemplateFormulaDisplay.vue#L11)（模块）

```ts
import ExpressionWorkspace from '@jetlinks-web-core/components/Expression/ExpressionWorkspace.vue'
```

```vue
<ExpressionWorkspace :node="node" :context="context"><slot /></ExpressionWorkspace>
```
