<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { MAX_DEPTH, type Step } from './sequence'
import type { useProcessEditor } from './useProcessEditor'

const props = defineProps<{
  editor: ReturnType<typeof useProcessEditor>
  list: Step[]
  depth: number
  arm?: 'whenTrue' | 'whenFalse'
  before?: number
}>()
const { t } = useI18n()
const { editing, editable, reliable, remaining } = props.editor
const first = computed(() => props.arm === 'whenTrue' && !props.list.length)
const iconOnly = computed(() => props.before !== undefined || (props.arm && props.list.length > 0))
const label = computed(() => {
  const { arm, before, list } = props
  if (before !== undefined) return t('components.ProcessEditor.insert')
  if (!arm) return t('components.ProcessEditor.addStep')
  if (list.length) return t('components.ProcessEditor.' + arm + 'Add')
  return t(first.value ? 'components.ProcessEditor.chooseNext' : 'components.ProcessEditor.otherwise')
})
function add(kind: 'action' | 'branch' | 'wait') {
  props.editor.begin(props.list, props.list.length, kind, props.before)
}
</script>

<template>
  <a-dropdown v-if="editor.conditions && editable && remaining > 0" :disabled="editing !== undefined" :trigger="['click']" placement="bottomLeft">
    <button type="button" class="step-add" :class="{ choice: first, subtle: arm === 'whenFalse', icon: iconOnly }"
      :disabled="editing !== undefined" :aria-label="label" :title="iconOnly ? label : undefined" aria-haspopup="menu">
      <AIcon v-if="!first" type="PlusOutlined" />
      <template v-if="!iconOnly">{{ label }}</template>
      <AIcon v-if="first" type="DownOutlined" />
    </button>
    <template #overlay>
      <a-menu>
        <a-menu-item @click="add('action')">{{ t('components.ProcessEditor.add') }}</a-menu-item>
        <template v-if="!reliable && depth < MAX_DEPTH && remaining >= 2">
          <a-menu-item @click="add('branch')">{{ t('components.ProcessEditor.branch') }}</a-menu-item>
          <a-menu-item @click="add('wait')">{{ t('components.ProcessEditor.wait') }}</a-menu-item>
        </template>
      </a-menu>
    </template>
  </a-dropdown>
</template>

<style scoped>
.step-add {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  min-width: 24px; min-height: 24px; max-width: 100%; padding: 2px; vertical-align: middle;
  color: var(--jet-theme-primary, var(--ant-color-primary)); background: transparent; border: none; border-radius: 4px;
  font: inherit; font-size: 14px; line-height: 1.5; cursor: pointer;
}
.choice { font-size: inherit; text-decoration: underline dotted; text-underline-offset: 5px; }
.choice :deep(.anticon) { font-size: 11px; }
.icon, .subtle { color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); }
.step-add:disabled { cursor: default; opacity: .5; }
.step-add:enabled:is(:hover, :focus-visible), .step-add[aria-expanded=true] {
  color: var(--jet-theme-primary, var(--ant-color-primary)); background: var(--jet-theme-primary-soft, var(--ant-color-primary-bg));
}
</style>
