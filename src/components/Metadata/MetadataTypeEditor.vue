<template>
  <ModelDefinition v-if="readonly" :value="value" :unit-options="unitOptions" />
  <EditorPopover v-else :context="label || t('Base.columns.448718-20')">
    <div class="metadata-type-editor">
      <TypeSelect v-model:value="draft" inline :aria-label="label || t('Base.columns.448718-20')" />
      <TypeParameters ref="parameters" :value="draft" :kind="kind" />
    </div>
  </EditorPopover>
</template>
<script setup lang="ts">
import { provideFieldEditor } from './components/fieldEditor'
import InlineFields from './components/Object/InlineFields.vue'
import { computed, provide, ref, watch } from 'vue';
import { cloneDeep, isEqual } from 'lodash-es';
import { useI18n } from 'vue-i18n';
import TypeSelect from './components/Type/index.vue';
import TypeParameters from './components/Type/Parameters.vue';
import EditorPopover from './components/EditorPopover.vue';
import { createMetadataEditorNavigation, METADATA_EDITOR_NAVIGATION } from './components/editorNavigation';
import ModelDefinition from './SectionEditor/ModelDefinition.vue';
import { METADATA_UNIT } from './consts';
import { validateMetadataType } from './validation';
import type { MetadataValueType, MetadataType } from './types';
import type { ThingModelContext } from './SectionEditor/types';
provideFieldEditor(InlineFields)
const props = withDefaults(defineProps<{
    value?: MetadataValueType;
    kind?: MetadataType;
    readonly?: boolean;
    label?: string;
    unitOptions?: ThingModelContext['unitOptions'];
}>(), { value: () => ({}), kind: 'properties', readonly: false });
const emit = defineEmits<{
    'update:value': [
        value: MetadataValueType
    ];
}>();
const { t } = useI18n(), draft = ref(cloneDeep(props.value)), parameters = ref<{
    validate: () => Promise<unknown>;
}>();
provide(METADATA_EDITOR_NAVIGATION, createMetadataEditorNavigation());
provide(METADATA_UNIT, computed(() => props.unitOptions || []));
watch(() => props.value, value => { if (!isEqual(value, draft.value))
    draft.value = cloneDeep(value); }, { deep: true });
watch(draft, value => { if (!props.readonly && !isEqual(value, props.value))
    emit('update:value', cloneDeep(value)); }, { deep: true });
async function validate() { await parameters.value?.validate(); await validateMetadataType(draft.value, t); return cloneDeep(draft.value); }
defineExpose({ validate });
</script>
<style scoped>.metadata-type-editor {min-width:0;display:grid;gap:8px}.metadata-type-editor>:first-child {width:max-content;max-width:100%}</style>
