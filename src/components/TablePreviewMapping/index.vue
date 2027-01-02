<template>
  <div class="table-preview-mapping">
    <div class="file-row">
      <input ref="picker" type="file" accept=".csv,.xlsx" hidden @change="selectFile" />
      <a-button :loading="reading" :disabled="disabled || !scopeKey" @click="picker?.click()">
        {{ t('select') }}
      </a-button>
      <span v-if="table">{{ fileName }}</span>
      <a-button v-if="table" type="link" @click="clear">{{ t('clear') }}</a-button>
    </div>
    <div v-if="failed" role="alert">{{ t(failed) }}</div>
    <div v-else-if="table" role="status">
      {{ table.sheetName || 'CSV' }} · {{ t('range', { end: table.rows.length + 1 }) }}
      <span v-if="table.sheetCount > 1"> · {{ t('first') }}</span>
    </div>
    <div v-else>{{ t('local') }}</div>
    <template v-if="table">
      <div v-for="column in columns" :key="column.key" class="mapping-row">
        <span>{{ column.label }}{{ column.required ? ' *' : '' }}</span>
        <a-select
          :aria-label="column.label" :aria-required="column.required" :placeholder="t('choose')"
          :mode="column.multiple ? 'multiple' : undefined" allow-clear
          :value="column.multiple ? mapping[column.key] : mapping[column.key]?.[0]"
          :options="optionsFor(column.key)"
          @change="setColumn(column.key, $event)"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { readTableSource, type TableSource } from '../../utils/readTableFile'
import { matchTableColumns, validTableColumns, type TablePreviewColumn, type TablePreviewSelection } from './mapping'

const props = defineProps<{ columns: readonly TablePreviewColumn[]; scopeKey: string; disabled?: boolean }>()
const emit = defineEmits<{ change: [selection: TablePreviewSelection | undefined] }>()
const { t: translate } = useI18n()
const t = (key: string, params = {}) => translate('components.TablePreviewMapping.' + key, params)
const picker = ref<HTMLInputElement>()
const table = shallowRef<TableSource>()
const fileName = ref('')
const reading = ref(false)
const failed = ref('')
const mapping = shallowRef<Record<string, number[]>>({})
const headers = computed(() => table.value?.header.flatMap((name, value) =>
  name.trim() ? [{ label: (value + 1) + ' · ' + name, value }] : []) || [])
const optionsFor = (key: string) => headers.value.map(option => ({
  ...option, disabled: Object.entries(mapping.value).some(([target, values]) => target !== key && values.includes(option.value)),
}))

let revision = 0
function clear() {
  revision++
  table.value = undefined
  fileName.value = failed.value = ''
  reading.value = false
  mapping.value = {}
  emit('change', undefined)
}
function publish() {
  const source = table.value
  emit('change', source && !props.disabled && props.scopeKey && validTableColumns(source.header, props.columns, mapping.value)
    ? { table: source, fileName: fileName.value, mapping: mapping.value } : undefined)
}
function setColumn(key: string, value: unknown) {
  const indexes: unknown[] = value == null ? [] : Array.isArray(value) ? [...value] : [value]
  if (!indexes.every((index): index is number => typeof index === 'number')) {
    emit('change', undefined)
    return
  }
  mapping.value = { ...mapping.value, [key]: indexes }
  publish()
}
async function selectFile() {
  const file = picker.value?.files?.[0]
  if (!file || !picker.value || props.disabled || !props.scopeKey) return
  picker.value.value = ''
  clear()
  const current = revision
  reading.value = true
  try {
    const source = await readTableSource(file)
    if (revision !== current) return
    if (!source.rows.length) throw new Error('invalidFile')
    fileName.value = file.name
    table.value = source
    mapping.value = matchTableColumns(source.header, props.columns)
    publish()
  } catch (error) {
    if (revision === current) failed.value = error instanceof Error && error.message === 'tooMany' ? 'tooMany' : 'invalid'
  } finally {
    if (revision === current) reading.value = false
  }
}
watch([() => props.scopeKey, () => props.disabled, () => JSON.stringify(props.columns)], clear, { flush: 'sync' })
onBeforeUnmount(() => { revision++ })
</script>

<style scoped>
.table-preview-mapping { display: grid; gap: .625rem; color: var(--text-color-secondary); overflow-wrap: anywhere; }
.file-row { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.mapping-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); align-items: center; gap: .75rem; color: var(--text-color); }
</style>
