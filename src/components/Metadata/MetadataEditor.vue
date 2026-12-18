<template>
  <section class="metadata-editor">
    <SlantedTabs v-if="options.length>1" :options="options" :active-key="active" @change="select($event as MetadataSection)" />
    <a-alert v-if="session.incoming.value" type="warning" show-icon :message="t('ThingModelEditor.externalChange')"><template #action><a-button type="text" @click="discard">{{ t('ThingModelEditor.reload') }}</a-button></template></a-alert>
    <template v-for="kind in metadataSections" :key="kind">
      <div v-if="visited.has(kind)" v-show="active===kind && session.enabled.value.includes(kind)" class="metadata-editor__section">
      <SectionEditor :key="`${scopeKey}:${kind}`" :ref="value=>setEditor(kind,value)" :data-source="session.draft.value[kind]||[]" :context="contextFor(kind)" @update:data-source="update(kind,$event)" @change="emit('change')" @save="!contextFor(kind).readonly&&emit('save')">
        <template v-for="(_,name) in $slots" #[name]="slotProps"><slot :name="name" v-bind="{...slotProps,section:kind}" /></template>
      </SectionEditor>
      </div>
    </template>
  </section>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { cloneDeep } from 'lodash-es';
import { useI18n } from 'vue-i18n';
import SlantedTabs from '../SlantedTabs/index.vue';
import { metadataMappingErrors } from './semanticValidation';
import SectionEditor from './SectionEditor/index.vue';
import { metadataSections, useMetadataDocument, validateMetadataSection } from './document';
import type { MetadataDocument, MetadataItem, MetadataSection } from './types';
import type { ThingModelContext } from './SectionEditor/types';
const props = withDefaults(defineProps<{
    value?: MetadataDocument;
    scopeKey: string;
    sections?: readonly MetadataSection[];
    activeSection?: MetadataSection;
    readonly?: boolean;
    sectionOptions?: Partial<Record<MetadataSection, Partial<Omit<ThingModelContext, 'kind' | 'scope'>>>>;
}>(), { value: () => ({}), readonly: false, sectionOptions: () => ({}) });
const emit = defineEmits<{
    'update:value': [
        value: MetadataDocument
    ];
    'update:activeSection': [
        section: MetadataSection
    ];
    change: [
    ];
    save: [
    ];
}>();
const { t } = useI18n(), session = useMetadataDocument(props, value => emit('update:value', value)), selected = ref<MetadataSection>(), visited = ref(new Set<MetadataSection>());
type Child = {
    validate: () => Promise<MetadataItem[] | false>;
    accept: (snapshot?: MetadataItem[]) => void;
    discard: () => void;
    replace: (rows: MetadataItem[]) => void;
    close: () => void;
};
const editors = new Map<MetadataSection, Child>(), snapshots = new WeakMap<object, string>();
const active = computed(() => session.enabled.value.includes(props.activeSection as MetadataSection) ? props.activeSection : session.enabled.value.includes(selected.value as MetadataSection) ? selected.value : session.enabled.value[0]);
const icons = { properties: 'ProfileOutlined', functions: 'FunctionOutlined', events: 'ThunderboltOutlined', tags: 'TagsOutlined' };
const options = computed(() => session.enabled.value.map(key => ({ key, label: t(`Metadata.common.sections.${key}`), icon: icons[key] })));
watch(active, (value, old) => { if (old)
    editors.get(old)?.close(); if (value)
    visited.value.add(value); }, { immediate: true });
watch(() => props.scopeKey, () => { editors.clear(); visited.value = new Set(active.value ? [active.value] : []); });
// Draft echoes must not invalidate every card's memoized context.
const contexts = computed(() => new Map(metadataSections.map(kind => {
    const extra = props.sectionOptions[kind] || {};
    const readonly = props.readonly || extra.readonly || !session.enabled.value.includes(kind);
    const context: ThingModelContext = {
        ...extra, kind, scope: props.scopeKey, readonly: !!readonly,
        canAdd: !readonly && (extra.canAdd ?? true),
        canEditExisting: !readonly && (extra.canEditExisting ?? true),
        immutableIds: extra.immutableIds || (session.baseline.value[kind] || []).map(item => item.id).filter((id): id is string => !!id),
    };
    return [kind, context] as const;
})));
function contextFor(kind: MetadataSection): ThingModelContext {
    return contexts.value.get(kind)!;
}
function setEditor(kind: MetadataSection, value: unknown) { if (value)
    editors.set(kind, value as Child);
else
    editors.delete(kind); }
function select(kind: MetadataSection) { if (!session.enabled.value.includes(kind))
    return; selected.value = kind; emit('update:activeSection', kind); }
function update(kind: MetadataSection, rows: MetadataItem[]) { if (!contextFor(kind).readonly)
    session.update(kind, rows); }
async function snapshot() {
    if (session.incoming.value)
        throw new Error(t('ThingModelEditor.externalChange'));
    const scope = props.scopeKey, result = cloneDeep(session.draft.value);
    for (const kind of session.enabled.value) {
        if (contextFor(kind).readonly)
            continue;
        try {
            const child = editors.get(kind);
            if (child) {
                const value = await child.validate();
                if (value === false)
                    throw new Error(t('ThingModelEditor.invalidParameters'));
                result[kind] = value;
            }
            else
                await validateMetadataSection(result[kind] || [], kind, t);
        }
        catch (error) {
            select(kind);
            await nextTick();
            await editors.get(kind)?.validate();
            throw error;
        }
    }
    if (scope !== props.scopeKey)
        throw new Error(t('Metadata.common.scopeChanged'));
    snapshots.set(result, scope);
    return result;
}
async function validate() {
    const result = await snapshot();
    const error = metadataMappingErrors(result)[0];
    if (error) throw new Error(t('MetadataSemantics.invalidMapping', {field:error.field, mapping:error.mapping, target:error.target}));
    return result;
}
function accept(snapshot: MetadataDocument) { if (snapshots.has(snapshot) && snapshots.get(snapshot) !== props.scopeKey)
    return false; session.accept(snapshot); for (const [kind, child] of editors)
    child.accept(snapshot[kind] || []); return true; }
function discard() { for (const child of editors.values())
    child.discard(); session.discard(); }
function replace(value: MetadataDocument) { if (props.readonly)
    return; for (const kind of session.enabled.value)
    if (!contextFor(kind).readonly) {
        session.update(kind, value[kind] || []);
        editors.get(kind)?.replace(value[kind] || []);
    } }
defineExpose({ validate, snapshot, accept, discard, replace, dirty: session.dirty });
</script>
<style scoped>.metadata-editor {min-width:0;display:grid;gap:8px}.metadata-editor__section {min-width:0}</style>
