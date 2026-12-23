<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { flatten, type Step } from './sequence'
import { targetReader } from './service'
import { useValueUnits } from '../../hooks/useValueUnit'
import { useI18n } from 'vue-i18n'
import ProcessPhrase from './ProcessPhrase.vue'
import StepList from './StepList.vue'
import type { UnitLabel } from './sentence'
import type { useProcessEditor } from './useProcessEditor'

const props = defineProps<{ prefix?: string; unitLabel?: UnitLabel; editor: ReturnType<typeof useProcessEditor> }>()
const { t, locale } = useI18n()
const units = useValueUnits()
if (!props.unitLabel) void units.load()
const { current, blocks, editing, editable, reliable, issue, checking } = props.editor
const labels = shallowRef(new Map<Step, Step>())
// 同一份草稿共用模型与有向目录。展示失败保留已存名称，保存始终重新校验。
watch([blocks, locale, props.editor.target], async ([list, , subject], _, cleanup) => {
  labels.value = new Map()
  if (!list?.length) return
  const request = new AbortController()
  cleanup(() => request.abort())
  const reader = targetReader(subject, request.signal)
  const rows = await Promise.all(flatten(list).map(async step =>
    [step, await reader.present(step).catch(() => step)] as const))
  if (!request.signal.aborted) labels.value = new Map(rows)
}, { immediate: true })
const validForMillis = computed(() => current.value?.config?.validForMillis)
</script>

<template>
  <div class="process-editor">
    <div class="process-sentence">
      <slot name="before" :disabled="editing !== undefined" />
      <template v-if="blocks">
        <span v-if="prefix && (blocks.length || editing !== undefined || editor.conditions)">{{ prefix }}</span>
        <StepList v-if="blocks.length || editing !== undefined || editor.conditions" :editor="editor" :list="blocks" :labels="labels" :unit-label="unitLabel || units.format" />
        <ProcessPhrase v-else-if="editable" :prefix="prefix" :text="t('components.ProcessEditor.add')" @edit="editor.begin(blocks, 0, 'action')" />
      </template>
    </div>
    <a-alert v-if="!editable" type="warning" show-icon :message="t('components.ProcessEditor.unavailable')" />
    <div class="process-tools" :inert="editing !== undefined || undefined" :class="{ pending: editing !== undefined }">
      <slot name="tools" />
      <a-button v-if="editable && !editor.conditions && blocks?.length && editor.remaining.value > 0" type="link" size="small" @click="editor.begin(blocks, blocks.length, 'action')">
        <AIcon type="PlusOutlined" />{{ t('components.ProcessEditor.add') }}
      </a-button>
      <a-popover v-if="blocks?.length && (reliable || (editable && issue?.reason !== 'noHost'))" trigger="click" placement="bottomRight">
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
              <a-input-number :value="validForMillis === undefined ? undefined : validForMillis / 1000" :min="0.001" :precision="3"
                :placeholder="t('components.ProcessEditor.noDeadline')" @update:value="editor.setValidity($event == null ? undefined : Number($event))" />
            </label>
          </div>
        </template>
        <a-button type="text" size="small" class="process-advanced">
          <AIcon type="SettingOutlined" /> {{ t('components.ProcessEditor.advanced') }}
        </a-button>
      </a-popover>
    </div>
    <a-alert v-if="(!reliable || !issue) && editor.validationIssue.value && editing === undefined" show-icon type="warning"
      :message="t('components.ProcessEditor.' + editor.validationIssue.value.reason, editor.validationIssue.value)" />
    <a-alert v-if="reliable && issue && !checking" show-icon type="warning"
      :message="t('components.ProcessEditor.' + issue.reason, issue)"
      :description="t('components.ProcessEditor.reliableUnavailable')" />
  </div>
</template>

<style scoped>
.process-editor { min-width: 0; --step-controls: 52px; --step-line: 36px; }
.process-sentence { overflow-wrap: anywhere; line-height: var(--step-line); font-size: 16px; }
.process-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.process-tools:empty { display: none; }
.process-tools.pending { visibility: hidden; }
.process-advanced { margin-inline-start: auto; color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); }
.operation-settings { display: grid; gap: 10px; }
.operation-validity { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
</style>
