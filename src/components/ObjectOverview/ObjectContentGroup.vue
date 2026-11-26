<script setup lang="ts">
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CloudEmpty from '../CloudEmpty/index.vue'
import { ThunderboltOutlined, InfoCircleOutlined } from '@ant-design/icons-vue'
import ObjectDataView from './ObjectDataView.vue'
import ObjectReferenceDisplay from './ObjectReferenceDisplay.vue'
import ObjectOperationPanel from './ObjectOperationPanel.vue'
import { objectOverviewMessages } from './messages'
import { selectionKey } from '../../object-capability/dashboard'
import type { DataCapabilityRuntime, PersistedOperationBinding } from '../../data-capability/types'
import type { ObjectMemberState } from '../../object-capability/useObjectCapabilities'
import type { ObjectCapabilityValue, ObjectFunctionMetadata, ObjectMember, ObjectMemberPresentation, ObjectMemberSelection, ObjectPropertyMetadata, ObjectReference } from '../../object-capability/types'

export interface ObjectContentEntry {
  selection: ObjectMemberSelection
  member?: ObjectMember
  presentation?: ObjectMemberPresentation
  state: ObjectMemberState
  related?: boolean
}
const props = defineProps<{ title?: string; entries: ObjectContentEntry[]; preview?: boolean; runtime: () => DataCapabilityRuntime | undefined }>()
defineEmits<{ retry: []; add: []; open: [object: ObjectReference] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const active = ref<string>()
const renderFailed = ref(false)
onErrorCaptured(() => { renderFailed.value = true; return false })
watch(() => props.entries.map(entry => selectionKey(entry.selection)).join('|'), () => { renderFailed.value = false })
const activeEntry = computed(() => active.value ? props.entries.find(entry => selectionKey(entry.selection) === active.value) : undefined)
watch(() => props.preview, preview => { if (preview) active.value = undefined })
function fieldDescription(member?: ObjectMember) {
  const description = member?.description?.trim()
  if (!member || !description) return
  if ([member.name, member.ref.id, member.sourceName, member.ref.providerId].includes(description)) return
  return description
}
const values = (entry: ObjectContentEntry) => (entry.state.value as ObjectCapabilityValue | undefined)?.values || []
</script>
<template>
  <section class="object-content-group">
    <header><strong>{{ title }}</strong><a-tag v-if="preview" :bordered="false">{{ t('preview') }}</a-tag></header>
    <a-alert v-if="renderFailed" type="warning" :message="t('unavailable')"><template #action><a-button @click="renderFailed = false">{{ t('retry') }}</a-button></template></a-alert>
    <CloudEmpty v-else-if="!entries.length" :description="t('empty')"><a-button v-if="preview" type="link" @click="$emit('add')">{{ t('add') }}</a-button></CloudEmpty>
    <div v-else class="object-content-group__items">
      <article v-for="entry in entries" :key="selectionKey(entry.selection)" class="object-content-group__item">
        <div class="object-content-group__label">
          <span :title="entry.member?.name || entry.selection.member.id">{{ entry.member?.name || entry.selection.member.id }}</span>
          <a-tooltip v-if="fieldDescription(entry.member)" :title="fieldDescription(entry.member)">
            <InfoCircleOutlined />
          </a-tooltip>
        </div>
        <a-button v-if="entry.member?.ref.kind === 'action'" :disabled="preview || entry.state.status === 'failed'" @click="active = selectionKey(entry.selection)"><ThunderboltOutlined />{{ entry.member.name }}</a-button>
        <ObjectReferenceDisplay v-else-if="entry.state.status === 'ready' && entry.state.references" :value="entry.state.references" :disabled="preview" @open="$emit('open', $event)" />
        <component v-else-if="entry.presentation?.component" :is="entry.presentation.component" :member="entry.member" :value="entry.state.value" :state="entry.state.status" />
        <div v-else-if="entry.related && entry.state.status === 'ready'" class="object-content-group__related">
          <span v-if="!values(entry).length" class="object-content-group__muted">{{ t('unknown') }}</span>
          <div v-for="(item, row) in values(entry)" :key="row">
            <small>{{ item.object.name || item.object.id }}</small>
            <ObjectDataView :value="item.value" :metadata="((item.metadata || entry.member?.metadata) as ObjectPropertyMetadata)?.valueType || ((item.metadata || entry.member?.metadata) as ObjectFunctionMetadata)?.output" compact />
          </div>
          <small v-if="(entry.state.value as ObjectCapabilityValue)?.limited">{{ t('limited') }}</small>
        </div>
        <ObjectDataView v-else :value="entry.state.value" :state="entry.state.status" :metadata="(entry.member?.metadata as ObjectPropertyMetadata)?.valueType" compact @retry="$emit('retry')" />
      </article>
    </div>
    <a-modal :open="Boolean(activeEntry) && !preview && !renderFailed" :title="activeEntry?.member?.name" :footer="null" destroy-on-close @cancel="active = undefined">
      <component v-if="activeEntry?.member" :is="activeEntry.presentation?.editor || ObjectOperationPanel" :member="activeEntry.member" :binding="activeEntry.selection.binding as PersistedOperationBinding" :runtime="runtime" />
    </a-modal>
  </section>
</template>
<style scoped>
.object-content-group {
  container: object-content / inline-size;
  box-sizing: border-box;
  height: 100%;
  overflow: auto;
  padding: var(--space-4);
  border: 1px solid var(--line);
  border-radius: var(--r-3);
  background: var(--bg);
}
.object-content-group > header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
  color: var(--ink-1);
  font-size: var(--fs-body);
}
.object-content-group__items {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3) var(--space-6);
  max-inline-size: 64rem;
}
.object-content-group__item {
  min-width: 0;
}
.object-content-group__label {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  margin-bottom: var(--space-1);
  color: var(--ink-2);
  font-size: var(--fs-meta);
  line-height: var(--lh-normal);
}
.object-content-group__label > span:first-child {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.object-content-group__label .anticon {
  flex: none;
  color: var(--ink-3);
}
.object-content-group__related {
  display: grid;
  gap: var(--space-2);
}
.object-content-group__related small,
.object-content-group__muted {
  color: var(--ink-3);
}
@container object-content (min-width: 27rem) {
  .object-content-group__items {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container object-content (min-width: 47rem) {
  .object-content-group__items {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
