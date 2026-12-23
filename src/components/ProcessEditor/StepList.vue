<script setup lang="ts">
import { Modal } from 'ant-design-vue'
import { computed, ref } from 'vue'
import { VueDraggable, type DraggableEvent } from 'vue-draggable-plus'
import { useI18n } from 'vue-i18n'
import ConditionSentence, { type ConditionWord } from './ConditionSentence.vue'
import StepAdd from './StepAdd.vue'
import { flatten, type Step, type Control } from './sequence'
import OperationEditor from './OperationEditor.vue'
import OperationSentence from './OperationSentence.vue'
import type { UnitLabel, Word } from './sentence'
import { stepGroups, type useProcessEditor } from './useProcessEditor'

const props = withDefaults(defineProps<{
  list: Step[]
  labels: Map<Step, Step>
  editor: ReturnType<typeof useProcessEditor>
  unitLabel?: UnitLabel
  depth?: number
  arm?: 'whenTrue' | 'whenFalse'
}>(), { depth: 1 })
const { t } = useI18n()
const { editing, parent, kind, editable, target, reading, insertBefore } = props.editor
const display = <T extends Step>(step: T) => (props.labels.get(step) || step) as T
const active = computed(() => parent.value === props.list ? editing.value : undefined)
const rows = computed(() => {
  const groups: { step?: Step; index: number }[][] = stepGroups(props.list)
  if (active.value === props.list.length) {
    const position = groups.findIndex(group => group[0].index === insertBefore.value)
    groups.splice(position < 0 ? groups.length : position, 0, [{ index: props.list.length }])
  }
  return groups
})
const available = computed(() => editable.value && editing.value === undefined)
const sortable = computed(() => available.value && rows.value.length > 1)
const single = computed(() => props.arm && rows.value.length === 1 && rows.value[0].length === 1
  && (props.list.length ? !('kind' in props.list[0]) : kind.value === 'action'))
// 只由 move 更新步骤。按真实兄弟节点复位，保留 Vue 列表末尾的文本锚点。
let nextSibling: ChildNode | null = null
function rememberPosition({ item }: DraggableEvent) {
  nextSibling = item.nextSibling
}
function restorePosition({ from, item }: DraggableEvent) {
  if (!nextSibling || nextSibling.parentNode === from) from.insertBefore(item, nextSibling)
}
function reorder(event: DraggableEvent & { originalEvent?: Event }) {
  nextSibling = null
  const { from, to, item, oldDraggableIndex: start, newDraggableIndex, originalEvent } = event
  if (!sortable.value || from !== to || start == null || !rows.value[start]) return
  // 快速跨行时动画可能仍在换位。原生投放按命中的同级块取原顺序，触摸和占位块沿用排序器落点。
  const hit = originalEvent?.type === 'drop' && originalEvent.target
  let end = newDraggableIndex
  if (hit instanceof Element) {
    if (!from.contains(hit)) return
    const block = Array.from(from.children).find(child => child.contains(hit))
    if (block instanceof HTMLElement && block !== item) end = Number(block.dataset.position)
  }
  if (end != null && rows.value[end] && start !== end) props.editor.move(rows.value[start][0].index, end - start, props.list)
}
function remove(index: number) {
  const list = props.list, step = list[index]
  if (!('kind' in step) || step.kind !== 'branch') return props.editor.remove(index, list)
  const count = flatten([step]).length - 1
  if (!count) return props.editor.remove(index, list)
  Modal.confirm({
    title: t('components.ProcessEditor.deleteBranch', { count }),
    okText: t('components.ProcessEditor.delete'), okType: 'danger', cancelText: t('components.ProcessEditor.cancel'),
    onOk: () => { if (props.list === list) props.editor.remove(index, list) },
  })
}
const word = ref<Word>('target')
const testWord = ref<ConditionWord>('target')
function edit(index: number, part: Word) {
  word.value = part
  props.editor.begin(props.list, index, 'action')
}
function editTest(index: number, type: Control['kind'], part: ConditionWord) {
  testWord.value = part
  props.editor.begin(props.list, index, type)
}
function previousAction(index: number) {
  const previous = props.list[(active.value === index ? insertBefore.value ?? index : index) - 1]
  return previous && !('kind' in previous)
}
</script>

<template>
  <div class="step-list" :class="{ nested: arm, single, empty: !rows.length }">
    <div v-if="arm && rows.length" class="arm-title">
      {{ t('components.ProcessEditor.' + (single && arm === 'whenTrue' ? 'then' : arm)) }}
      <StepAdd v-if="!single && list.length" :list="list" :arm="arm" :editor="editor" :depth="depth" />
    </div>
    <VueDraggable v-if="rows.length" :model-value="rows" :disabled="!sortable" class="process-list"
      draggable=">.process-step" :handle="'.process-grip-' + depth" direction="vertical"
      ghost-class="process-ghost" :animation="150" @start="rememberPosition" :custom-update="restorePosition" @end="reorder">
      <div v-for="(group, position) in rows" :key="position" :data-position="position" class="process-step" :class="{ 'is-editing': group.some(item => item.index === active) }">
        <span v-if="position > 0 && available && editor.conditions && editor.remaining.value > 0" class="insert-step">
          <StepAdd :list="list" :before="group[0].index" :editor="editor" :depth="depth" />
        </span>
        <span v-if="editable && rows.length > 1" class="process-grip" :class="['process-grip-' + depth, { disabled: !sortable }]" aria-hidden="true"
          :title="t('components.ProcessEditor.drag')">
          <AIcon type="HolderOutlined" />
        </span>
        <div class="process-body">
          <div v-for="{ step, index } in group" :key="index" class="process-line">
            <div :class="{ 'process-read': active !== index }">
              <ConditionSentence v-if="(step && 'kind' in step) || (!step && kind !== 'action')" :key="String(active === index)"
                :initial="step && 'kind' in step ? active === index ? step : display(step) : undefined" :wait="step && 'kind' in step ? step.kind === 'wait' : kind === 'wait'"
                :target="target" :unit-label="unitLabel" :previous="previousAction(index)" :disabled="!available"
                :word="active === index ? (step ? testWord : 'target') : undefined" :incomplete="editor.incomplete.value"
                @draft="editor.pending.value = $event" @cancel="editing = undefined" @apply="editor.apply"
                @edit="editTest(index, step && 'kind' in step ? step.kind : 'branch', $event)">
                <span v-if="step && 'kind' in step && step.kind === 'branch' && !step.whenTrue.length && parent !== step.whenTrue
                  && editable && editor.remaining.value > 0" class="first-choice">
                  {{ t('components.ProcessEditor.thenLead') }}
                  <StepAdd :list="step.whenTrue" arm="whenTrue" :editor="editor" :depth="depth + 1" />
                </span>
              </ConditionSentence>
              <OperationEditor v-else-if="active === index && editable" :incomplete="editor.incomplete.value" :unit-label="unitLabel"
                :initial="step && !('kind' in step) ? step : undefined" :word="step ? word : 'target'" :target="target" :reading="reading"
                @draft="editor.pending.value = $event" @cancel="editing = undefined" @apply="editor.apply" />
              <div v-else-if="step && !('kind' in step)">
                <OperationSentence :subject-name="target?.name" :unit-label="unitLabel" :step="display(step)" :disabled="!available" @edit="edit(index, $event)" />
              </div>
              <div v-if="editable && active !== index" class="row-tools">
                <StepAdd v-if="single" :list="list" :arm="arm" :editor="editor" :depth="depth" />
                <a-dropdown :disabled="!available" :trigger="['click']">
                  <a-button class="process-more" :disabled="!available" type="text" size="small" :aria-label="t('components.ProcessEditor.more')"><AIcon type="EllipsisOutlined" /></a-button>
                  <template #overlay>
                    <a-menu>
                      <a-menu-item v-if="position > 0" @click="editor.move(index, -1, list)">{{ t('components.ProcessEditor.' + (group.length > 1 ? 'upTogether' : 'up')) }}</a-menu-item>
                      <a-menu-item v-if="position + 1 < rows.length" @click="editor.move(index, 1, list)">{{ t('components.ProcessEditor.' + (group.length > 1 ? 'downTogether' : 'down')) }}</a-menu-item>
                      <a-menu-item v-if="group.length === 1 || index !== group[0].index" danger @click="remove(index)">{{ t('components.ProcessEditor.delete') }}</a-menu-item>
                      <a-menu-item v-else disabled>{{ t('components.ProcessEditor.bound') }}</a-menu-item>
                    </a-menu>
                  </template>
                </a-dropdown>
              </div>
            </div>
            <template v-if="step && 'kind' in step && step.kind === 'branch'">
              <template v-for="side in (['whenTrue', 'whenFalse'] as const)" :key="side">
                <StepList v-if="step[side].length || parent === step[side] || (side === 'whenFalse' && step.whenTrue.length && editable)"
                  :list="step[side]" :labels="labels" :arm="side" :depth="depth + 1" :editor="editor" :unit-label="unitLabel" />
              </template>
            </template>
          </div>
        </div>
      </div>
    </VueDraggable>
    <StepAdd v-if="!arm || !rows.length" :list="list" :arm="arm" :editor="editor" :depth="depth" />
  </div>
</template>

<style scoped>
.step-list { min-width: 0; }
.first-choice { display: inline-flex; align-items: center; vertical-align: middle; gap: 4px; max-width: 100%; }
.nested { margin-top: 4px; }
.nested:not(.single, .empty) { padding-inline-start: 10px; border-inline-start: 2px solid var(--ant-color-primary-bg); }
.nested.empty { line-height: 26px; }
.arm-title { display: flex; align-items: center; gap: 4px; color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); font-size: 14px; }
.single { display: flex; align-items: flex-start; gap: 6px; }
.single > .arm-title { flex: none; font: inherit; font-weight: 500; color: inherit; }
.single > .process-list { flex: 1; min-width: 0; }
.single > .process-list > .process-step { padding: 0; border: none; }
.row-tools { display: flex; align-items: center; justify-content: flex-end; gap: 2px; height: var(--step-line); }
.insert-step {
  position: absolute; z-index: 1; top: -17px; inset-inline-start: 50%; transform: translateX(-50%); display: flex;
  border-radius: 50%; background: var(--jet-theme-bg-container, var(--ant-color-bg-container, #fff));
}
@media (hover: hover) {
  .insert-step:not(:hover, :focus-within) { opacity: 0; }
  .process-step:hover:not(:has(.process-step:hover)) > .insert-step { opacity: 1; }
}
.process-list { container-type: inline-size; display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr); }
.process-step {
  position: relative; display: flex; align-items: flex-start; gap: 6px; padding: 10px 12px;
  border-radius: var(--radius-jet-sm, 8px);
  border: 1px solid var(--jet-theme-border-color-1, var(--ant-color-border-secondary));
  background: var(--jet-theme-bg-container, var(--ant-color-bg-container, #fff));
}
@container (max-width: 480px) {
  .process-step { padding-inline: 8px; gap: 2px; }
}
.process-step.is-editing { border-color: var(--jet-theme-primary, var(--ant-color-primary)); }
.process-grip, .process-more { color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); }
.process-grip { flex: none; display: grid; place-items: center; width: 24px; height: var(--step-line); cursor: grab; touch-action: none; }
.process-grip.disabled { opacity: .45; cursor: default; }
.process-line + .process-line { margin-top: 6px; border-top: 1px solid var(--ant-color-border-secondary); padding-top: 6px; }
.process-grip:active { cursor: grabbing; }
.process-ghost { background: var(--jet-theme-primary-soft, var(--ant-color-primary-bg)); border-style: dashed; }
.process-ghost > * { visibility: hidden; }
.process-body { min-width: 0; flex: 1; }
.process-read { display: grid; grid-template-columns: minmax(0, 1fr) var(--step-controls); gap: 4px; align-items: start; }
</style>
