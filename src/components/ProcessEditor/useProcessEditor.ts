import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { loadCatalogs, groupIssue, targetReader, targetSetKey, type TriggerObject } from './service'
import { readSequence, sequenceAction, type Operation, type Reading } from './sequence'

export interface ProcessValue {
  config?: Record<string, unknown> & { template?: { id?: string }; reliable?: boolean; validForMillis?: number }
  options?: Record<string, unknown>
}

export interface StepDraft {
  dirty: boolean
  operation?: Operation
}

export interface ProcessEditorOptions {
  current: Readonly<Ref<ProcessValue | undefined>>
  update: (value?: ProcessValue) => void
  target?: Readonly<Ref<TriggerObject | undefined>>
  reading?: Readonly<Ref<Reading | undefined>>
  supported?: Readonly<Ref<boolean>>
  hostReliable?: Readonly<Ref<boolean>>
  templateId?: string
}

/** 只编辑宿主草稿。保存前由宿主调用 validate，复核当前对象和最新能力。 */
export function useProcessEditor({
  current, update, target = shallowRef<TriggerObject>(), reading = shallowRef<Reading>(),
  supported = ref(true), hostReliable = ref(false), templateId,
}: ProcessEditorOptions) {
  const editing = ref<number>()
  const pending = shallowRef<StepDraft>()
  const incomplete = ref(false)
  const dirty = computed(() => !!pending.value?.dirty)
  watch(editing, () => { pending.value = undefined; incomplete.value = false }, { flush: 'sync' })
  const steps = computed(() => current.value ? readSequence(current.value.config, current.value.options) : [])
  const editable = computed(() => supported.value && !!steps.value)
  watch([current, editable], () => { editing.value = undefined }, { flush: 'sync' })
  const reliable = computed(() => current.value?.config?.reliable === true)
  // 能力预览只在目标集合改变时刷新。保存和启用必须独立读取最新声明。
  const preview = shallowRef<Awaited<ReturnType<typeof loadCatalogs>>>()
  const validationIssue = shallowRef<{ reason: string; index?: number; name?: string }>()
  watch([current, target, reading], () => { validationIssue.value = undefined }, { flush: 'sync' })
  const checking = ref(false)
  const issue = computed(() => {
    if (!hostReliable.value || !supported.value) return { reason: 'noHost' }
    if (checking.value) return { reason: 'checking' }
    if (!steps.value || !preview.value) return { reason: 'catalogFailed' }
    return groupIssue(steps.value, preview.value, reading.value, true)
  })
  const canSubmitReliably = computed(() => !issue.value)
  watch(() => hostReliable.value && supported.value && steps.value?.length && JSON.stringify([targetSetKey(steps.value), target.value]), async (targets, _, onCleanup) => {
    preview.value = undefined
    checking.value = false
    if (!targets || !steps.value) return
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    checking.value = true
    try {
      const catalogs = await loadCatalogs(steps.value, targetReader(target.value, controller.signal))
      if (!controller.signal.aborted) preview.value = catalogs
    } catch {
      // 读取失败保留原有可靠选择，禁止静默降级。
    } finally {
      if (!controller.signal.aborted) checking.value = false
    }
  }, { immediate: true })
  function setReliable(checked: boolean) {
    if (!editable.value || !current.value?.config || (checked && !canSubmitReliably.value)) return
    const config = { ...current.value.config }
    if (checked) config.reliable = true
    else {
      delete config.reliable
      delete config.validForMillis
    }
    update({ ...current.value, config })
  }
  function setValidity(seconds?: number | null) {
    if (!editable.value || !current.value?.config || !reliable.value) return
    const config = { ...current.value.config }
    if (seconds == null) delete config.validForMillis
    else {
      const millis = Math.round(seconds * 1000)
      if (!Number.isSafeInteger(millis) || millis <= 0) return
      config.validForMillis = millis
    }
    update({ ...current.value, config })
  }
  function replace(next: Operation[]) {
    if (!editable.value) return
    const config = current.value?.config
    if (!next.length) update()
    else {
      const action = sequenceAction(next, config?.reliable, config?.validForMillis, config?.template?.id ?? templateId)
      update({ config: action.config, options: { ...current.value?.options, ...action.options } })
    }
    editing.value = undefined
  }
  function apply(operation: Operation) {
    if (!steps.value || editing.value === undefined || editing.value > steps.value.length) return
    const next = [...steps.value]
    next[editing.value] = operation
    replace(next)
  }
  function finishEditing() {
    if (editing.value === undefined) return true
    if (!pending.value?.operation) {
      incomplete.value = true
      return false
    }
    if (dirty.value) apply(pending.value.operation)
    else editing.value = undefined
    return editing.value === undefined
  }
  function move(index: number, by: number) {
    const next = [...(steps.value || [])]
    if (editing.value !== undefined || !next[index] || !next[index + by]) return
    next.splice(index + by, 0, ...next.splice(index, 1))
    replace(next)
  }
  function remove(index: number) {
    if (editing.value === undefined && steps.value?.[index]) replace(steps.value.filter((_, i) => i !== index))
  }
  async function validate(read = targetReader(target.value)) {
    if (editing.value !== undefined) return false
    if (!current.value) return true
    if (!supported.value || !steps.value) return false
    if (reliable.value && !hostReliable.value) return false
    const group = steps.value
    try {
      const origin = target.value
      const source = reading.value
      const catalogs = await loadCatalogs(group, read)
      if (editing.value !== undefined || origin !== target.value || source !== reading.value
        || group !== steps.value || !supported.value || (reliable.value && !hostReliable.value)) return false
      preview.value = catalogs
      validationIssue.value = groupIssue(group, catalogs, reading.value, reliable.value)
      return !validationIssue.value
    } catch {
      if (group === steps.value) {
        preview.value = undefined
        validationIssue.value = { reason: 'catalogFailed' }
      }
      return false
    }
  }
  return { editing, pending, incomplete, dirty, finishEditing, current, steps, supported, editable, target, reading, apply, move, remove, validate,
    reliable, canSubmitReliably, issue, validationIssue, checking, setReliable, setValidity }
}
