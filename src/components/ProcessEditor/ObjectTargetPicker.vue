<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import ObjectReferenceSelect from '../ObjectOverview/ObjectReferenceSelect.vue'
import type { ObjectReference } from '../../object-capability/types'
import { RelationSelector, type RelationSelectorOrigin, type VariableObjectSpec } from '../RelationSelector'
import { useI18n } from 'vue-i18n'
import { OBJECT_SELECTION_MAX_STEPS } from '@jetlinks-web-core/components/RelationSelector/path'
import { isEqual } from 'lodash-es'
import { targetScope, type TargetPurpose, type TriggerObject } from './service'
import { objectCapabilitiesApi } from '../../object-capability/api'
import SelectOption from '../SelectOption/index.vue'
import ObjectTypeIcon from '../IconValue/ObjectTypeIcon.vue'
import { SUBJECT, subjectKey, targetSpec, type OperationTarget } from './sequence'

const props = defineProps<{ initial?: OperationTarget; target?: TriggerObject; inline?: boolean; excludeSelected?: boolean; purpose?: TargetPurpose }>()
const emit = defineEmits<{ change: [target?: OperationTarget] }>()
const { t, locale } = useI18n()
const scope = shallowRef<ReturnType<typeof targetScope>>(new Map())
const types = computed(() => Array.from(scope.value.values(), item => ({
  value: item.id, label: item.i18nName || item.name,
  description: item.distance > 0 && !item.rootOnly ? t('components.ProcessEditor.viaRelation')
    : (props.purpose && props.purpose !== 'action' ? !item.readings : !item.automatable) ? t('components.ProcessEditor.byInstance') : undefined,
  distance: item.rootOnly ? 0 : item.distance,
})).sort((a, b) => a.distance - b.distance || a.label.localeCompare(b.label, locale.value)))
const subject = computed(() => props.target && ({ ...props.target, id: SUBJECT, name: props.target.name || t('components.ProcessEditor.subject') }))
const target = shallowRef<OperationTarget | undefined>(props.initial || subject.value)
const canUseCurrent = computed(() => subject.value && scope.value.has(subject.value.type) && (target.value?.id !== SUBJECT || target.value.related
  || target.value.type !== subject.value.type || subjectKey(target.value) !== subjectKey(subject.value)
  || target.value.subjectTypeKey !== subject.value.subjectTypeKey))
const selection = computed(() => target.value && targetSpec(target.value))
// 未确定实例的动态起点只能按类型声明导航，不能借样例对象推断读数。
const origins = computed(() => {
  const root = target.value
  const items: RelationSelectorOrigin[] = root ? [{
    key: root.id,
    label: root.id === SUBJECT ? subject.value?.name || t('components.ProcessEditor.subject') : root.name || root.id || t('components.ProcessEditor.target'),
    root: { objectType: root.type, objectId: root.id },
  }] : []
  const paths = props.purpose === 'current' && root?.id === SUBJECT && !props.target?.id
    ? targetScope(Array.from(scope.value.values()), 'reading') : scope.value
  return { origins: items, excludeSelected: props.excludeSelected, scope: paths, maxSteps: OBJECT_SELECTION_MAX_STEPS }
})
const type = ref(target.value?.type)
const pending = ref(false), failed = ref(false)
const selector = ref<HTMLElement>()
watch(pending, busy => {
  if (busy || !selector.value) return
  const inputs = selector.value.querySelectorAll('input:not([disabled])')
  const input = inputs.item(type.value ? inputs.length - 1 : 0)
  if (input instanceof HTMLElement) input.focus({ preventScroll: true })
}, { flush: 'post' })
const picking = ref(!target.value)
let controller: AbortController | undefined
async function loadTypes() {
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  pending.value = true
  failed.value = false
  try {
    const candidates = await objectCapabilitiesApi({}).candidates(signal)
    if (signal.aborted) return
    scope.value = targetScope(candidates, props.purpose || 'action')
    if (!types.value.some(item => item.value === type.value)) {
      type.value = types.value.length === 1 ? types.value[0].value : undefined
    }
  } catch { if (!signal.aborted) failed.value = true }
  finally { if (!signal.aborted) pending.value = false }
}
function pickTarget(value: ObjectReference | null) {
  if (!value) return
  target.value = value
  type.value = value.type
  picking.value = false
}
function pickPath(value?: VariableObjectSpec, relationNames?: string[]) {
  if (!value) {
    target.value = undefined
    picking.value = true
    return
  }
  const root = target.value
  if (!root || root.type !== value.objectType || root.id !== value.objectId || isEqual(selection.value, value)) return
  target.value = { ...root, related: value.related, relationNames }
}
watch([locale, () => props.purpose], loadTypes, { immediate: true })
onBeforeUnmount(() => controller?.abort())
watch([target, picking], ([value, open]) => emit('change', open ? undefined : value), { immediate: true })
</script>

<template>
  <a-spin v-if="pending" size="small" />
  <a-button v-else-if="failed" type="link" @click="loadTypes">{{ t('components.ProcessEditor.retry') }}</a-button>
  <div v-else-if="!picking && target" class="operation-target" :class="{ inline }">
    <div v-if="!inline" class="target-heading">
      <a-button type="link" size="small" @click="picking = true">{{ t('components.ProcessEditor.changeRoot') }}</a-button>
    </div>
    <RelationSelector :value="selection" :options="origins" :inline="inline" :default-open="inline" @change="pickPath">
      <template v-if="inline" #footer>
        <a-button type="link" size="small" @click="picking = true">
          <AIcon type="SwapOutlined" />{{ t('components.ProcessEditor.switchTarget') }}
        </a-button>
      </template>
    </RelationSelector>
  </div>
  <div v-else ref="selector" class="operation-types" :class="{ inline }">
    <div v-if="(target && !inline) || (subject && canUseCurrent)" class="target-heading">
      <a-space>
        <a-button v-if="subject && canUseCurrent"
          type="link" size="small" @click="pickTarget(subject)">{{ subject.name }}</a-button>
        <a-button v-if="target && !inline" type="link" size="small" @click="picking = false">{{ t('components.ProcessEditor.cancelChange') }}</a-button>
      </a-space>
    </div>
    <template v-if="types.length">
      <a-select v-if="!inline || types.length > 1" v-model:value="type" :bordered="!inline" show-search option-filter-prop="label" :options="types"
        :dropdown-match-select-width="240" :placeholder="t('components.ProcessEditor.category')">
        <template #option="item">
          <SelectOption :label="item.label" :description="item.description">
            <template #icon><ObjectTypeIcon :type-id="item.value" :size="16" /></template>
          </SelectOption>
        </template>
      </a-select>
      <ObjectReferenceSelect v-if="type" :key="type" mode="field" :reference="{ targetType: type }" required
        :label="t('components.ProcessEditor.target')" :placeholder="inline ? t('components.ProcessEditor.target') : undefined" @select="pickTarget" />
    </template>
    <a-empty v-else :description="t('components.ProcessEditor.emptyTargets')" />
  </div>
</template>

<style scoped>
.operation-types, .operation-target { display: grid; gap: 6px; grid-template-columns: minmax(0, 1fr); }
.operation-target.inline, .operation-types.inline { display: inline-flex; min-width: 0; max-width: 100%; align-items: center; flex-wrap: wrap; vertical-align: baseline; }
.operation-types.inline > .ant-select { min-width: 112px; max-width: 180px; }
.operation-types.inline .object-reference-select { width: 160px; max-width: 100%; }
.operation-types.inline .target-heading { order: 1; }
.target-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-height: 24px; }
.target-heading :deep(.ant-btn) { padding: 0; }
</style>
