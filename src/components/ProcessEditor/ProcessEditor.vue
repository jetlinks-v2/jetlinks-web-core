<script setup lang="ts">
import { computed, ref } from 'vue'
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
        <div v-for="(step, index) in adding ? [...steps, undefined] : steps" :key="index" class="process-step">
          <span v-if="index || prefix" class="process-connector">{{ index ? t('components.ProcessEditor.after') : prefix }}</span>
          <div class="process-body">
            <OperationEditor v-if="editing === index && editable" :incomplete="editor.incomplete.value" :unit-label="unitLabel" :initial="step" :word="word" :target="target" :reading="reading"
              @draft="editor.pending.value = $event" @cancel="editing = undefined" @apply="editor.apply" />
            <template v-else-if="step">
              <OperationSentence :subject-name="target?.name" :unit-label="unitLabel" :step="step" :disabled="!editable || editing !== undefined" @edit="edit(index, $event)" />
              <a-dropdown v-if="editable && editing === undefined" :trigger="['click']">
                <a-button type="text" size="small" :aria-label="t('components.ProcessEditor.more')"><AIcon type="EllipsisOutlined" /></a-button>
                <template #overlay>
                  <a-menu>
                    <a-menu-item v-if="index" @click="editor.move(index, -1)">{{ t('components.ProcessEditor.up') }}</a-menu-item>
                    <a-menu-item v-if="index < steps.length - 1" @click="editor.move(index, 1)">{{ t('components.ProcessEditor.down') }}</a-menu-item>
                    <a-menu-item danger @click="editor.remove(index)">{{ t('components.ProcessEditor.delete') }}</a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </template>
          </div>
        </div>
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
.process-editor { min-width: 0; padding: 16px; border-radius: var(--radius-jet-sm, 8px); border: 1px solid var(--jet-theme-border-color-1, var(--ant-color-border-secondary)); }
.process-sentence { overflow-wrap: anywhere; line-height: 2.2; font-size: 16px; }
.process-step { display: flex; align-items: baseline; gap: 4px; }
.process-body { min-width: 0; flex: 1; }
.process-connector { flex: none; }
.process-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.process-tools:empty { display: none; }
.process-tools.pending { display: none; }
.process-advanced { margin-inline-start: auto; color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); }
.operation-settings { display: grid; gap: 10px; }
.operation-validity { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
</style>
