<script setup lang="ts">
import { computed, ref } from 'vue'
import { VueDraggable, type DraggableEvent } from 'vue-draggable-plus'
import { useI18n } from 'vue-i18n'
import ConditionSentence, { type ConditionWord } from './ConditionSentence.vue'
import { MAX_DEPTH, type Step, type Control } from './sequence'
import OperationEditor from './OperationEditor.vue'
import OperationSentence from './OperationSentence.vue'
import type { UnitLabel, Word } from './sentence'
import { stepGroups, type useProcessEditor } from './useProcessEditor'


const props = withDefaults(defineProps<{
  list: Step[]
  editor: ReturnType<typeof useProcessEditor>
  unitLabel?: UnitLabel
  depth?: number
  arm?: 'whenTrue' | 'whenFalse'
}>(), { depth: 1 })
const { t } = useI18n()
const { editing, parent, kind, editable, target, reading, reliable } = props.editor
const active = computed(() => parent.value === props.list ? editing.value : undefined)
const rows = computed(() => {
  const groups: { step?: Step; index: number }[][] = stepGroups(props.list)
  if (active.value === props.list.length) groups.push([{ index: props.list.length }])
  return groups
})
const available = computed(() => editable.value && editing.value === undefined)
const sortable = computed(() => available.value && rows.value.length > 1)
const addLabel = computed(() => {
  if (props.arm && !props.list.length) return props.arm + 'Add'
  return props.list.some(step => 'kind' in step && step.kind === 'branch') ? 'addAfter' : 'addStep'
})
function reorder({ from: list, item, oldDraggableIndex: from, newDraggableIndex, originalEvent }: DraggableEvent & { originalEvent?: Event }) {
  if (!sortable.value || from == null) return
  // 拖过多行时占位动画可能尚未结束。原生 drop 已记录实际落点，无需按动画中的坐标再次命中。
  const target = originalEvent?.type === 'drop' && originalEvent.target
  const hit = target instanceof Element ? Array.from(list.children).findIndex(child => child !== item && child.contains(target)) : -1
  const to = hit >= 0 ? hit : newDraggableIndex
  if (to != null && from !== to) props.editor.move(rows.value[from][0].index, to - from, props.list)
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
  const previous = props.list[index - 1]
  return previous && !('kind' in previous)
}
</script>

<template>
  <div class="step-list" :class="{ nested: arm }">
    <div v-if="arm && rows.length" class="arm-title">{{ t('components.ProcessEditor.' + arm) }}</div>
    <VueDraggable v-if="rows.length" :model-value="rows" :disabled="!sortable" class="process-list"
      draggable=">.process-step" :handle="'.process-grip-' + depth" direction="vertical"
      ghost-class="process-ghost" :animation="150" @end="reorder">
      <div v-for="(group, position) in rows" :key="position" class="process-step" :class="{ 'is-editing': group.some(item => item.index === active) }">
        <span v-if="editable && rows.length > 1" class="process-grip" :class="['process-grip-' + depth, { disabled: !sortable }]" aria-hidden="true"
          :title="t('components.ProcessEditor.drag')">
          <AIcon type="HolderOutlined" />
        </span>
        <div class="process-body">
          <div v-for="{ step, index } in group" :key="index" class="process-line">
            <div :class="{ 'process-read': active !== index }">
              <ConditionSentence v-if="(step && 'kind' in step) || (!step && kind !== 'action')" :key="String(active === index)"
                :initial="step && 'kind' in step ? step : undefined" :wait="step && 'kind' in step ? step.kind === 'wait' : kind === 'wait'"
                :target="target" :unit-label="unitLabel" :previous="previousAction(index)" :disabled="!available"
                :word="active === index ? testWord : undefined" :incomplete="editor.incomplete.value"
                @draft="editor.pending.value = $event" @cancel="editing = undefined" @apply="editor.apply"
                @edit="editTest(index, step && 'kind' in step ? step.kind : 'branch', $event)" />
              <OperationEditor v-else-if="active === index && editable" :incomplete="editor.incomplete.value" :unit-label="unitLabel"
                :initial="step && !('kind' in step) ? step : undefined" :word="word" :target="target" :reading="reading"
                @draft="editor.pending.value = $event" @cancel="editing = undefined" @apply="editor.apply" />
              <div v-else-if="step && !('kind' in step)">
                <OperationSentence :subject-name="target?.name" :unit-label="unitLabel" :step="step" :disabled="!available" @edit="edit(index, $event)" />
              </div>
              <a-dropdown v-if="available" :trigger="['click']">
                <a-button class="process-more" type="text" size="small" :aria-label="t('components.ProcessEditor.more')"><AIcon type="EllipsisOutlined" /></a-button>
                <template #overlay>
                  <a-menu>
                    <a-menu-item v-if="position > 0" @click="editor.move(index, -1, list)">{{ t('components.ProcessEditor.' + (group.length > 1 ? 'upTogether' : 'up')) }}</a-menu-item>
                    <a-menu-item v-if="position + 1 < rows.length" @click="editor.move(index, 1, list)">{{ t('components.ProcessEditor.' + (group.length > 1 ? 'downTogether' : 'down')) }}</a-menu-item>
                    <a-menu-item v-if="group.length === 1 || index !== group[0].index" danger @click="editor.remove(index, list)">{{ t('components.ProcessEditor.delete') }}</a-menu-item>
                    <a-menu-item v-else disabled>{{ t('components.ProcessEditor.bound') }}</a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </div>
            <template v-if="step && 'kind' in step && step.kind === 'branch'">
              <StepList v-for="side in (['whenTrue', 'whenFalse'] as const)" :key="side" :list="step[side]" :arm="side"
                :depth="depth + 1" :editor="editor" :unit-label="unitLabel" />
            </template>
          </div>
        </div>
      </div>
    </VueDraggable>
    <a-dropdown v-if="editor.conditions && available && editor.remaining.value > 0" :trigger="['click']" placement="bottomLeft">
      <a-button type="link" size="small" class="add-step">
        <AIcon type="PlusOutlined" />{{ t('components.ProcessEditor.' + addLabel) }}
      </a-button>
      <template #overlay>
        <a-menu>
          <a-menu-item @click="edit(list.length, 'target')">{{ t('components.ProcessEditor.add') }}</a-menu-item>
          <template v-if="!reliable && depth < MAX_DEPTH && editor.remaining.value >= 2">
            <a-menu-item @click="editTest(list.length, 'branch', 'target')">{{ t('components.ProcessEditor.branch') }}</a-menu-item>
            <a-menu-item @click="editTest(list.length, 'wait', 'target')">{{ t('components.ProcessEditor.wait') }}</a-menu-item>
          </template>
        </a-menu>
      </template>
    </a-dropdown>
  </div>
</template>

<style scoped>
.step-list { min-width: 0; }
.nested { border-inline-start: 2px solid var(--ant-color-primary-bg); padding-inline-start: 10px; margin-top: 6px; }
.nested:empty { display: none; }
.arm-title { font-size: 14px; color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); }
.add-step { padding-inline: 2px; }
.process-list { container-type: inline-size; display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr); }
.process-step {
  display: flex; align-items: flex-start; gap: 6px; padding: 10px 12px;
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
.process-grip.disabled { visibility: hidden; }
.process-line + .process-line { margin-top: 6px; border-top: 1px solid var(--ant-color-border-secondary); padding-top: 6px; }
.process-grip:active { cursor: grabbing; }
.process-ghost { background: var(--jet-theme-primary-soft, var(--ant-color-primary-bg)); border-style: dashed; }
.process-ghost > * { visibility: hidden; }
.process-body { min-width: 0; flex: 1; }
.process-read { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px; align-items: start; }
.process-more { justify-self: end; margin-top: calc((var(--step-line) - 24px) / 2); }
</style>
