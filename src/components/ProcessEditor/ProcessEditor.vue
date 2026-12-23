<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import OperationEditor from './OperationEditor.vue'
import { operationText } from './sequence'
import type { useProcessEditor } from './useProcessEditor'

const props = defineProps<{ editor: ReturnType<typeof useProcessEditor> }>()
const { t } = useI18n()
const { current, steps, editing, editable, reliable, issue, checking, target, reading } = props.editor
const validForMillis = computed(() => current.value?.config?.validForMillis)
const adding = computed(() => editing.value === steps.value?.length && editing.value !== undefined)
</script>

<template>
  <a-alert v-if="!editable" type="warning" show-icon :message="t('components.ProcessEditor.unavailable')" />
  <ol v-if="steps && (steps.length || adding)" class="operation-list">
    <li v-for="(step, index) in adding ? [...steps, undefined] : steps" :key="index" :class="{ 'is-editing': editing === index }">
      <span class="operation-index">{{ index + 1 }}</span>
      <OperationEditor v-if="editing === index && editable" :initial="step" :target="target" :reading="reading"
        @cancel="editing = undefined" @apply="editor.apply" />
      <template v-else-if="step">
        <button type="button" class="operation-text" :disabled="!editable || editing !== undefined" @click="editing = index">
          {{ operationText(step, t) }}
        </button>
        <div v-if="editable && editing === undefined" class="operation-controls">
          <a-button v-if="steps.length > 1" type="text" :disabled="!index" :aria-label="t('components.ProcessEditor.up')" @click="editor.move(index, -1)"><AIcon type="ArrowUpOutlined" /></a-button>
          <a-button v-if="steps.length > 1" type="text" :disabled="index === steps.length - 1" :aria-label="t('components.ProcessEditor.down')" @click="editor.move(index, 1)"><AIcon type="ArrowDownOutlined" /></a-button>
          <a-button type="text" :aria-label="t('components.ProcessEditor.edit')" @click="editing = index"><AIcon type="EditOutlined" /></a-button>
          <a-button type="text" danger :aria-label="t('components.ProcessEditor.delete')" @click="editor.remove(index)"><AIcon type="DeleteOutlined" /></a-button>
        </div>
      </template>
    </li>
  </ol>
  <a-button v-if="editable && steps && editing === undefined" class="operation-add" block type="dashed" @click="editing = steps.length">
    <AIcon type="PlusOutlined" /> {{ t('components.ProcessEditor.add') }}
  </a-button>
  <section v-if="editing === undefined && steps?.length && (reliable || (editable && issue?.reason !== 'noHost'))" class="operation-reliable">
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
    <a-alert v-if="reliable && issue && !checking" show-icon type="warning"
      :message="t('components.ProcessEditor.' + issue.reason, issue)"
      :description="t('components.ProcessEditor.reliableUnavailable')" />
  </section>
</template>

<style scoped>
.operation-list { display: grid; gap: 8px; list-style: none; padding: 0; margin: 0; }
.operation-list li { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; border: 1px solid var(--jet-theme-border-color-1, var(--ant-color-border-secondary)); border-radius: 6px; padding: 12px; }
.operation-index { display: grid; place-items: center; flex: none; width: 24px; height: 24px; border-radius: 50%; color: var(--jet-theme-primary, var(--ant-color-primary)); background: var(--jet-theme-primary-soft, var(--ant-color-primary-bg)); }
.operation-text { padding: 0; color: inherit; flex: 1 1 180px; text-align: start; min-width: 0; background: none; border: 0; cursor: pointer; overflow-wrap: anywhere; line-height: 1.7; }
.operation-controls { margin-inline-start: auto; }
.operation-controls :deep(.ant-btn) { padding: 0; width: 32px; }
.operation-reliable { display: grid; gap: 6px; margin-block: 12px; }
.operation-settings, .operation-validity { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.operation-validity :deep(.ant-input-number) { width: 150px; }
.operation-settings { gap: 16px; }
.operation-list .is-editing { border-color: var(--jet-theme-primary-2, var(--ant-color-primary-border)); padding: 12px; align-items: flex-start; flex-wrap: nowrap; gap: 12px; }
.operation-list + .operation-add { margin-top: 12px; }
.operation-text:disabled { cursor: default; }
.operation-text:enabled:hover { color: var(--jet-theme-primary, var(--ant-color-primary)); }
</style>
