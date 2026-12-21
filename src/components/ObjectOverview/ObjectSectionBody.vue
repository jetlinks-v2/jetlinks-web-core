<script setup lang="ts">
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ObjectSectionPresentation } from '../../types/object-presentation'
import type { ObjectMemberSelection, ObjectReference } from '../../object-capability/types'
import type { ObjectContentEntry } from '../../object-capability/types'
import { memberPresentationValue, presentationValue } from '../../object-capability/valueDisplay'
import { objectOverviewMessages } from './messages'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'

const props = defineProps<{ object?: ObjectReference; section?: ObjectSectionPresentation; entries: ObjectContentEntry[]; preview?: boolean }>()
const context = useObjectPresentationContext(() => ({ ...(props.object ? { object: props.object } : {}), preview: props.preview }))
const emit = defineEmits<{ open: [object: ObjectReference]; inspect: [selection: ObjectMemberSelection]; invoke: [selection: ObjectMemberSelection] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const failed = ref(false)
const safeEntries = computed(() => props.entries.map(entry => ({ ...entry, state: { ...entry.state,
  value: entry.state.status !== 'ready' ? undefined : entry.related ? { ...(entry.state.value as object), values: (entry.state.value as import('../../object-capability/types').ObjectCapabilityValue | undefined)?.values?.map(item => ({ ...item, value: memberPresentationValue(item.value, entry.member, item.metadata) })) }
    : memberPresentationValue(entry.state.value, entry.member),
  references: entry.state.references && { ...entry.state.references, items: entry.state.references.items.map(item => ({ ...item,
    display: item.display && { ...item.display, value: presentationValue(item.display.value, item.display.metadata.valueType) }
  })) }
} })))
onErrorCaptured(() => { if (props.section?.component && !failed.value) { failed.value = true; return false } })
watch(() => props.section?.component, () => { failed.value = false })
</script>
<template>
  <component v-if="section?.component && !failed" :is="section.component" :object="object" :context="context" :section="section" :entries="safeEntries" :preview="!!context.preview"
    @open="!context.preview && emit('open', $event)" @inspect="!context.preview && emit('inspect', $event)" @invoke="!context.preview && !context.readonly && context.active !== false && emit('invoke', $event)" />
  <template v-else><small v-if="failed" role="status">{{ t('unavailable') }}</small><slot /></template>
</template>
