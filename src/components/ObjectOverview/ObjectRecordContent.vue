<script setup lang="ts">
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ObjectPresentation, ObjectRecordPresentationProps } from '../../types/object-presentation'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectPresentation } from '../../object-capability/presentations'
import { presentationValue } from '../../object-capability/valueDisplay'
import { objectOverviewMessages } from './messages'
import ObjectDataView from './ObjectDataView.vue'
const props = defineProps<ObjectRecordPresentationProps & { presentation?: ObjectPresentation['record'] }>()
defineEmits<{ open: [object: import('../../object-capability/types').ObjectReference] }>()
const context = useObjectPresentationContext(() => ({ ...props.context, object: { type: props.typeId, id: props.record.id }, readonly: true }))
const registry = useObjectPresentationRegistry(() => context.value.businessTypeId)
const presentation = computed(() => props.presentation || objectPresentation(props.typeId, registry.value)?.record)
const safeRecord = computed(() => presentationValue(props.record, props.metadata))
const failed = ref(false)
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
onErrorCaptured(() => { failed.value = true; return false })
watch([presentation, () => props.record], () => { failed.value = false })
</script>
<template>
  <component v-if="presentation && !failed" :is="presentation.component" :record="safeRecord" :type-id="typeId" :subject="subject" :mode="mode" :expanded="expanded" :metadata="metadata" :context="context" @open="!context.preview && $emit('open', $event)" />
  <template v-else><small v-if="failed" role="status">{{ t('unavailable') }}</small><slot><ObjectDataView :value="safeRecord" :metadata="metadata" :context="context" @open="!context.preview && $emit('open', $event)" /></slot></template>
</template>
