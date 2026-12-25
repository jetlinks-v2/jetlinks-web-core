<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import ObjectReferenceList from '../ObjectOverview/ObjectReferenceList.vue'
import ObjectTypeIcon from '../IconValue/ObjectTypeIcon.vue'
import { RelationSelector, type RelationSelectorOptions, type VariableObjectSpec } from '../RelationSelector'
import { OBJECT_SELECTION_MAX_STEPS } from '../RelationSelector/path'
import { objectCapabilitiesApi } from '../../object-capability/api'
import type { ObjectCandidate } from '../../types/relation'
import { SUBJECT, targetSpec, type OperationTarget } from './sequence'
import { targetText } from './sentence'
import { reachableTargets, targetScope, type TargetPurpose, type TriggerObject } from './service'
import ProcessPhrase from './ProcessPhrase.vue'

const props = defineProps<{
  initial?: OperationTarget
  target?: TriggerObject
  inline?: boolean
  selecting?: boolean
  excludeSelected?: boolean
  purpose?: TargetPurpose
}>()
const emit = defineEmits<{ change: [target: OperationTarget]; browse: [open: boolean] }>()
const { t, locale } = useI18n()
const label = (key: string) => t('components.ProcessEditor.' + key)
const [DefineChoices, Choices] = createReusableTemplate()
const subject = computed(() => props.target && ({ ...props.target, id: SUBJECT, name: props.target.name || label('subject') }))
const current = shallowRef<OperationTarget | undefined>(props.initial || subject.value)
const root = shallowRef(current.value)
const page = ref<'related' | 'goals' | 'types' | 'objects'>(root.value ? 'related' : 'types')
const open = ref(!!props.inline || !!props.selecting || !current.value)
const type = ref<string>()
const goal = ref<string>()
const selection = computed(() => !goal.value && root.value ? targetSpec(root.value) : undefined)
const keyword = ref('')
const candidates = shallowRef<ObjectCandidate[]>([])
const failed = ref(false), pending = ref(false)
const purpose = computed(() => props.purpose || 'action')
const scope = computed(() => targetScope(candidates.value, purpose.value))
// 不以某个样例实例代表整个动态范围。
const pathPurpose = computed(() => purpose.value === 'current' && root.value?.id === SUBJECT && !props.target?.id
  ? 'reading' : purpose.value)
const paths = computed(() => targetScope(candidates.value, pathPurpose.value))
const destinations = computed(() => reachableTargets(root.value?.type || '', paths.value))
const name = (id: string) => scope.value.get(id)?.i18nName || scope.value.get(id)?.name || id
const types = computed(() => Array.from(scope.value.values()).filter(item =>
  (page.value !== 'goals' || destinations.value.has(item.id))
  && name(item.id).toLocaleLowerCase().includes(keyword.value.trim().toLocaleLowerCase()))
  .sort((a, b) => Number(a.distance > 0 && !a.rootOnly) - Number(b.distance > 0 && !b.rootOnly)
    || name(a.id).localeCompare(name(b.id), locale.value)))
const options = computed<RelationSelectorOptions>(() => {
  const item = root.value
  const to = goal.value
  return {
    origins: item ? [{ key: item.id, label: item.id === SUBJECT ? subject.value?.name || label('subject') : item.name || item.id,
      root: { objectType: item.type, objectId: item.id } }] : [],
    scope: to ? targetScope(candidates.value, pathPurpose.value, to) : paths.value,
    maxSteps: OBJECT_SELECTION_MAX_STEPS,
    excludeSelected: !!props.initial && props.excludeSelected && item === current.value,
    // 过程仅接受明确的有向关系。变量起点没有可供固定预览的实例 ID。
    ...(to && { targetTypes: [to], navigation: { members: [], preview: item?.id !== SUBJECT } }),
  }
})
let controller: AbortController | undefined
async function load() {
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  pending.value = true
  failed.value = false
  try {
    const result = await objectCapabilitiesApi({}).candidates(signal)
    if (!signal.aborted) candidates.value = result
  } catch { if (!signal.aborted) failed.value = true }
  finally { if (!signal.aborted) pending.value = false }
}
function show(value: boolean) {
  if (value) {
    root.value = current.value
    goal.value = undefined
    page.value = root.value ? 'related' : 'types'
  }
  open.value = value
}
function choose(item: OperationTarget) {
  current.value = item
  show(false)
  emit('change', item)
}
function start(item: OperationTarget) {
  const origin = scope.value.get(item.type)
  if (!origin) return
  if (origin.distance === 0 || origin.rootOnly) return choose(item)
  root.value = item
  goal.value = undefined
  page.value = 'related'
}
function pickPath(value?: VariableObjectSpec, relationNames?: string[]) {
  const item = root.value
  if (!value || !item || item.type !== value.objectType || item.id !== value.objectId) return
  choose({ ...item, related: value.related, relationNames: value.related ? relationNames : undefined })
}
function pickType(id: string) {
  if (page.value === 'goals') {
    goal.value = id
    page.value = 'related'
  } else {
    type.value = id
    page.value = 'objects'
  }
}
function back() {
  if (page.value === 'objects') page.value = 'types'
  else if (page.value === 'types' && root.value) {
    goal.value = undefined
    page.value = 'related'
  }
  else if (page.value === 'goals') page.value = 'related'
  else if (goal.value) goal.value = undefined
  else if (current.value || props.inline) show(false)
  else page.value = 'types'
}
watch(page, () => { keyword.value = '' })
watch(open, value => emit('browse', value), { immediate: true })
watch([locale, purpose], load, { immediate: true })
onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <DefineChoices>
    <div class="target-choices" @keydown.esc.stop.prevent="back">
      <a-spin v-if="pending" size="small" />
      <a-button v-else-if="failed" type="link" @click="load">{{ label('retry') }}</a-button>
      <template v-else-if="page === 'related' && root">
        <button v-if="goal" class="target-choice" type="button" @click="back"><AIcon type="ArrowLeftOutlined" />{{ name(goal) }}</button>
        <RelationSelector embedded :key="goal || root.id" :value="selection" :options="options" @change="pickPath">
          <template #footer>
            <button v-if="!goal && destinations.size" class="target-choice" type="button" @click="page = 'goals'">
              <AIcon type="AimOutlined" />{{ label('findType') }}
            </button>
            <button class="target-choice" type="button" @click="page = 'types'">
              <AIcon type="SwapOutlined" />{{ label('switchObject') }}
            </button>
          </template>
        </RelationSelector>
      </template>
      <template v-else>
        <button v-if="root || page === 'objects'" type="button" class="target-choice" @click="back">
          <AIcon type="ArrowLeftOutlined" />{{ page === 'objects' && type ? name(type) : label('cancelChange') }}
        </button>
        <ObjectReferenceList v-if="page === 'objects' && type" :key="type" :type="type" :selected="current?.type === type ? current.id : undefined"
          :label="label('searchObjects')" @select="start" />
        <template v-else>
          <a-input v-if="(page === 'goals' ? destinations.size : scope.size) > 6" v-model:value="keyword" :placeholder="label('searchObjects')" allow-clear>
            <template #prefix><AIcon type="SearchOutlined" /></template>
          </a-input>
          <div class="target-types">
            <button v-if="page === 'types' && !keyword && subject && scope.has(subject.type)" class="target-choice" type="button" @click="start(subject)">
              <ObjectTypeIcon :type-id="subject.type" /><span>{{ subject.name }}</span>
              <small v-if="subject.name !== label('subject')">{{ label('thisObject') }}</small>
            </button>
            <button v-for="item in types" :key="item.id" type="button" class="target-choice" @click="pickType(item.id)">
              <ObjectTypeIcon :type-id="item.id" /><span>{{ name(item.id) }}</span>
              <small v-if="page === 'types' && item.distance > 0 && !item.rootOnly">{{ label('viaRelation') }}</small>
              <AIcon type="RightOutlined" />
            </button>
            <span v-if="!types.length" role="status">{{ label(keyword ? 'noMatch' : 'emptyTargets') }}</span>
          </div>
        </template>
      </template>
    </div>
  </DefineChoices>
  <a-popover v-if="inline" :open="open" trigger="click" placement="bottomLeft" @open-change="show">
    <template #content><Choices v-if="open" /></template>
    <ProcessPhrase :text="targetText(current, t, target?.name)" :expanded="open" />
  </a-popover>
  <Choices v-else-if="open" />
  <button v-else type="button" class="target-choice current" @click="show(true)">
    <AIcon type="LeftOutlined" /><span>{{ targetText(current, t, target?.name) }}</span>
  </button>
</template>

<style scoped>
.target-choices { width: min(304px, 72vw); display: grid; gap: 6px; grid-template-columns: minmax(0, 1fr); }
.target-types { max-height: min(36vh, 280px); overflow-y: auto; }
.target-choice {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 7px 8px;
  gap: 8px;
  font: inherit;
  text-align: start;
  color: inherit;
  border: 0;
  border-radius: var(--ant-border-radius);
  background: transparent;
  cursor: pointer;
}
.target-choice:hover, .target-choice:focus-visible { background: var(--jet-theme-primary-soft, var(--ant-color-primary-bg)); }
.target-choice > span:nth-child(2) { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.target-choice small { color: var(--ant-color-text-secondary); }
.target-choice.current { font-weight: 500; }
</style>
