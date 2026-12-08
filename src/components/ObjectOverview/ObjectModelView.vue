<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { MetadataSectionEditor } from '../Metadata'
import MetadataSemantics from '../Metadata/Semantics.vue'
import SelectOption from '../SelectOption/index.vue'
import type { ObjectProviderModel } from '../../object-capability/types'
import { objectModelSections } from '../../object-capability/modelSections'
const props = defineProps<{ models: ObjectProviderModel[] }>()
const { t } = useI18n()
const source = ref(''), section = ref('')
const provider = computed(() => props.models.find(model => model.providerId === source.value))
const sections = computed(() => provider.value ? objectModelSections(provider.value.metadata) : [])
const current = computed(() => sections.value.find(item => item.id === section.value))
watch(() => props.models, models => { if (!models.some(model => model.providerId === source.value)) source.value = models.find(model => objectModelSections(model.metadata).length)?.providerId || models[0]?.providerId || '' }, { immediate: true })
watch(sections, items => { if (!items.some(item => item.id === section.value)) section.value = items[0]?.id || '' }, { immediate: true })
</script>
<template>
  <section class="object-model-view" :aria-label="t('MetadataSemantics.model')">
    <div class="object-model-view__toolbar">
      <slot name="context" />
      <a-select v-if="models.length > 1" v-model:value="source" option-label-prop="label" :aria-label="t('MetadataSemantics.source')" class="object-model-view__source">
        <a-select-option v-for="model in models" :key="model.providerId" :value="model.providerId" :label="model.name || model.providerId">
          <SelectOption :label="model.name || model.providerId" :description="model.providerId" :icon="model.identity ? 'AppstoreOutlined' : 'ApiOutlined'" />
        </a-select-option>
      </a-select>
      <span v-else-if="provider" class="object-model-view__source-name" :title="provider.name || provider.providerId"><span>{{ t('MetadataSemantics.source') }}</span><span class="object-model-view__source-value">{{ provider.name || provider.providerId }}</span></span>
      <a-radio-group v-if="sections.length" v-model:value="section" class="object-model-view__sections" :aria-label="t('MetadataSemantics.memberKind')">
        <a-radio-button v-for="item in sections" :key="item.id" :value="item.id">{{ t(`MetadataSemantics.sections.${item.id}`) }} <span>{{ item.items.length }}</span></a-radio-button>
      </a-radio-group>
      <div v-if="$slots.actions" class="object-model-view__actions"><slot name="actions" /></div>
    </div>
    <MetadataSemantics v-if="provider" :record="provider.metadata" kind="model" readonly compact />
    <slot>
      <MetadataSectionEditor v-if="current && provider" :key="`${source}/${section}`" :data-source="current.items" :context="{kind:current.kind,scope:`${source}/${section}`,readonly:true,canAdd:false,canEditExisting:false,immutableIds:[]}" />
      <a-empty v-else :description="t('MetadataSemantics.noMembers')" />
    </slot>
  </section>
</template>
<style scoped>
.object-model-view { min-width:0; }
.object-model-view__toolbar { display:flex; flex-wrap:wrap; gap:var(--space-2) var(--space-3); align-items:center; margin-bottom:var(--space-3); }
.object-model-view__source { width:16rem; max-width:100%; }
.object-model-view__source-name { display:flex; align-items:center; gap:var(--space-2); min-width:0; max-width:16rem; font-size:var(--fs-14); }
.object-model-view__source-name > span:first-child { flex:none; color:var(--ink-2); font-size:var(--fs-12); }
.object-model-view__source-value { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.object-model-view__sections { display:flex; flex-wrap:wrap; max-width:100%; row-gap:var(--space-1); }
.object-model-view__actions { display:flex; align-items:center; gap:var(--space-1); margin-inline-start:auto; }
.object-model-view__toolbar :deep(.ant-radio-button-wrapper) { height:auto; }
.object-model-view__toolbar :deep(.ant-radio-button-wrapper span span) { margin-inline-start:var(--space-1); color:var(--ink-2); }
</style>
