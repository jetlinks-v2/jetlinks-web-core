import { computed, ref, shallowRef, watch } from 'vue'
import { cloneDeep, isEqual } from 'lodash-es'
import { isNumber, isSafeNumber } from 'lossless-json'
import { matchesArgument, scalarLabel, operationFields, type Option } from './catalog'
import { targetReader, type TriggerObject } from './service'
import { SUBJECT, type Argument, type Operation, type OperationTarget, type Reading } from './sequence'

export function useOperationEditor(props: { initial?: Operation; target?: TriggerObject; reading?: Reading }) {
  const target = shallowRef<OperationTarget | undefined>(props.initial?.target)
  const draft = ref<Operation | undefined>(cloneDeep(props.initial))
  const options = shallowRef<Option[]>([])
  const loading = ref(false), unavailable = ref(false)
  const attempt = ref(0)
  watch([target, () => props.target, attempt], async ([selected, current], _, onCleanup) => {
    // 更换目标后按提供者和功能标识复核已有输入。目标不兼容时必须重新选择。
    if (selected && draft.value && !isEqual(selected, draft.value.target)) draft.value.target = selected
    options.value = []
    unavailable.value = false
    if (!selected) { loading.value = false; return }
    const request = new AbortController()
    onCleanup(() => request.abort())
    loading.value = true
    try {
      const items = await targetReader(current, request.signal).actions(selected)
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
  const fields = computed(() => active.value && draft.value && operationFields(active.value, draft.value))
  const invalid = computed(() => draft.value?.args.findIndex((arg, index) =>
    !matchesArgument(arg, fields.value?.[index].input, props.reading)))
  const valid = computed(() => !!target.value && !loading.value && !unavailable.value && !!fields.value && invalid.value === -1)
  const dirty = computed(() => {
    if (!props.initial && !draft.value && target.value?.id === SUBJECT && !target.value.related) return false
    return !isEqual(draft.value, props.initial) || (!!target.value && !isEqual(target.value, props.initial?.target))
  })
  function argument(field: Option['fields'][number], member?: string): Argument {
    const choice = field.choices.find(item => item.id === member) || field.choices[0]
    return { name: choice.name!, unit: choice.valueType.unit, path: field.nested ? [field.key, choice.id] : [field.key] }
  }
  function choose(option: Option) {
    if (!target.value || (option === active.value && fields.value)) return
    draft.value = { target: target.value, name: option.name, provider: option.provider, capability: option.capability,
      completion: option.completion,
      args: option.fields.map(field => argument(field)) }
  }
  function changeField(index: number, member: string) {
    const field = fields.value?.[index]
    if (draft.value && field) draft.value.args[index] = argument(field, member)
  }
  function setValue(arg: Argument, value: unknown) {
    delete arg.reading
    const field = fields.value?.find(item => item.key === arg.path[0])?.input
    const spec = field?.valueType
    if (spec?.unit) arg.unit = spec.unit
    else delete arg.unit
    if ((spec?.type === 'long' || spec?.type === 'decimal') && typeof value === 'string' && isNumber(value) && isSafeNumber(value))
      value = Number(value)
    const label = spec && scalarLabel(spec, value)
    if (label) arg.valueLabel = label
    else delete arg.valueLabel
    arg.value = typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' ? value : undefined
  }
  function useReading(arg: Argument) {
    delete arg.value
    delete arg.valueLabel
    arg.reading = props.reading
  }
  watch(options, items => {
    if (!draft.value && items.length === 1) choose(items[0])
  })
  return { target, options, draft, choose, active, dirty, valid, invalid, fields,
    loading, unavailable, refresh: () => attempt.value++, changeField, setValue, useReading }
}
