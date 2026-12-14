<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Alert, Button, Select, Space } from 'ant-design-vue'
import type { ConditionOptions, ExtensionCondition } from './schema'
import { conditionOf, membership, selectionOf, validSelection, type TypeOption } from './conditions'

const props = defineProps<{
  target: string; value?: ExtensionCondition | null; disabled?: boolean
  discover: (target: string) => Promise<ConditionOptions>
  listTypes: (page: number, search: string) => Promise<{ items: TypeOption[]; more: boolean }>
}>()
const emit = defineEmits<{ 'update:value': [value: ExtensionCondition | null]; blocked: [blocked: boolean] }>()
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { any: '符合任一类型', allTypes: '同时符合全部类型', label: '适用范围', all: '全部对象', member: '业务类型', choose: '选择业务类型', values: '输入属性值，回车确认', more: '更多类型',
    locked: '当前无法安全编辑此范围，已保留原条件并禁止保存。', retry: '重试', unavailable: '当前服务未开放条件设置' },
  en: { any: 'Any selected type', allTypes: 'All selected types', label: 'Applies to', all: 'All objects', member: 'Business type', choose: 'Select business types', values: 'Enter values and press Enter', more: 'More types',
    locked: 'Cannot edit this scope safely. Original conditions retained and saving disabled.', retry: 'Retry', unavailable: 'Conditions unavailable' },
} })
const options = shallowRef<ConditionOptions>()
const types = shallowRef<TypeOption[]>([])
const match = ref<'any' | 'all'>('any')
const kind = ref(''), values = ref<string[]>([]), failed = ref(false), locked = ref(false)
const loading = ref(false), searching = ref(false), more = ref(false)
let generation = 0, request = 0, page = 0, keyword = ''
const kinds = computed(() => [
  { value: '', label: t('all') },
  ...(options.value?.operators.includes(membership) ? [{ value: membership, label: t('member') }] : []),
  ...(options.value?.properties || []).map(value => ({ value, label: value })),
])
const choices = computed(() => types.value.map(item => ({ label: item.name + ' (' + item.id + ')', value: item.id })))
const blocked = computed(() => locked.value || (!!props.value && (loading.value || failed.value)) ||
  !validSelection(kind.value, values.value))
watch(blocked, value => emit('blocked', value), { immediate: true, flush: 'sync' })

function resetSearch() {
  request++
  searching.value = false
  more.value = false
  types.value = []
  page = 0
  keyword = ''
}
async function search(query = '', next = false) {
  const token = ++request
  searching.value = true
  const index = next ? page + 1 : 0
  try {
    const result = await props.listTypes(index, query)
    if (token !== request) return
    keyword = query; page = index; more.value = result.more
    const previous = next ? types.value : types.value.filter(item => values.value.includes(item.id))
    const items = result.items.filter(item => !item.objectTypes?.length || item.objectTypes.includes(props.target))
    types.value = [...new Map([...previous, ...items].map(item => [item.id, item])).values()]
  } catch {
    if (token === request) { failed.value = true; locked.value = true }
  } finally { if (token === request) searching.value = false }
}
async function init() {
  const token = ++generation
  resetSearch()
  loading.value = true; failed.value = false; locked.value = false
  options.value = undefined; kind.value = ''; values.value = []
  try {
    const result = await props.discover(props.target)
    if (token !== generation) return
    const selected = selectionOf(props.value, result)
    if (!selected) { locked.value = true; return }
    options.value = result; kind.value = selected.kind; values.value = selected.values; match.value = selected.match || 'any'
    if (kind.value === membership) await search()
  } catch {
    if (token === generation) { failed.value = true; locked.value = !!props.value }
  } finally { if (token === generation) loading.value = false }
}
function changeKind(value: unknown) {
  if (typeof value !== 'string') return
  if (props.disabled || locked.value) return
  resetSearch()
  kind.value = value; values.value = []; match.value = 'any'
  if (!value) emit('update:value', null)
  if (value === membership) void search()
}
function changeValues(next: unknown) {
  if (!Array.isArray(next) || !next.every(value => typeof value === 'string')) return
  if (props.disabled || locked.value) return
  values.value = next
  if (!blocked.value) emit('update:value', conditionOf({ kind: kind.value, values: next, match: match.value }, types.value, props.value))
}
watch(() => props.target, init, { immediate: true })
onBeforeUnmount(() => { generation++; request++ })
</script>

<template>
  <Alert v-if="locked || failed" type="warning" show-icon :message="t(locked ? 'locked' : 'unavailable')">
    <template #action><Button type="link" size="small" @click="init">{{ t('retry') }}</Button></template>
  </Alert>
  <Space v-else-if="kinds.length > 1" wrap>
    <span>{{ t('label') }}</span>
    <Select class="condition-kind" :aria-label="t('label')" :value="kind" :options="kinds" :disabled="disabled || loading" @change="changeKind" />
    <Select v-if="kind === membership" class="condition-values" mode="multiple" show-search :filter-option="false"
      :value="values" :options="choices" :loading="searching" :placeholder="t('choose')" :disabled="disabled"
      @search="search" @change="changeValues" />
    <Select v-if="kind === membership && values.length > 1" class="condition-kind" v-model:value="match"
      :options="[{ value: 'any', label: t('any') }, { value: 'all', label: t('allTypes') }]"
      :disabled="disabled" @change="changeValues(values)" />
    <Button v-if="kind === membership && more" :disabled="searching || disabled" @click="search(keyword, true)">{{ t('more') }}</Button>
    <Select v-if="kind && kind !== membership" class="condition-values" mode="tags" :value="values" :disabled="disabled"
      :placeholder="t('values')" @change="changeValues" />
  </Space>
</template>

<style scoped>
.condition-kind { min-width: 10rem; }
.condition-values { min-width: min(19rem, 70vw); }
</style>
