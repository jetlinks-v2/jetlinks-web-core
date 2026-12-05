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
      <a-select v-model:value="source" :aria-label="t('MetadataSemantics.source')" class="object-model-view__source">
        <a-select-option v-for="model in models" :key="model.providerId" :value="model.providerId" :label="model.name || model.providerId">
          <SelectOption :label="model.name || model.providerId" :description="model.providerId" :icon="model.identity ? 'AppstoreOutlined' : 'ApiOutlined'" />
        </a-select-option>
      </a-select>
      <a-radio-group v-model:value="section" size="small" :aria-label="t('MetadataSemantics.memberKind')">
        <a-radio-button v-for="item in sections" :key="item.id" :value="item.id">{{ t(`MetadataSemantics.sections.${item.id}`) }} <span>{{ item.items.length }}</span></a-radio-button>
      </a-radio-group>
    </div>
    <MetadataSemantics v-if="provider" :record="provider.metadata" kind="model" readonly />
    <MetadataSectionEditor v-if="current && provider" :key="`${source}/${section}`" :data-source="current.items" :context="{kind:current.kind,scope:`${source}/${section}`,readonly:true,canAdd:false,canEditExisting:false,immutableIds:[]}" />
    <a-empty v-else :description="t('MetadataSemantics.noMembers')" />
  </section>
</template>
<style scoped>
.object-model-view { min-width:0; }
.object-model-view__toolbar { display:flex; flex-wrap:wrap; gap:var(--space-4); align-items:center; margin-bottom:var(--space-4); }
.object-model-view__source { width:16rem; max-width:100%; }
.object-model-view__toolbar :deep(.ant-radio-button-wrapper) { height:auto; }
.object-model-view__toolbar :deep(.ant-radio-button-wrapper span span) { margin-inline-start:var(--space-1); color:var(--ink-2); }
</style>
