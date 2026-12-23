import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { loadCatalogs, groupIssue, matchesCondition, targetReader, targetSetKey, type TriggerObject } from './service'
import { MAX_NODES, flatten, processAction, readProcess, type Step, type Operation, type Reading, type Control } from './sequence'

export interface ProcessValue {
  config?: Record<string, unknown> & { template?: { id?: string }; reliable?: boolean; validForMillis?: number }
  options?: Record<string, unknown>
}

export interface StepDraft {
  dirty: boolean
  operation?: Step
}

export interface ProcessEditorOptions {
  current: Readonly<Ref<ProcessValue | undefined>>
  update: (value?: ProcessValue) => void
  target?: Readonly<Ref<TriggerObject | undefined>>
  reading?: Readonly<Ref<Reading | undefined>>
  supported?: Readonly<Ref<boolean>>
  hostReliable?: Readonly<Ref<boolean>>
  /** 仅能保存顺序动作的宿主保持默认关闭。 */
  conditions?: boolean
  templateId?: string
}

const followsAction = (step?: Step) => !!step && 'kind' in step && step.kind === 'wait' && step.fresh

/** 编辑器和排序共用同一分组。依赖新上报的等待跟随其前置动作，执行协议仍是两个步骤。 */
export function stepGroups(list: Step[]) {
  const groups: { step: Step; index: number }[][] = []
  list.forEach((step, index) => {
    const item = { step, index }
    if (followsAction(step) && index > 0 && !('kind' in list[index - 1])) groups[groups.length - 1].push(item)
    else groups.push([item])
  })
  return groups
}

/** 只编辑宿主草稿。保存前由宿主调用 validate，复核当前对象和最新能力。 */
export function useProcessEditor({
  current, update, target = shallowRef<TriggerObject>(), reading = shallowRef<Reading>(),
  supported = ref(true), hostReliable = ref(false), conditions = false, templateId,
}: ProcessEditorOptions) {
  const editing = ref<number>()
  const insertBefore = ref<number>()
  const pending = shallowRef<StepDraft>()
  const incomplete = ref(false)
  const dirty = computed(() => !!pending.value?.dirty)
  const parent = shallowRef<Step[]>()
  const kind = ref<Control['kind'] | 'action'>('action')
  watch(editing, index => {
    pending.value = undefined
    incomplete.value = false
    if (index === undefined) {
      insertBefore.value = undefined
      parent.value = undefined
      kind.value = 'action'
    }
  }, { flush: 'sync' })
  const blocks = computed(() => current.value ? readProcess(current.value.config, current.value.options) : [])
  const all = computed(() => blocks.value && flatten(blocks.value))
  const steps = computed(() => all.value?.filter((step): step is Operation => !('kind' in step)))
  const controls = computed(() => all.value?.filter((step): step is Control => 'kind' in step))
  const remaining = computed(() => MAX_NODES - 2 - (all.value?.length || 0)
    - (controls.value?.filter(step => step.kind === 'wait').length || 0))
  const editable = computed(() => supported.value && !!blocks.value && (conditions || !controls.value?.length))
  watch([current, editable], () => { editing.value = undefined }, { flush: 'sync' })
  const reliable = computed(() => current.value?.config?.reliable === true)
  // 能力预览只在目标集合改变时刷新。保存和启用必须独立读取最新声明。
  const preview = shallowRef<Awaited<ReturnType<typeof loadCatalogs>>>()
  const validationIssue = shallowRef<{ reason: string; index?: number; name?: string }>()
  watch([current, target, reading], () => { validationIssue.value = undefined }, { flush: 'sync' })
  const checking = ref(false)
  const issue = computed(() => {
    if (!hostReliable.value || !supported.value) return { reason: 'noHost' }
    if (controls.value?.length) return { reason: 'noLiveRecovery' }
    if (checking.value) return { reason: 'checking' }
    if (!steps.value || !preview.value) return { reason: 'catalogFailed' }
    return groupIssue(steps.value, preview.value, reading.value, true)
  })
  const canSubmitReliably = computed(() => !issue.value)
  watch(() => hostReliable.value && editable.value && !controls.value?.length && steps.value?.length && JSON.stringify([targetSetKey(steps.value), target.value]), async (targets, _, onCleanup) => {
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
  function begin(list: Step[], index: number, type: typeof kind.value, before?: number) {
    // 新步骤沿用尾部的草稿位置。只在确认时插入同级组之间，不拆开动作和等待。
    if (before !== undefined && (index !== list.length || !list[before] || followsAction(list[before]))) return
    if (index === list.length && remaining.value < (type === 'wait' || type === 'branch' ? 2 : 1)) return
    if (!editable.value || editing.value !== undefined || (type !== 'action' && (!conditions || reliable.value))) return
    insertBefore.value = before
    parent.value = list
    kind.value = type
    editing.value = index
  }
  function replace(list: Step[], next: Step[]) {
    if (!editable.value || !blocks.value) return
    // 每次只替换正在编辑的同级列表，不把其他分支挪到主线上。
    function rewrite(items: Step[]): Step[] {
      if (items === list) return next
      return items.map(step => 'kind' in step && step.kind === 'branch'
        ? { ...step, whenTrue: rewrite(step.whenTrue), whenFalse: rewrite(step.whenFalse) } : step)
    }
    const root = rewrite(blocks.value)
    const config = current.value?.config
    if (!root.length) update()
    else {
      const action = processAction(root, config?.reliable, config?.validForMillis, config?.template?.id ?? templateId)
      update({ config: action.config, options: { ...current.value?.options, ...action.options } })
    }
    editing.value = undefined
  }
  function apply(operation: Step) {
    const list = parent.value || blocks.value
    if (!list || editing.value === undefined || editing.value > list.length) return
    if ('kind' in operation && (!conditions || reliable.value)) return
    const index = insertBefore.value ?? editing.value
    const previous = list[index - 1]
    if (followsAction(operation) && (!previous || 'kind' in previous)) return
    if (insertBefore.value === undefined && 'kind' in operation && followsAction(list[index + 1])) return
    const next = [...list]
    next.splice(index, insertBefore.value === undefined ? 1 : 0, operation)
    replace(list, next)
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
  function move(index: number, by: number, list = blocks.value) {
    if (editing.value !== undefined || !list || !by) return
    const groups = stepGroups(list)
    const from = groups.findIndex(group => group.some(item => item.index === index))
    if (from < 0 || !groups[from + by]) return
    groups.splice(from + by, 0, ...groups.splice(from, 1))
    replace(list, groups.flat().map(item => item.step))
  }
  function remove(index: number, list = blocks.value) {
    if (editing.value !== undefined || !list?.[index] || followsAction(list[index + 1])) return
    replace(list, list.filter((_, i) => i !== index))
  }
  async function validate(read = targetReader(target.value)) {
    if (editing.value !== undefined) return false
    if (!current.value) return true
    if (!editable.value || !steps.value || !all.value || !controls.value) return false
    if (reliable.value && (!hostReliable.value || controls.value.length)) return false
    const group = steps.value
    const ordered = all.value
    const tests = controls.value
    try {
      const origin = target.value
      const source = reading.value
      const [catalogs, reference, checks] = await Promise.all([
        loadCatalogs(group, read),
        group.some(step => step.args.some(arg => arg.referenceType)) ? read.references(group) : -1,
        Promise.all(tests.map(async step => {
          if (step.kind === 'branch' && !step.whenTrue.length) return 'emptyBranch'
          if (!matchesCondition(step, await read.conditions(step.target))) return 'invalidCondition'
        })),
      ])
      if (editing.value !== undefined || origin !== target.value || source !== reading.value
        || group !== steps.value || !supported.value || (reliable.value && !hostReliable.value)) return false
      preview.value = catalogs
      const issue = groupIssue(group, catalogs, reading.value, reliable.value)
      const error = reference >= 0 && (!issue || reference < issue.index - 1)
        ? { reason: 'missingReference', index: reference + 1, name: group[reference].name } : issue
      const index = error ? ordered.indexOf(group[error.index - 1]) : Infinity
      const test = checks.findIndex(Boolean)
      const position = test < 0 ? Infinity : ordered.indexOf(tests[test])
      validationIssue.value = position < index
        ? { reason: checks[test]!, index: position + 1, name: tests[test].name }
        : error && { ...error, index: index + 1 }
      return !validationIssue.value
    } catch {
      if (group === steps.value) {
        preview.value = undefined
        validationIssue.value = { reason: 'catalogFailed' }
      }
      return false
    }
  }
  return { blocks, parent, kind, insertBefore, conditions, remaining, begin, editing, pending, incomplete, dirty, finishEditing, current, steps, supported, editable, target, reading, apply, move, remove, validate,
    reliable, canSubmitReliably, issue, validationIssue, checking, setReliable, setValidity }
}
