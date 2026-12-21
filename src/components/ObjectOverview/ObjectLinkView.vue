<script setup lang="ts">
import { computed, onErrorCaptured, ref, resolveComponent, watch } from 'vue'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectLinkPresentation } from '../../object-capability/presentations'
import { useI18n } from 'vue-i18n'
import type { ObjectLink, ObjectReference } from '../../object-capability/types'
import ObjectTypeIcon from '../IconValue/ObjectTypeIcon.vue'
import { goalLinkLabels } from '../../object-capability/objectGoals'
import { objectOverviewMessages } from './messages'

const props = withDefaults(defineProps<{ link: ObjectLink; roleLabel?: string; disabled?: boolean; interactive?: boolean }>(), { interactive: true })
const ReferenceButton = resolveComponent('a-button')
const emit = defineEmits<{ open: [object: ObjectReference] }>()
const { t, locale } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const context = useObjectPresentationContext()
const blocked = computed(() => props.disabled || context.value.preview || context.value.active === false)
function open(target: ObjectReference) {
  if (props.interactive && !blocked.value) emit('open', target)
}
const registry = useObjectPresentationRegistry()
const presentation = computed(() => {
  const object = context.value.object
  if (!object) return
  return objectLinkPresentation(object, props.link, registry.value)
})
const failed = ref(false)
onErrorCaptured(() => { failed.value = true; return false })
watch(presentation, () => { failed.value = false })
const goalRole = computed(() => goalLinkLabels(props.link)?.map(label => t(label)).join(' · '))
const validity = computed(() => props.link.validity && (Object.hasOwn(props.link.validity, 'to') || props.link.validity.openEnd === true) ? props.link.validity : undefined)
const time = (value: number) => Number.isFinite(new Date(value).getTime())
  ? new Date(value).toLocaleString(locale.value) : t('unknown')
</script>
<template>
  <div class="object-link">
    <div class="object-link__identity">
      <component :is="interactive ? ReferenceButton : 'span'" class="object-link__reference" v-bind="interactive ? { type: 'link', disabled: blocked } : {}" @click="open(link.related)"><ObjectTypeIcon :type-id="link.related.type" />{{ link.related.name || link.related.id }}</component>
      <a-tag v-if="link.role" :title="goalRole || [link.role, link.slotId].filter(Boolean).join(' · ')">{{ goalRole || roleLabel || link.role }}</a-tag>
    </div>
    <div class="object-link__details">
      <template v-if="(link.role && !goalRole) || link.context">
        <span>{{ t('participationContext') }}</span>
        <component v-if="link.context" :is="interactive ? ReferenceButton : 'span'" class="object-link__reference" v-bind="interactive ? { type: 'link', disabled: blocked } : {}" @click="open(link.context!)">{{ link.context.name || link.context.id }}</component>
        <span v-else>{{ t('unknown') }}</span>
      </template>
      <template v-if="link.record"><span>{{ t('participationRecord') }}</span><component :is="interactive ? ReferenceButton : 'span'" class="object-link__reference" v-bind="interactive ? { type: 'link', disabled: blocked } : {}" @click="open(link.record!)">{{ link.record.name || link.record.id }}</component></template>
      <span v-if="link.occurredAt != null">{{ time(link.occurredAt) }}</span>
      <span v-if="validity">{{ t('participationValidity') }} {{ time(validity.from) }} – {{ validity.openEnd === true || validity.to === null ? t('participationOpenEnd') : time(validity.to!) }}</span>
    </div>
    <component v-if="presentation && !failed" :is="presentation.component" :link="link" :context="context" @open="open" />
  </div>
</template>
<style scoped>
.object-link { min-width:0;display:grid;gap:2px; }
.object-link__identity,.object-link__details { display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px; }
.object-link__identity .object-link__reference { display:inline-flex;align-items:center;gap:6px;font-weight:500; }
.object-link__details { color:var(--ant-color-text-tertiary);font-size:12px; }
.object-link__reference { height:auto;padding:0;white-space:normal;text-align:start;overflow-wrap:anywhere; }
.object-link__details .ant-btn { font-size:12px; }
.object-link .ant-tag { margin:0;font-size:12px;border:0;background:var(--ant-color-fill-quaternary); }
</style>
