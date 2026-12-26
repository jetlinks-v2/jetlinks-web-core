<template>
  <a-modal open centered class="jl-modal--plain" :width="764" :closable="!locked" :mask-closable="false"
    :keyboard="!locked && !picking" @cancel="close">
    <template #title>
      <div class="mapping-heading">
        <slot name="icon" />
        <div>
          {{ t('title') }} <a-tag v-if="readonly">{{ t('readonly') }}</a-tag>
          <div class="mapping-context">
            <strong>{{ target.subject.name }}</strong><span v-if="target.location"> · {{ target.location }}</span>
          </div>
        </div>
      </div>
    </template>
    <div class="mapping-body">
      <section v-if="discard">
        <h3>{{ t('discardTitle') }}</h3>
        {{ t('discardHint') }}
      </section>
      <section v-else-if="latest">
        <h3>{{ t('compare') }}</h3>
        <p>{{ t(conflicts.length ? 'compareHint' : 'noConflict') }}</p>
        <div v-for="row in conflicts" :key="row.key" class="mapping-row">
          <strong>{{ row.label }}</strong>
          <div>
            <div>{{ t('theirs', { value: row.latestName }) }}</div>
            <div>{{ t('mine', { value: row.current }) }}</div>
          </div>
        </div>
      </section>
      <section v-else-if="reviewing">
        <h3>{{ t('review') }}</h3>
        <p>{{ t('reviewHint') }}</p>
        <div v-for="row in controls" :key="row.key" class="mapping-row">
          <strong>{{ row.label }}</strong><span>{{ row.current }}</span>
        </div>
      </section>
      <template v-else>
        <a-select v-if="types.length > 1" v-model:value="type" class="type-select" :options="types"
          :disabled="locked || changes.size > 0" :field-names="{ label: 'name', value: 'id' }"
          :placeholder="t('chooseType')" :aria-label="t('chooseType')" />
        <a-alert v-if="failure" type="error" show-icon :message="t(failure)">
          <template #action>
            <a-button v-if="needsComparison" type="link" :loading="loading" @click="compare">{{ t('compare') }}</a-button>
            <a-button v-else-if="failure === 'read'" type="link" @click="refresh++">{{ t('retry') }}</a-button>
          </template>
        </a-alert>
        <a-alert v-if="data?.preview" type="info" show-icon :message="t('newItems')" />
        <a-spin :spinning="loading || busy">
          <a-empty v-if="data && !groups.length" :description="t('empty')" />
          <a-form v-else-if="data" :disabled="blocked" @submit.prevent>
            <section v-for="group in groups" :key="group.kind">
              <div class="mapping-group">
                <h3>{{ t(group.kind) }} <a-tag v-if="group.kind === 'action' && !readonly">{{ t('optional') }}</a-tag></h3>
                <template v-if="!readonly">
                  <a-button v-if="group.kind === 'action' && !showControls" size="small" @click="expanded = true">
                    {{ t('setControls') }}
                  </a-button>
                  <slot v-else name="source" :kind="group.kind" :source="group.source" :disabled="blocked"
                    :select="(source: MappingSourceReference) => chooseSource(group.kind, source)">
                    <span class="mapping-context">{{ group.source?.name }}</span>
                  </slot>
                </template>
              </div>
              <p v-if="group.kind === 'action' && !showControls">{{ t(readonly ? 'unset' : 'optionalHint') }}</p>
              <template v-else>
                <div v-for="row in group.rows" :key="row.key" class="mapping-row">
                  <div>
                    {{ row.label }} <small v-if="row.unit">{{ units.format(row.unit) }}</small>
                    <div v-if="!readonly && row.current && !row.chosen && row.options.length" class="mapping-context">
                      {{ row.otherSource ? t('currentSource', { value: row.current }) : row.current }}
                    </div>
                  </div>
                  <div v-if="readonly" class="mapping-field">
                    <span>{{ row.current || row.chosen?.label || t('unset') }}</span>
                    <a-tag v-if="row.inherited">{{ t('default') }}</a-tag>
                  </div>
                  <div v-else class="mapping-field">
                    <button v-if="row.single" type="button" class="mapping-single" :disabled="blocked"
                      @click="choose(row.member, row.options[0].item)">
                      <span>{{ row.options[0].label }}</span><span>＋ {{ t('use') }}</span>
                    </button>
                    <a-select v-else-if="row.options.length" show-search option-filter-prop="label" option-label-prop="label"
                      :aria-label="row.label" :value="row.chosen?.value" :disabled="blocked"
                      :placeholder="t(placeholders[group.kind])"
                      @dropdown-visible-change="picking = $event" @keydown.esc.stop
                      @change="pick(row, $event)">
                      <a-select-option v-for="option in row.options" :key="option.value" :value="option.value" :label="option.label">
                        <SelectOption :label="option.name" :description="option.description" />
                      </a-select-option>
                    </a-select>
                    <span v-else class="mapping-context">{{ row.current || t(group.source ? 'noMatch' : 'unset') }}</span>
                    <a-tag v-if="row.inherited">{{ t('default') }}</a-tag>
                    <a-button v-if="row.changed" :aria-label="row.label + ' · ' + t('undo')"
                      type="link" size="small" @click="changes.delete(row.key)">
                      {{ t('undo') }}
                    </a-button>
                    <a-button v-else-if="row.direct" type="link" size="small" @click="choose(row.member)">
                      {{ t(row.canRestore ? 'restore' : 'remove') }}
                    </a-button>
                  </div>
                  <div v-if="row.fieldRows.length" class="mapping-fields">
                    <div v-for="field in row.fieldRows" :key="field.id" class="mapping-field-row">
                      <span><span v-if="field.required && !readonly" class="required">*</span>{{ field.label }}</span>
                      <span v-if="readonly || !field.options.length" class="mapping-context">
                        {{ field.selected || t(field.value ? 'fieldMissing' : 'skipField') }}
                      </span>
                      <a-select v-else show-search option-filter-prop="label" :allow-clear="!field.required"
                        :aria-label="row.label + ' · ' + field.label" :disabled="blocked"
                        :value="field.selected ? field.value : undefined" :options="field.options"
                        :placeholder="t(field.value ? 'fieldMissing' : field.required ? 'chooseField' : 'optionalField')"
                        @dropdown-visible-change="picking = $event" @keydown.esc.stop
                        @change="chooseField(row, field.id, $event)" />
                    </div>
                  </div>
                  <div v-if="row.incomplete" class="mapping-context field-hint">{{ t('completeFields') }}</div>
                </div>
                <p v-if="group.kind === 'action' && !readonly">{{ t('controlHint') }}</p>
              </template>
            </section>
          </a-form>
        </a-spin>
      </template>
    </div>
    <template #footer>
      <div class="mapping-footer">
        <span class="mapping-context">{{ changes.size ? t('pending', { count: changes.size }) : '' }}</span>
        <a-button v-if="readonly" :disabled="locked" @click="close">{{ t('close') }}</a-button>
        <a-space v-else-if="discard">
          <a-button :disabled="locked" @click="!locked && emit('close')">{{ t('discard') }}</a-button>
          <a-button type="primary" @click="discard = false">{{ t('continue') }}</a-button>
        </a-space>
        <a-space v-else-if="latest">
          <a-button v-if="conflicts.length" @click="resolveConflict(false)">{{ t('useLatest') }}</a-button>
          <a-button type="primary" @click="resolveConflict(true)">{{ t('keep') }}</a-button>
        </a-space>
        <a-space v-else>
          <a-button :disabled="locked" @click="close">{{ t(reviewing ? 'back' : 'cancel') }}</a-button>
          <a-button type="primary" :loading="saving" :disabled="!changes.size || incomplete || blocked" @click="submit">
            {{ t(reviewing ? 'confirm' : controls.length ? 'reviewSave' : 'save') }}
          </a-button>
        </a-space>
      </div>
    </template>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useValueUnits } from '../../hooks/useValueUnit'
import { useI18n } from 'vue-i18n'
import SelectOption from '../SelectOption/index.vue'
import type { MappingSourceReference, MappingTarget, MappingType, MappingRequest } from '../../object-capability/modelMapping'
import { useObjectModelMapping } from '../../object-capability/useObjectModelMapping'

const props = defineProps<{ target: MappingTarget; types: MappingType[]; request: MappingRequest; readonly?: boolean; busy?: boolean }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const placeholders = { property: 'chooseReading', event: 'chooseEvent', action: 'chooseControl' }
const { t: translate } = useI18n()
const t = (key: string, values = {}) => translate('components.ObjectModelMapping.' + key, values)
const { type, data, groups, controls, changes, choose, chooseField, incomplete, chooseSource, expanded, reviewing, saving, loading, failure, needsComparison,
  refresh, submit, latest, conflicts, compare, resolveConflict } = useObjectModelMapping(props, () => emit('saved'))
const units = useValueUnits()
watch(() => groups.value.some(group => group.rows.some(row => row.unit)), hasUnit => {
  if (hasUnit) void units.load()
}, { immediate: true })

const showControls = computed(() => expanded.value || groups.value.some(group =>
  group.kind === 'action' && group.rows.some(row => row.active || row.direct || row.changed)))
const locked = computed(() => saving.value || props.busy)
const blocked = computed(() => props.readonly || locked.value || loading.value || needsComparison.value || failure.value === 'changed')
const discard = ref(false)
const picking = ref(false)

function pick(row: (typeof groups.value)[number]['rows'][number], value: unknown) {
  const selected = row.options.find(option => option.value === value)
  if (selected) choose(row.member, selected.item)
}

function close() {
  if (locked.value) return
  if (reviewing.value) reviewing.value = false
  else if (discard.value) discard.value = false
  else if (changes.size) discard.value = true
  else emit('close')
}
</script>

<style scoped lang="less">
.mapping-heading, .mapping-group, .mapping-field, .mapping-footer, .mapping-single, h3 {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.mapping-group, .mapping-footer, .mapping-single { justify-content: space-between; }
.mapping-body { max-height: 65vh; overflow-y: auto; overscroll-behavior: contain; }
.mapping-context, small, p {
  color: var(--text-color-secondary);
  font-size: var(--fs-13);
  font-weight: 400;
  overflow-wrap: anywhere;
}
.type-select { width: 100%; margin-bottom: var(--space-3); }
section { padding-block: var(--space-3); }
section + section { border-top: 1px solid var(--jet-theme-border-color-1); }
h3 { margin: 0; font-size: var(--fs-16); font-weight: 600; }
p { margin: var(--space-2) 0 0; }
.mapping-row, .mapping-field-row {
  display: grid;
  grid-template-columns: 29% minmax(0, 1fr);
  gap: var(--space-3);
  align-items: center;
}
.mapping-row {
  min-height: 58px;
  padding-block: var(--space-2);
  overflow-wrap: anywhere;
}
.mapping-row + .mapping-row { border-top: 1px solid var(--jet-theme-border-color-1); }
.mapping-field > :first-child { flex: 1; min-width: 0; }
.mapping-fields, .field-hint { grid-column: 1 / -1; }
.mapping-fields { display: grid; gap: var(--space-2); }
.mapping-field-row { font-size: var(--fs-13); }
.mapping-field-row > span:first-child { padding-inline-start: var(--space-4); }
.mapping-field-row > .ant-select { min-width: 0; }
.required { color: var(--ant-color-error); margin-inline-end: var(--space-1); }
.mapping-single {
  border: 0;
  border-radius: var(--jet-theme-radius-md, 12px);
  padding: var(--space-2) var(--space-3);
  background: var(--primary-color-1);
  text-align: start;
  cursor: pointer;
  span:last-child { color: var(--ant-color-link); white-space: nowrap; }
}
@media (max-width: 740px) {
  .mapping-row, .mapping-field-row { grid-template-columns: minmax(0, 1fr); gap: var(--space-1); }
  .mapping-field-row > span:first-child { padding-inline-start: 0; }
  .mapping-group, .mapping-footer { flex-wrap: wrap; }
}
</style>
