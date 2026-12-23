<script setup lang="ts">
import { computed, ref } from 'vue'
import { VueDraggable, type DraggableEvent } from 'vue-draggable-plus'
import { useI18n } from 'vue-i18n'
import ProcessPhrase from './ProcessPhrase.vue'
import OperationEditor from './OperationEditor.vue'
import OperationSentence from './OperationSentence.vue'
import type { UnitLabel, Word } from './sentence'
import type { useProcessEditor } from './useProcessEditor'

const props = defineProps<{ prefix?: string; unitLabel?: UnitLabel; editor: ReturnType<typeof useProcessEditor> }>()
const { t } = useI18n()
const { current, steps, editing, editable, reliable, issue, checking, target, reading } = props.editor
const validForMillis = computed(() => current.value?.config?.validForMillis)
const adding = computed(() => editing.value === steps.value?.length && editing.value !== undefined)
const rows = computed(() => steps.value && adding.value ? [...steps.value, undefined] : steps.value || [])
const sortable = computed(() => editable.value && editing.value === undefined && rows.value.length > 1)
function reorder({ from: list, item, oldDraggableIndex: from, newDraggableIndex, originalEvent }: DraggableEvent & { originalEvent?: Event }) {
  if (!sortable.value || from == null) return
  // 拖过多行时占位动画可能尚未结束。原生 drop 已记录实际落点，无需按动画中的坐标再次命中。
  const target = originalEvent?.type === 'drop' && originalEvent.target
  const hit = target instanceof Element && target.closest('.process-step')
  const to = hit && hit !== item && hit.parentElement === list ? Array.from(list.children).indexOf(hit) : newDraggableIndex
  if (to != null && from !== to) props.editor.move(from, to - from)
}
const word = ref<Word>('target')
function edit(index: number, part: Word) {
  word.value = part
  editing.value = index
}
</script>

<template>
  <div class="process-editor">
    <div class="process-sentence">
      <slot name="before" :disabled="editing !== undefined" />
      <template v-if="steps">
        <span v-if="prefix && rows.length">{{ prefix }}</span>
        <VueDraggable v-if="rows.length" :model-value="rows" :disabled="!sortable" class="process-list"
          draggable=".process-step" handle=".process-grip" direction="vertical"
          ghost-class="process-ghost" :animation="150" @end="reorder">
          <div v-for="(step, index) in rows" :key="index" class="process-step" :class="{ 'is-editing': editing === index }">
            <span v-if="editable && rows.length > 1" class="process-grip" aria-hidden="true"
              :class="{ disabled: !sortable }" :title="sortable ? t('components.ProcessEditor.drag') : undefined">
              <AIcon type="HolderOutlined" />
            </span>
            <div class="process-body">
              <OperationEditor v-if="editing === index && editable" :incomplete="editor.incomplete.value" :unit-label="unitLabel" :initial="step" :word="word" :target="target" :reading="reading"
                @draft="editor.pending.value = $event" @cancel="editing = undefined" @apply="editor.apply" />
              <div v-else-if="step" class="process-read">
                <div><OperationSentence :subject-name="target?.name" :unit-label="unitLabel" :step="step" :disabled="!editable || editing !== undefined" @edit="edit(index, $event)" /></div>
                <a-dropdown v-if="editable && editing === undefined" :trigger="['click']">
                  <a-button class="process-more" type="text" size="small" :aria-label="t('components.ProcessEditor.more')"><AIcon type="EllipsisOutlined" /></a-button>
                  <template #overlay>
                    <a-menu>
                      <a-menu-item v-if="index" @click="editor.move(index, -1)">{{ t('components.ProcessEditor.up') }}</a-menu-item>
                      <a-menu-item v-if="index < steps.length - 1" @click="editor.move(index, 1)">{{ t('components.ProcessEditor.down') }}</a-menu-item>
                      <a-menu-item danger @click="editor.remove(index)">{{ t('components.ProcessEditor.delete') }}</a-menu-item>
                    </a-menu>
                  </template>
                </a-dropdown>
              </div>
            </div>
          </div>
        </VueDraggable>
        <ProcessPhrase v-if="editable && !steps.length && !adding"
          :prefix="prefix" :text="t('components.ProcessEditor.add')" @edit="edit(0, 'target')" />
      </template>
    </div>
    <a-alert v-if="!editable" type="warning" show-icon :message="t('components.ProcessEditor.unavailable')" />
    <div class="process-tools" :inert="editing !== undefined || undefined" :class="{ pending: editing !== undefined }">
      <slot name="tools" />
      <a-button v-if="editable && steps?.length" type="link" size="small" @click="edit(steps.length, 'target')">
        <AIcon type="PlusOutlined" />{{ t('components.ProcessEditor.add') }}
      </a-button>
      <a-popover v-if="steps?.length && (reliable || (editable && issue?.reason !== 'noHost'))" trigger="click" placement="bottomRight">
        <template #content>
          <div class="operation-settings">
            <a-tooltip :title="issue && !reliable ? t('components.ProcessEditor.' + issue.reason, issue) : t('components.ProcessEditor.reliableHelp')">
              <span>
                <a-checkbox :checked="reliable" :disabled="!editable || (!reliable && !!issue)" @update:checked="editor.setReliable($event)">
                  {{ t('components.ProcessEditor.reliable') }}
                </a-checkbox>
              </span>
            </a-tooltip>
            <label v-if="editable && reliable" class="operation-validity">
              {{ t('components.ProcessEditor.validity') }}
              <a-input-number :value="validForMillis === undefined ? null : validForMillis / 1000" :min="0.001" :precision="3"
                :placeholder="t('components.ProcessEditor.noDeadline')" @update:value="editor.setValidity($event)" />
            </label>
          </div>
        </template>
        <a-button type="text" size="small" class="process-advanced">
          <AIcon type="SettingOutlined" /> {{ t('components.ProcessEditor.advanced') }}
        </a-button>
      </a-popover>
    </div>
    <a-alert v-if="!reliable && editor.validationIssue.value && editing === undefined" show-icon type="warning"
      :message="t('components.ProcessEditor.' + editor.validationIssue.value.reason, editor.validationIssue.value)" />
    <a-alert v-if="reliable && issue && !checking" show-icon type="warning"
      :message="t('components.ProcessEditor.' + issue.reason, issue)"
      :description="t('components.ProcessEditor.reliableUnavailable')" />
  </div>
</template>

<style scoped>
.process-editor { min-width: 0; --step-controls: 52px; --step-line: 36px; }
.process-sentence { overflow-wrap: anywhere; line-height: var(--step-line); font-size: 16px; }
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
.process-grip:active { cursor: grabbing; }
.process-grip.disabled { visibility: hidden; }
.process-ghost { background: var(--jet-theme-primary-soft, var(--ant-color-primary-bg)); border-style: dashed; }
.process-ghost > * { visibility: hidden; }
.process-body { min-width: 0; flex: 1; }
.process-read { display: grid; grid-template-columns: minmax(0, 1fr) var(--step-controls); gap: 4px; align-items: start; }
.process-more { justify-self: end; margin-top: calc((var(--step-line) - 24px) / 2); }
.process-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.process-tools:empty { display: none; }
.process-tools.pending { visibility: hidden; }
.process-advanced { margin-inline-start: auto; color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); }
.operation-settings { display: grid; gap: 10px; }
.operation-validity { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
</style>
