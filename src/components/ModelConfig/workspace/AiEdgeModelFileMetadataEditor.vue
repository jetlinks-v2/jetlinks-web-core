<template>
  <section class="ai-edge-file-metadata">
    <div class="ai-edge-file-metadata__heading">
      <div>
        <strong>{{ locale.metadata }}</strong>
        <div class="ai-edge-file-metadata__file" :title="name">
          {{ name || locale.fileName }}<span v-if="path">（{{ path }}）</span>
        </div>
      </div>
      <a-space size="small">
        <a-button v-if="mode === 'kv'" type="link" size="small" :disabled="disabled" @click="switchToText">
          {{ locale.metadataSwitchText }}
        </a-button>
        <a-button v-else type="link" size="small" :disabled="disabled" @click="switchToKv">
          {{ locale.metadataSwitchKv }}
        </a-button>
      </a-space>
    </div>
    <a-alert v-if="error" class="ai-edge-file-metadata__error" type="error" show-icon :message="error" />
    <template v-if="mode === 'kv'">
      <div v-if="!rows.length" class="ai-edge-file-metadata__empty">{{ locale.metadataUnconfigured }}</div>
      <div v-for="(row, index) in rows" :key="row.id" class="ai-edge-file-metadata__row">
        <a-input v-model:value="row.key" :disabled="disabled" :placeholder="locale.metadataKey" @input="syncMetadata" />
        <a-input v-model:value="row.value" :disabled="disabled" :placeholder="locale.metadataValue" @input="syncMetadata" />
        <a-button type="text" danger :disabled="disabled" :aria-label="locale.delete" @click="removeRow(index)">
          <AIcon type="DeleteOutlined" />
        </a-button>
      </div>
      <a-button type="dashed" block :disabled="disabled" @click="addRow">
        <AIcon type="PlusOutlined" />
        {{ locale.metadataAdd }}
      </a-button>
    </template>
    <a-textarea
      v-else
      v-model:value="textValue"
      :disabled="disabled"
      :auto-size="{ minRows: 7, maxRows: 16 }"
      :placeholder="locale.metadataPlaceholder"
      @input="syncMetadata"
    />
  </section>
</template>

<script setup lang="ts">
import { ref, watch, type PropType } from 'vue'
import type { LocaleText } from './types'

interface MetadataRow {
  id: number
  key: string
  value: string
  valueType: 'text' | 'json'
}

const props = defineProps({
  name: { type: String, default: '' },
  path: { type: String, default: '' },
  metadata: { type: String, default: undefined },
  locale: { type: Object as PropType<LocaleText>, required: true },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits<{
  (event: 'update:metadata', value?: string): void
  (event: 'valid', value: boolean): void
}>()

const mode = ref<'kv' | 'text'>('kv')
const rows = ref<MetadataRow[]>([])
const textValue = ref('')
const error = ref('')
let nextRowId = 1
let lastEmitted: string | undefined

function initialize(value?: string) {
  const source = value || ''
  error.value = ''
  lastEmitted = value
  if (!source.trim()) {
    mode.value = 'kv'
    rows.value = []
    textValue.value = ''
    return
  }
  try {
    const parsed = JSON.parse(source)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      mode.value = 'kv'
      rows.value = Object.entries(parsed).map(([key, item]) => {
        const displayed = displayValue(item)
        return {
          id: nextRowId++,
          key,
          value: displayed.value,
          valueType: displayed.valueType,
        }
      })
      textValue.value = ''
      return
    }
  } catch {
    // Keep non-JSON metadata in the text editor.
  }
  mode.value = 'text'
  rows.value = []
  textValue.value = source
}

function displayValue(value: unknown): Pick<MetadataRow, 'value' | 'valueType'> {
  return typeof value === 'string'
    ? { value, valueType: 'text' }
    : { value: JSON.stringify(value), valueType: 'json' }
}

function parseValue(row: Pick<MetadataRow, 'value' | 'valueType'>) {
  if (row.valueType === 'text') return row.value
  if (!row.value.trim()) return ''
  try {
    return JSON.parse(row.value)
  } catch {
    return row.value
  }
}

function serialize(showError = true, compact = false) {
  if (mode.value === 'text') {
    const source = textValue.value.trim()
    if (!source) return undefined
    if (!compact) return textValue.value
    try {
      return JSON.stringify(JSON.parse(source))
    } catch {
      return textValue.value
    }
  }
  const result: Record<string, unknown> = {}
  const keys = new Set<string>()
  for (const row of rows.value) {
    const key = row.key.trim()
    if (!key) {
      if (showError) error.value = props.locale.metadataKeyRequired
      return undefined
    }
    if (keys.has(key)) {
      if (showError) error.value = props.locale.metadataKeyDuplicate
      return undefined
    }
    keys.add(key)
    result[key] = parseValue(row)
  }
  error.value = ''
  return rows.value.length ? JSON.stringify(result, null, compact ? undefined : 2) : undefined
}

function syncMetadata() {
  error.value = ''
  const value = serialize(false)
  if (value === undefined && rows.value.length) return
  lastEmitted = value
  emit('update:metadata', value)
}

function validate() {
  error.value = ''
  const value = serialize(true, true)
  const valid = !error.value
  emit('valid', valid)
  if (valid) {
    lastEmitted = value
    emit('update:metadata', value)
  }
  return valid
}

function addRow() {
  rows.value.push({ id: nextRowId++, key: '', value: '', valueType: 'text' })
  syncMetadata()
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
  syncMetadata()
}

function switchToText() {
  const value = serialize(false)
  if (value === undefined && rows.value.length) return
  textValue.value = value || ''
  mode.value = 'text'
  error.value = ''
  syncMetadata()
}

function switchToKv() {
  const source = textValue.value.trim()
  if (!source) {
    mode.value = 'kv'
    rows.value = []
    error.value = ''
    syncMetadata()
    return
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch {
    return
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
  mode.value = 'kv'
  rows.value = Object.entries(parsed).map(([key, item]) => {
    const displayed = displayValue(item)
    return {
      id: nextRowId++,
      key,
      value: displayed.value,
      valueType: displayed.valueType,
    }
  })
  textValue.value = ''
  error.value = ''
  syncMetadata()
}

watch(() => props.metadata, value => {
  if (value !== lastEmitted) initialize(value)
})
watch(() => props.disabled, disabled => {
  if (disabled) error.value = ''
})
initialize(props.metadata)

defineExpose({ validate })
</script>

<style scoped lang="less">
.ai-edge-file-metadata {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.ai-edge-file-metadata__heading,
.ai-edge-file-metadata__row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.ai-edge-file-metadata__heading {
  justify-content: space-between;
}

.ai-edge-file-metadata__file {
  max-width: 100%;
  overflow: hidden;
  color: var(--ink-3);
  font-size: var(--fs-12);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-edge-file-metadata__row :deep(.ant-input) {
  flex: 1;
}

.ai-edge-file-metadata__row :deep(.ant-input:first-child) {
  max-width: 34%;
}

.ai-edge-file-metadata__empty {
  padding: var(--space-3);
  border: 1px dashed var(--line);
  color: var(--ink-3);
  text-align: center;
}

.ai-edge-file-metadata__error {
  margin-bottom: var(--space-1);
}
</style>
