<script setup lang="ts">
import { computed, nextTick, ref, useSlots, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { message } from 'ant-design-vue'
import { CheckOutlined, DownOutlined, SlidersOutlined } from '@ant-design/icons-vue'
import { cloneDeep } from 'lodash-es'
import ObjectTypeIcon from '../IconValue/ObjectTypeIcon.vue'
import { getObjectMemberIcon } from '../IconValue/objectMemberIcons'
import ObjectParameters from './ObjectParameters.vue'
import ObjectDataView from './ObjectDataView.vue'
import EventMappingFields from './EventMappingFields.vue'
import SelectOption from '../SelectOption/index.vue'
import { useSourceMapping } from '../../object-capability/useSourceMapping'
import type { ObjectMember, ObjectReference, ObjectPropertyMetadata } from '../../object-capability/types'
import type { Binding, MappingMember } from '../../object-capability/modelMapping'
import { valueFieldName } from '../../object-capability/valueDisplay'
import { completeFixedInputs, fixedInputFields, type EditorProps } from '../../object-capability/sourceMapping'
import { objectUsageKey } from '../../object-capability/usages'
import { sourceMappingMessages } from './sourceMappingMessages'

const props = defineProps<EditorProps>()
const slots = useSlots()
const menu = ref<HTMLElement>()
function setMenu(el: unknown) { menu.value = el instanceof HTMLElement ? el : undefined }
const emit = defineEmits<{
  saved: [binding: Binding]
  cancel: []
  'pick-source': [target?: string]
  'change-type': []
  'edit-model': []
  reload: []
  busy: [value: boolean]
  dirty: [value: boolean]
}>()
const { t, locale } = useI18n({ useScope: 'local', messages: sourceMappingMessages })
const fields = new Map<string, HTMLElement>()
function registerField(key: string, element: unknown) {
  if (element instanceof HTMLElement) fields.set(key, element)
  else fields.delete(key)
}
const { loaded, busy, saving, emptyTemplate, error, refresh, dirty, rows, groups, templateEmpty, canSave,
  sources, focused, add, pick, apply, change, chooseField, submit, undo, canUndo, carried, orphanSources, presetBlocked, presetsFor } =
  useSourceMapping(props, key => nextTick(() => {
    fields.get(key)?.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled])')?.focus()
  }))
function memberIcon(item: MappingMember) {
  return item.ref.kind === 'event' ? 'BellOutlined' : getObjectMemberIcon(item as ObjectMember)
}
const picker = ref<string>()
const expanded = ref(false)
const visibleRows = computed(() => {
  const { primary, other } = groups.value
  return other.length ? [...primary, null, ...(expanded.value ? other : [])] : primary
})
function restoreHint(row: typeof rows.value[number]) {
  if (!row.restoreLabel) return t('presetUnavailable')
  return t(row.restoreUnit ? 'restoreWithUnit' : 'restoreTo', { source: row.restoreLabel, unit: row.restoreUnit })
}
const notice = computed(() => error.value || (presetBlocked.value ? 'presetReadOnly' : loaded.value?.incomplete ? 'partial' : ''))
const canRetry = computed(() => !loaded.value || presetBlocked.value || notice.value === 'partial' || notice.value === 'stale')
const controls = computed(() => rows.value.filter(row => row.changedControl))
watch(saving, value => emit('busy', value), { immediate: true, flush: 'sync' })
watch(dirty, value => emit('dirty', value), { immediate: true, flush: 'sync' })
watch([() => props.businessTypeId, () => props.subject.id, refresh], () => {
  closePicker(false)
  editing.value = undefined
  expanded.value = false
})
function reload() {
  if (props.template && props.providers) emit('reload')
  else refresh.value++
}

type Row = typeof rows.value[number]
const activeRow = computed(() => rows.value.find(row => row.key === picker.value))
const selectingDevice = ref(false)
const selectedKey = ref('')
const search = ref('')
const confirmDetach = ref('')
const menuDevice = computed(() => sources.value.find(item => item.key === selectedKey.value))
const activeOptions = computed(() => (activeRow.value?.options ?? []).filter(option =>
  !selectedKey.value || option.sourceKey === selectedKey.value))
const filteredOptions = computed(() => {
  const query = search.value.trim().toLowerCase()
  return query ? activeOptions.value.filter(item =>
    [item.label, item.entry.ref.id, item.description].some(value => value?.toLowerCase().includes(query))) : activeOptions.value
})
const presets = computed(() => activeRow.value ? presetsFor(activeRow.value, selectedKey.value) : [])
function chooseText(row: Row) {
  if (row.chosen) return row.chosen.label
  if (row.conflict) return t('conflict')
  if (row.missing) return t('unavailable')
  if (row.inactive) return t('inactive')
  if (!row.hint) return t('device')
  const member = t(row.kind === 'property' ? 'chooseProperty' : row.kind === 'action' ? 'chooseAction' : 'chooseEvent')
  return t('withSource', { device: row.hint.label, member })
}
function focusOptions() {
  nextTick(() => {
    const host = menu.value
    if (!host) return
    const target = host.querySelector('input') ?? host.querySelector<HTMLButtonElement>('.mapping-option[aria-pressed="true"]')
      ?? host.querySelector<HTMLButtonElement>('.mapping-option') ?? host.querySelector('button')
    target?.focus({ preventScroll: true })
  })
}
function closePicker(restoreFocus = true) {
  const key = picker.value
  picker.value = undefined
  focused.value = selectedKey.value = search.value = confirmDetach.value = ''
  if (restoreFocus && key) nextTick(() => fields.get(key)?.querySelector('button')?.focus({ preventScroll: true }))
}
function openPicker(row: Row, open: boolean) {
  if (!open) {
    if (picker.value === row.key) closePicker(false)
    return
  }
  search.value = confirmDetach.value = ''
  picker.value = row.key
  selectedKey.value = row.conflict ? '' : row.selectedKey || row.hint?.key || ''
  if (!menuDevice.value && !row.conflict) return switchDevice(row.key)
  selectingDevice.value = false
  focusOptions()
}
function switchDevice(key: string) {
  focused.value = key
  selectingDevice.value = true
  confirmDetach.value = ''
  if (!slots['source-picker']) {
    picker.value = undefined
    emit('pick-source', key)
  }
}
async function select(source: ObjectReference) {
  const key = picker.value
  if (!key || busy.value) return
  const result = await pick(key, source)
  if (picker.value !== key || result === 'aborted') return
  if (result === 'applied') return closePicker()
  selectedKey.value = objectUsageKey(source)
  selectingDevice.value = false
  search.value = confirmDetach.value = ''
  focusOptions()
}
type Option = Row['options'][number]
const parameters = ref<InstanceType<typeof ObjectParameters>>()
const editing = ref<{ key: string; option: Option; fields: ObjectPropertyMetadata[]; values: Record<string, unknown> }>()
const editingRow = computed(() => rows.value.find(row => row.key === editing.value?.key))
function runInputs(row: Row) {
  const model = row.target.metadata
  return 'inputs' in model ? model.inputs?.map(field => valueFieldName(field, locale.value)).join(', ') : ''
}
function description(row: Row, option: Option) {
  if (row.kind !== 'action') return option.description
  const fixed = fixedInputFields(row.target, option.entry).map(field => valueFieldName(field, locale.value))
  const runtime = runInputs(row)
  const parts = [fixed.length && t('fixed') + ' · ' + fixed.join(', '), runtime && t('atRun') + ' · ' + runtime]
  return [option.description, parts.filter(Boolean).join(' / ') || t('noInputs')].filter(Boolean).join(' · ')
}
function setSource(row: Row, value: unknown) {
  const option = row.options.find(item => item.value === value)
  if (!option || busy.value) return
  if (!props.template) closePicker()
  const fields = fixedInputFields(row.target, option.entry)
  if (!fields.length) return change(row, value)
  editing.value = {
    key: row.key, option,
    fields: fields.map(field => ({ ...field, expands: { ...field.expands, required: true } })),
    values: option.chosen
      ? cloneDeep(Object.fromEntries(Object.entries(row.fixedInputs ?? {}).filter(([id]) => fields.some(field => field.id === id))))
      : {},
  }
}
function applyInputs() {
  const row = editingRow.value
  const draft = editing.value
  if (!draft || !row || busy.value) return
  const values = parameters.value?.accept()
  if (!values) return
  if (!completeFixedInputs(draft.fields, values)) {
    message.warning(t('incomplete'))
    return
  }
  change(row, draft.option.value, values)
  editing.value = undefined
}
function usePreset(item: typeof presets.value[number], preset?: Binding) {
  apply(item.source, item.relationId, preset)
  closePicker()
}
function moveOption(event: KeyboardEvent, step: number) {
  if (!menu.value || selectingDevice.value) return
  const buttons = Array.from(menu.value.querySelectorAll<HTMLButtonElement>('.mapping-option'))
  if (!buttons.length) return
  event.preventDefault()
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
  buttons[index < 0 ? (step > 0 ? 0 : buttons.length - 1) : (index + step + buttons.length) % buttons.length].focus()
}
async function save() {
  const saved = await submit()
  if (!saved) return false
  message.success(t('saved'))
  emit('saved', saved)
  return true
}
defineExpose({ save })
</script>

<template>
  <div class="mapping-editor">
    <a-alert v-if="notice" :message="t(notice)" :type="presetBlocked || notice === 'partial' ? 'warning' : 'error'" show-icon>
      <template #action>
        <a-popconfirm v-if="canRetry && dirty" :title="t('discard')" @confirm="reload">
          <a-button type="link" size="small" :disabled="busy">{{ t('retry') }}</a-button>
        </a-popconfirm>
        <a-button v-else-if="canRetry" type="link" size="small" :disabled="busy" @click="reload">{{ t('retry') }}</a-button>
      </template>
    </a-alert>
    <a-spin :spinning="busy">
      <template v-if="loaded">
        <small v-if="template && loaded.binding.modelRevision !== modelRevision">{{ t('appliedModel', { revision: loaded.binding.modelRevision }) }}</small>
        <a-alert v-for="item in orphanSources" :key="item.presetKey" type="warning"
          :message="item.label + ' · ' + t('sourceGone')">
          <template #action>
            <a-popconfirm :title="t('stopConfirm', { name: item.label })" @confirm="apply(item.source, item.relationId)">
              <a-button type="link" size="small" :disabled="busy">{{ t('detach') }}</a-button>
            </a-popconfirm>
          </template>
        </a-alert>
        <a-empty v-if="templateEmpty" :description="t(templateEmpty)">
          <a-button v-if="templateEmpty === 'noSources'" @click="emit('edit-model')">{{ t('editModel') }}</a-button>
          <a-button v-else @click="emit('change-type')">{{ t('changeType') }}</a-button>
        </a-empty>
        <a-empty v-else-if="!template && !rows.length" :description="t('empty')" />
        <div v-else-if="visibleRows.length" class="mapping-rows">
          <template v-for="row in visibleRows" :key="row?.key ?? 'other'">
            <a-button v-if="!row" class="mapping-other" type="link" :aria-expanded="expanded" @click="expanded = !expanded">
              <DownOutlined :rotate="expanded ? 180 : 0" />{{ t('other', { count: groups.other.length }) }}
            </a-button>
            <div v-else class="mapping-row">
              <div class="mapping-name">
                <AIcon :type="memberIcon(row.target)" :title="t(row.kind)" />
                <span>{{ row.label }} <small v-if="row.unit">{{ row.unit }}</small></span>
              </div>
              <div v-if="presetBlocked" class="mapping-choice">
                {{ row.chosen || row.missing || row.inactive ? chooseText(row) : '—' }}
              </div>
              <div v-else :ref="el => registerField(row.key, el)" class="mapping-choice">
                <a-popover v-if="!template" :open="picker === row.key" trigger="click" placement="bottomLeft" transition-name=""
                  destroy-tooltip-on-hide @open-change="openPicker(row, $event)">
                  <template #content>
                    <div v-if="picker === row.key" :ref="setMenu" class="source-picker" :class="{ 'member-menu': !selectingDevice }"
                      @keydown.esc.stop.prevent="closePicker()" @keydown.down="moveOption($event, 1)" @keydown.up="moveOption($event, -1)">
                      <slot v-if="selectingDevice" name="source-picker" :select="select" :cancel="closePicker" />
                      <template v-else>
                        <div class="source-heading">
                          <span><ObjectTypeIcon v-if="menuDevice" :type-id="menuDevice.source.type" /> {{ menuDevice?.label || t('conflict') }}</span>
                          <a-button class="mapping-switch" size="small" type="link" @click="switchDevice(row.key)">{{ t('switchDevice') }}</a-button>
                        </div>
                        <div v-if="menuDevice?.incomplete" class="source-heading" role="alert">
                          <small>{{ t(activeOptions.length ? 'partial' : 'sourceError') }}</small>
                          <a-button type="link" size="small" :disabled="busy" @click="add(menuDevice.source, true)">{{ t('retry') }}</a-button>
                        </div>
                        <a-input v-if="activeOptions.length > 8" v-model:value="search" allow-clear
                          :aria-label="t('find')" :placeholder="t('find')" @press-enter="filteredOptions.length === 1 && setSource(row, filteredOptions[0].value)" />
                        <div v-if="filteredOptions.length" class="mapping-options">
                          <button v-for="option in filteredOptions" :key="option.value" type="button" class="mapping-option"
                            :aria-label="option.label" :aria-pressed="option.chosen" @click="setSource(row, option.value)">
                            <SelectOption :icon="memberIcon(option.entry)" :label="menuDevice ? option.title : option.label" :description="description(row, option)" />
                            <CheckOutlined v-if="option.chosen" />
                          </button>
                        </div>
                        <a-empty v-else-if="!menuDevice?.incomplete" :description="t(search ? 'noMatch' : 'noMatchHere')" />
                        <div v-for="item in presets" :key="item.presetKey" class="preset-actions">
                          <template v-if="confirmDetach === item.presetKey">
                            <span>{{ t('stopConfirm', { name: item.label }) }}</span>
                            <a-button size="small" @click="confirmDetach = ''">{{ t('cancelDetach') }}</a-button>
                            <a-button size="small" type="primary" @click="usePreset(item)">{{ t('detach') }}</a-button>
                          </template>
                          <template v-else>
                            <small>{{ menuDevice?.key === item.key ? t('preset') : item.label }}</small>
                            <small v-if="item.retained">{{ t('retained', { count: item.retained }) }}</small>
                            <a-button v-if="item.update" size="small" type="link" @click="usePreset(item, item.update)">{{ t('update') }}</a-button>
                            <a-button v-if="item.pinned" size="small" type="link" @click="confirmDetach = item.presetKey">{{ t('detach') }}</a-button>
                            <a-button v-else-if="item.defaults.length === 1" size="small" type="link"
                              @click="usePreset(item, item.defaults[0])">{{ t('use') }}</a-button>
                            <template v-else>
                              <a-button v-for="preset in item.defaults" :key="preset.id" size="small" type="link"
                                @click="usePreset(item, preset)">{{ t('use') }} · {{ preset.objectId }}</a-button>
                            </template>
                          </template>
                        </div>
                      </template>
                    </div>
                  </template>
                  <button type="button" class="mapping-trigger" :aria-label="row.label + ' · ' + chooseText(row)"
                    :disabled="busy" :aria-expanded="picker === row.key" :class="{ warning: row.conflict || row.missing }">
                    <ObjectTypeIcon v-if="row.chosen" :type-id="row.chosen.source.type" />
                    <span class="mapping-label" :class="{ placeholder: !row.chosen && !row.hint }">{{ chooseText(row) }}</span>
                    <DownOutlined />
                  </button>
                </a-popover>
                <a-select v-else show-search :bordered="false" option-label-prop="label" option-filter-prop="label"
                  :disabled="busy || !row.options.length" :aria-label="row.label" :value="row.chosen?.value"
                  :placeholder="t(row.missing ? 'unavailable' : row.options.length ? 'choose' : 'noMatch')"
                  @select="setSource(row, $event)">
                  <a-select-option v-for="option in row.options" :key="option.value" :value="option.value" :label="option.label">
                    <SelectOption :icon="memberIcon(option.entry)" :label="option.label" :description="description(row, option)" />
                  </a-select-option>
                </a-select>
                <a-tooltip v-if="row.chosen && row.fixedFields.length" :title="t('fixed')">
                  <a-button type="text" size="small" :disabled="busy" :aria-label="row.label + ' · ' + t(row.missingInputs ? 'incomplete' : 'fixed')"
                    :class="{ 'mapping-required': row.missingInputs }" @click="setSource(row, row.chosen.value)">
                    <SlidersOutlined /><span v-if="row.missingInputs">{{ t('incomplete') }}</span>
                  </a-button>
                </a-tooltip>
              </div>
              <div class="mapping-state">
                <small v-if="row.inherited && row.chosen">{{ t('inherited') }}</small>
                <a-tooltip v-if="!presetBlocked && row.restore" :title="restoreHint(row)" :trigger="['hover', 'focus']">
                  <a-button :disabled="busy" size="small" type="link"
                    :aria-label="row.label + ' · ' + t('restore') + ' · ' + restoreHint(row)" @click="change(row)">
                    {{ t('restore') }}
                  </a-button>
                </a-tooltip>
                <a-button v-else-if="!presetBlocked && row.remove" :disabled="busy" size="small" type="link"
                  :aria-label="row.label + ' · ' + t('remove')" @click="change(row)">
                  {{ t('remove') }}
                </a-button>
              </div>
              <EventMappingFields v-if="row.fieldRows.length" :fields="row.fieldRows" :label="row.label"
                :readonly="presetBlocked" :disabled="busy" :incomplete="row.missingFields"
                @change="(id, value) => chooseField(row, id, value)" />
            </div>
          </template>
        </div>
      </template>
    </a-spin>
    <a-modal v-if="editing && editingRow" open centered class="jl-modal--plain" :mask-closable="false" :width="460"
      :ok-text="t('apply')" :cancel-text="t('cancel')" @ok="applyInputs" @cancel="editing = undefined">
      <template #title><SlidersOutlined /> {{ editingRow.label }} · {{ t('fixed') }}</template>
      <div class="mapping-function"><AIcon :type="memberIcon(editing.option.entry)" /> {{ editing.option.label }}</div>
      <ObjectParameters ref="parameters" v-model="editing.values" :fields="editing.fields" :object="editing.option.source" inline-arrays />
      <small v-if="runInputs(editingRow)" class="mapping-runtime">{{ t('atRun') }} · {{ runInputs(editingRow) }}</small>
    </a-modal>
    <div v-if="!template || dirty || groups.primary.length" class="mapping-footer">
      <div v-if="!template && canUndo" class="mapping-feedback">
        <small v-if="carried" role="status">{{ t('filled', { count: carried }) }}</small>
        <a-button size="small" type="link" :disabled="busy" @click="closePicker(false); undo()">{{ t('undo') }}</a-button>
      </div>
      <small v-if="dirty && emptyTemplate">{{ t('keepOne') }}</small>
      <a-button :disabled="saving" @click="emit('cancel')">{{ t('cancel') }}</a-button>
      <a-popconfirm v-if="controls.length" :ok-text="t('confirm')" @confirm="save">
        <template #title>
          <strong>{{ t('controls') }}</strong>
          <div v-for="item in controls" :key="item.key" class="mapping-control">
            {{ item.label }} · {{ item.chosen?.label || t(item.missing ? 'unavailable' : 'remove') }}
            <template v-if="item.chosen && item.fixedInputs">
              <div v-for="field in item.fixedFields" :key="field.id" class="mapping-argument">
                {{ valueFieldName(field, locale) }} ·
                <ObjectDataView v-if="field.valueType.type === 'enum' || field.valueType.type === 'boolean'"
                  :value="item.fixedInputs[field.id]" :metadata="field.valueType" compact />
                <template v-else>{{ String(item.fixedInputs[field.id]) }}</template>
              </div>
            </template>
          </div>
        </template>
        <a-button :disabled="!canSave" type="primary">{{ t('save') }}</a-button>
      </a-popconfirm>
      <a-button v-else :disabled="!canSave" type="primary" @click="save">{{ t('save') }}</a-button>
    </div>
  </div>
</template>

<style scoped lang="less">
.source-picker { width: min(336px, calc(100vw - 64px)); }
.member-menu { max-height: 60vh; overflow: auto; }
.mapping-control { max-width: min(360px, 72vw); overflow-wrap: anywhere; }
.mapping-control + .mapping-control { margin-top: var(--space-2); }
.mapping-argument { font-size: var(--fs-12); color: var(--text-color-secondary); font-weight: 400; }
.mapping-function { margin-bottom: var(--space-3); overflow-wrap: anywhere; }
.mapping-runtime { display: block; margin-top: var(--space-3); color: var(--text-color-secondary); }
.mapping-editor { min-width: 0; container-type: inline-size; }
.mapping-name, .mapping-state, .mapping-footer, .source-heading, .preset-actions, .mapping-feedback {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}
.mapping-trigger, .mapping-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  width: 100%;
  font: inherit;
  text-align: start;
  border: none;
  border-radius: var(--ant-border-radius);
  padding: var(--space-1) var(--space-2);
  color: inherit;
  background: transparent;
  cursor: pointer;
  overflow-wrap: anywhere;
  &:not(:disabled):hover { background: var(--ant-color-fill-quaternary); }
  &:focus-visible { outline: 2px solid var(--ant-color-primary); outline-offset: -2px; }
  &:disabled { cursor: wait; }
}
.mapping-trigger {
  min-height: 32px;
  min-width: 0;
  .mapping-label { flex: 1; }
  .placeholder, .anticon { color: var(--text-color-secondary); }
  .anticon { font-size: var(--fs-12); }
  &.warning .placeholder { color: var(--ant-color-warning-text); }
}
.source-heading { justify-content: space-between; padding: 0 var(--space-1) var(--space-2); overflow-wrap: anywhere; }
.mapping-options { max-height: 34vh; overflow: auto; }
.mapping-option[aria-pressed="true"] { color: var(--ant-color-link); background: var(--primary-color-1); }
.preset-actions { border-top: 1px solid var(--jet-theme-border-color-1); margin-top: var(--space-2); padding-top: var(--space-2); flex-wrap: wrap; }
.preset-actions > small:first-child { flex: 1; min-width: 70px; overflow-wrap: anywhere; }
.mapping-feedback { margin-inline-end: auto; flex-wrap: wrap; }
.mapping-other { margin-top: var(--space-2); }
.mapping-rows { overflow: auto; max-height: 54vh; overscroll-behavior: contain; }
.mapping-row {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(120px, 29%) minmax(0, 1fr) minmax(114px, auto);
  min-height: 54px;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-1);
  border-bottom: 1px solid var(--jet-theme-border-color-1);
}
.mapping-name {
  overflow-wrap: anywhere;
  font-weight: 500;
  .anticon { color: var(--text-color-secondary); }
}
.mapping-choice { display: flex; align-items: center; min-width: 0; }
.mapping-choice .mapping-required { flex-shrink: 0; max-width: 52%; height: auto; white-space: normal; color: var(--ant-color-warning-text); }
.mapping-choice .ant-select { width: 100%; min-width: 0; }
.mapping-choice .ant-select:not(.ant-select-disabled):hover { background: var(--ant-color-fill-quaternary); }
.mapping-state, .mapping-footer { justify-content: flex-end; flex-wrap: wrap; }
.mapping-footer { padding-top: var(--space-4); }
small { font-size: var(--fs-12); color: var(--text-color-secondary); font-weight: 400; }
@container (max-width: 560px) {
  .mapping-row { grid-template-columns: 1fr auto; gap: 0; }
  .mapping-choice { grid-row: 2; grid-column: 1 / -1; }
}
</style>
