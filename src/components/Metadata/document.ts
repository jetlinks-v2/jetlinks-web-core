import { cloneDeep, isEqual } from 'lodash-es';
import { computed, ref, watch } from 'vue';
import Schema from 'async-validator';
import { objectFieldRules } from './components/Object/rules';
import { validateMetadataFields, validateMetadataType } from './validation';
import type { MetadataDocument, MetadataItem, MetadataSection } from './types';
export const metadataSections: readonly MetadataSection[] = ['properties', 'functions', 'events', 'tags'];
export function enabledMetadataSections(sections: readonly MetadataSection[] = metadataSections) { return [...new Set(sections.filter(kind => metadataSections.includes(kind)))]; }
export async function validateMetadataSection(rows: MetadataItem[], kind: MetadataSection, t: (key: string) => string) {
    for (let index = 0; index < rows.length; index++) {
        const row = rows[index], rules = objectFieldRules(() => rows, t, row);
        const { valueType, ...identity } = rules;
        await new Schema(kind === 'functions' ? identity : rules).validate(row);
        if (kind === 'functions') {
            await validateMetadataFields(row.inputs || [], t);
            if (row.output?.type)
                await validateMetadataType(row.output, t);
        }
        else
            await validateMetadataType(row.valueType || {}, t);
    }
}
/** Keeps the whole document intact while hosts expose only selected editable sections. */
export function useMetadataDocument(props: Readonly<{
    value: MetadataDocument;
    scopeKey: string;
    readonly?: boolean;
    sections?: readonly MetadataSection[];
}>, emit: (value: MetadataDocument) => void) {
    const draft = ref(cloneDeep(props.value)), baseline = ref(cloneDeep(props.value)), incoming = ref<MetadataDocument>();
    const dirty = computed(() => !isEqual(draft.value, baseline.value)), enabled = computed(() => enabledMetadataSections(props.sections));
    watch(() => [props.scopeKey, props.value] as const, ([scope, value], previous) => {
        if (scope === previous?.[0] && isEqual(value, draft.value))
            return;
        if (scope === previous?.[0] && dirty.value) {
            incoming.value = cloneDeep(value);
            return;
        }
        draft.value = cloneDeep(value);
        baseline.value = cloneDeep(value);
        incoming.value = undefined;
    });
    function update(kind: MetadataSection, rows: MetadataItem[]) {
        if (props.readonly || !enabled.value.includes(kind))
            return;
        draft.value = { ...draft.value, [kind]: cloneDeep(rows) };
        emit(cloneDeep(draft.value));
    }
    function accept(snapshot: MetadataDocument) { baseline.value = cloneDeep(snapshot); incoming.value = undefined; }
    function discard() { draft.value = cloneDeep(incoming.value || baseline.value); baseline.value = cloneDeep(draft.value); incoming.value = undefined; emit(cloneDeep(draft.value)); }
    return { draft, baseline, dirty, incoming, enabled, update, accept, discard };
}
