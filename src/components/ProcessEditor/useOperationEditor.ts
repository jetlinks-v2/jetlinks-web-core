import { computed, ref, shallowRef, watch } from 'vue'
import { cloneDeep, isEqual } from 'lodash-es'
import { scalarInput, requiredInput, matchesArgument, scalarLabel, operationFields, type Option } from './catalog'
import { hasCurrentReference, targetReader, type TriggerObject } from './service'
import { SUBJECT, type Argument, type Operation, type OperationTarget, type Reading } from './sequence'

export function useOperationEditor(props: { initial?: Operation; target?: TriggerObject; reading?: Reading }, language?: () => string) {
  const target = shallowRef<OperationTarget | undefined>(props.initial?.target)
  const draft = ref<Operation | undefined>(cloneDeep(props.initial))
  const options = shallowRef<Option[]>([])
  const loading = ref(false), unavailable = ref(false), referenceFailed = ref(false)
  let reader: ReturnType<typeof targetReader>
  const attempt = ref(0)
  watch([target, () => props.target, attempt, () => language?.()], async ([selected, current], _, onCleanup) => {
    // 更换目标后按提供者和功能标识复核已有输入。目标不兼容时必须重新选择。
    if (selected && draft.value && !isEqual(selected, draft.value.target)) draft.value.target = selected
    options.value = []
    unavailable.value = false
    if (!selected) { loading.value = false; return }
    const request = new AbortController()
    onCleanup(() => request.abort())
    loading.value = true
    try {
      reader = targetReader(current, request.signal)
      const items = await reader.actions(selected)
      if (request.signal.aborted) return
      options.value = items
      if (draft.value && active.value && fields.value && !isEqual(selected, props.initial?.target)) draft.value.name = active.value.name
    } catch {
      if (!request.signal.aborted) unavailable.value = true
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  }, { immediate: true })
  const active = computed(() => options.value.find(item => item.capability === draft.value?.capability && item.provider === draft.value?.provider))
  const bound = shallowRef<Option>()
  const binding = ref(false)
  watch(active, async (item, _, cleanup) => {
    bound.value = undefined
    referenceFailed.value = binding.value = false
    if (!item || !target.value || !hasCurrentReference(item)) return
    let stale = false
    cleanup(() => { stale = true })
    binding.value = true
    try {
      const result = await reader.bind(item, target.value)
      if (stale || !draft.value) return
      if (!result) { referenceFailed.value = true; return }
      bound.value = result
      // 只补待选位置，不能替换过期的原引用。
      for (const field of result.fields) {
        if (field.current && !draft.value.args.some(arg => arg.path[0] === field.key)) addField(field)
      }
    } catch {
      if (!stale) referenceFailed.value = true
    } finally {
      if (!stale) binding.value = false
    }
  }, { flush: 'sync' })
  const resolved = computed(() => active.value && hasCurrentReference(active.value) ? bound.value : active.value)
  const fields = computed(() => resolved.value && draft.value && operationFields(resolved.value, draft.value))
  const optional = computed(() => resolved.value?.fields.flatMap(field => {
    const selected = draft.value?.args.filter(arg => arg.path[0] === field.key) || []
    if (!selected.length) return field.required ? [] : [field]
    if (!field.nested) return []
    const choices = field.choices.filter(item => !selected.some(arg => arg.path[1] === item.id))
    return choices.length ? [{ ...field, choices }] : []
  }))
  const omitted = (arg: Argument, index: number) => fields.value?.[index].required === false
    && !arg.reading && (arg.value == null || arg.value === '')
  const operation = computed(() => draft.value && ({
    ...draft.value, args: draft.value.args.filter((arg, index) => !omitted(arg, index)),
  }))
  const invalid = computed(() => draft.value?.args.findIndex((arg, index) =>
    !omitted(arg, index) && !matchesArgument(arg, fields.value?.[index].input, props.reading, fields.value?.[index].current)))
  const valid = computed(() => !!target.value && !loading.value && !unavailable.value && invalid.value === -1
    && !!resolved.value && !!operation.value && !!operationFields(resolved.value, operation.value))
  const dirty = computed(() => {
    if (!props.initial && !draft.value && target.value?.id === SUBJECT && !target.value.related) return false
    return !isEqual(operation.value, props.initial) || (!!target.value && !isEqual(target.value, props.initial?.target))
  })
  function argument(field: Option['fields'][number], member?: string): Argument {
    const choice = field.choices.find(item => item.id === member) || field.choices[0]
    return { name: choice.name!, ...(choice.valueType.unit && { unit: choice.valueType.unit }), path: field.nested ? [field.key, choice.id] : [field.key] }
  }
  function initialArguments(field: Option['fields'][number]) {
    const required = field.choices.filter(requiredInput)
    return required.length ? required.map(item => argument(field, item.id)) : [argument(field)]
  }
  function choose(option: Option) {
    if (!target.value || (option === active.value && fields.value)) return
    draft.value = { target: target.value, name: option.name, provider: option.provider, capability: option.capability,
      completion: option.completion,
      args: option.fields.filter(field => field.required).flatMap(initialArguments) }
  }
  function addField(field: Option['fields'][number]) {
    if (!draft.value) return
    const position = draft.value.args.length
    draft.value.args.push(...initialArguments(field))
    return position
  }
  function removeField(index: number) {
    const field = fields.value?.[index]
    if (!draft.value || !field) return
    if (field.removeGroup) draft.value.args = draft.value.args.filter(arg => arg.path[0] !== field.key)
    else if (!field.required) draft.value.args.splice(index, 1)
  }
  function changeField(index: number, member: string) {
    const field = fields.value?.[index]
    if (draft.value && field?.choices.some(item => item.id === member)) draft.value.args[index] = argument(field, member)
  }
  function setValue(arg: Argument, value: unknown, name?: string) {
    delete arg.reading
    const field = fields.value?.[draft.value?.args.indexOf(arg) ?? -1]?.input
    const spec = field?.valueType
    if (spec?.unit) arg.unit = spec.unit
    else delete arg.unit
    value = scalarInput(spec?.type, value)
    const reference = field?.expands?.reference
    if (reference && value) arg.referenceType = reference.targetType
    else delete arg.referenceType
    const label = name || (spec && scalarLabel(spec, value))
    if (label) arg.valueLabel = label
    else delete arg.valueLabel
    arg.value = typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' ? value : undefined
  }
  function useReading(arg: Argument) {
    delete arg.value
    delete arg.referenceType
    delete arg.valueLabel
    arg.reading = props.reading
  }
  watch(options, items => {
    if (!draft.value && items.length === 1) choose(items[0])
  })
  return { target, options, draft, operation, choose, active, optional, addField, removeField, dirty, valid, invalid, fields,
    loading: computed(() => loading.value || binding.value), unavailable, referenceFailed, refresh: () => attempt.value++, changeField, setValue, useReading }
}
