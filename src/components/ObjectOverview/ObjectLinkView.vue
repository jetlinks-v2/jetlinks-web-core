<script setup lang="ts">
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectLinkPresentation } from '../../object-capability/presentations'
import { useI18n } from 'vue-i18n'
import type { ObjectLink, ObjectReference } from '../../object-capability/types'
import ObjectTypeIcon from '../IconValue/ObjectTypeIcon.vue'
import { objectOverviewMessages } from './messages'

const props = defineProps<{ link: ObjectLink; roleLabel?: string; disabled?: boolean }>()
defineEmits<{ open: [object: ObjectReference] }>()
const { t, locale } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const context = useObjectPresentationContext()
const registry = useObjectPresentationRegistry()
const presentation = computed(() => {
  const object = context.value.object
  if (!object) return
  return objectLinkPresentation(object, props.link, registry.value)
})
const failed = ref(false)
onErrorCaptured(() => { failed.value = true; return false })
watch(presentation, () => { failed.value = false })
const validity = computed(() => props.link.validity && (Object.hasOwn(props.link.validity, 'to') || props.link.validity.openEnd === true) ? props.link.validity : undefined)
const time = (value: number) => Number.isFinite(new Date(value).getTime())
  ? new Date(value).toLocaleString(locale.value) : t('unknown')
</script>
<template>
  <div class="object-link">
    <div class="object-link__identity">
      <a-button type="link" :disabled="disabled" @click="$emit('open', link.related)"><ObjectTypeIcon :type-id="link.related.type" />{{ link.related.name || link.related.id }}</a-button>
      <a-tag v-if="link.role" :title="`${link.role}${link.slotId ? ` · ${link.slotId}` : ''}`">{{ roleLabel || link.role }}</a-tag>
    </div>
    <div class="object-link__details">
      <template v-if="link.role || link.context">
        <span>{{ t('participationContext') }}</span>
        <a-button v-if="link.context" type="link" :disabled="disabled" @click="$emit('open', link.context!)">{{ link.context.name || link.context.id }}</a-button>
        <span v-else>{{ t('unknown') }}</span>
      </template>
      <template v-if="link.record"><span>{{ t('participationRecord') }}</span><a-button type="link" :disabled="disabled" @click="$emit('open', link.record!)">{{ link.record.name || link.record.id }}</a-button></template>
      <span v-if="link.occurredAt != null">{{ time(link.occurredAt) }}</span>
      <span v-if="validity">{{ t('participationValidity') }} {{ time(validity.from) }} – {{ validity.openEnd === true || validity.to === null ? t('participationOpenEnd') : time(validity.to!) }}</span>
    </div>
    <component v-if="presentation && !failed" :is="presentation.component" :link="link" :context="context" @open="!disabled && !context.preview && $emit('open', $event)" />
  </div>
</template>
<style scoped>
.object-link { min-width:0;display:grid;gap:2px; }
.object-link__identity,.object-link__details { display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px; }
.object-link__identity .ant-btn { display:inline-flex;align-items:center;gap:6px;font-weight:500; }
.object-link__details { color:var(--ant-color-text-tertiary);font-size:12px; }
.object-link .ant-btn { height:auto;padding:0;white-space:normal;text-align:start;overflow-wrap:anywhere; }
.object-link__details .ant-btn { font-size:12px; }
.object-link .ant-tag { margin:0;font-size:12px;border:0;background:var(--ant-color-fill-quaternary); }
</style>
