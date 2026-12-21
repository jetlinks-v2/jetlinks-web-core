<template>
  <FieldTree v-if="readonly" :value="value" :kind="kind" :inputs="purpose==='inputs'" readonly />
  <EditorPopover v-else :context="label || t('Metadata.field.children')"><InlineFields ref="fields" :value="value" :type="kind" :level="purpose==='inputs'?2:1" :purpose="purpose" @update:value="emit('update:value',$event)" /></EditorPopover>
</template>
<script setup lang="ts">
import { provideFieldEditor } from './components/fieldEditor'
import { computed, provide, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { cloneDeep } from 'lodash-es';
import InlineFields from './components/Object/InlineFields.vue';
import FieldTree from './components/Object/FieldTree.vue';
import EditorPopover from './components/EditorPopover.vue';
import { createMetadataEditorNavigation, METADATA_EDITOR_NAVIGATION } from './components/editorNavigation';
import { METADATA_UNIT } from './consts';
import { validateMetadataFields } from './validation';
import type { MetadataItem, MetadataType } from './types';
import type { ThingModelContext } from './SectionEditor/types';
provideFieldEditor(InlineFields)
const props = withDefaults(defineProps<{
    value?: MetadataItem[];
    kind?: MetadataType;
    readonly?: boolean;
    label?: string;
    purpose?: 'inputs' | 'fields';
    unitOptions?: ThingModelContext['unitOptions'];
}>(), { value: () => [], kind: 'properties', readonly: false, purpose: 'fields' });
const emit = defineEmits<{
    'update:value': [
        value: MetadataItem[]
    ];
}>();
const { t } = useI18n(), fields = ref<{
    validate: () => Promise<MetadataItem[]>;
    add: () => void;
}>();
provide(METADATA_EDITOR_NAVIGATION, createMetadataEditorNavigation());
provide(METADATA_UNIT, computed(() => props.unitOptions || []));
async function validate() { const value = props.readonly ? props.value : await fields.value?.validate() || props.value; await validateMetadataFields(value, t); return cloneDeep(value); }
defineExpose({ validate, add: () => !props.readonly && fields.value?.add() });
</script>
