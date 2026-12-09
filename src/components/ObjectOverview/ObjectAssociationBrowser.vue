<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ObjectReference } from '../../object-capability/types'
import { useObjectAssociations } from '../../object-capability/useObjectAssociations'
import FormRenderer from '../Form/FormRenderer.vue'
import type { FormValues } from '../Form/types'
import ObjectLinkView from './ObjectLinkView.vue'
import ObjectReferenceDisplay from './ObjectReferenceDisplay.vue'
import ObjectReferenceSelect from './ObjectReferenceSelect.vue'
import { objectOverviewMessages } from './messages'

const props = defineProps<{ object: ObjectReference }>()
defineEmits<{ open: [object: ObjectReference] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const state = useObjectAssociations(toRef(props, 'object'))
const { selected, source, options, form, rows, cursor, busy, error } = state
const editor = ref<{ collect: () => Promise<FormValues | undefined> }>()
const layout = computed(() => ({ version: 1 as const, sections: [{ id: 'filters', label: t('participationFilters'),
  items: form.value.fields.map(field => ({ key: field.key })) }] }))
async function apply() {
  const values = await editor.value?.collect()
  if (!editor.value || values) await state.load(false, values ? form.value.toPatch(values) : {})
}
const contextId = (value: unknown) => value && typeof value === 'object' && 'id' in value ? String(value.id) : undefined
const contextReference = computed(() => source.value?.query?.inputs?.find(input => input.id === 'context')?.expands?.reference)
const contextValue = (id: string | null | undefined) => id && contextReference.value ? { type: contextReference.value.targetType, id } : null
</script>
<template>
  <section class="association-browser">
    <a-select v-if="options.length" v-model:value="selected" :options="options" :aria-label="t('participationSource')" />
    <a-alert v-if="error" type="error" show-icon :message="error"><template #action><a-button type="link" @click="state.retry()">{{ t('retry') }}</a-button></template></a-alert>
    <FormRenderer v-if="form.fields.length" ref="editor" :key="selected" :fields="form.fields" :values="form.values" :access="form.access" :layout="layout" :validate="form.validate" :readonly="busy">
      <template #actions><a-button :loading="busy" @click="apply">{{ t('participationApply') }}</a-button></template>
      <template #editor-context="{field,value,update,confirm,cancel}">
        <ObjectReferenceSelect v-if="contextReference" :reference="contextReference" :value="contextId(value)" :label="field.label" @update:value="update(contextValue($event))" @confirm="confirm" @cancel="cancel" />
      </template>
    </FormRenderer>
    <a-spin :spinning="busy">
      <a-list v-if="rows.length" :data-source="rows"><template #renderItem="{item}"><a-list-item>
        <div class="association-browser__reference">
          <ObjectReferenceDisplay :value="{ items: [item.owner], limited: false }" @open="$emit('open',$event)" />
          <ObjectLinkView v-if="item.link" :link="item.link" @open="$emit('open',$event)" />
        </div>
      </a-list-item></template></a-list>
      <a-empty v-else-if="!busy&&!error" :description="t('empty')" />
    </a-spin>
    <a-button v-if="cursor" :loading="busy" @click="state.load(true)">{{ t('showMore') }}</a-button>
  </section>
</template>
<style scoped>
.association-browser { display:grid;gap:16px;padding:var(--space-4,16px);min-width:0; }
.association-browser > .ant-select { width:min(100%,28rem); }
.association-browser__reference { display:grid;gap:4px;min-width:0; }
.association-browser :deep(.fw-renderer) { padding:0; }
</style>
