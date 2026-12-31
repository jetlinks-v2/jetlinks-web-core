<script setup lang="ts">
import { computed, h, ref, useSlots, watch, type SetupContext } from 'vue'
import { Button, Empty, InputSearch, Popover } from 'ant-design-vue'
import { LoadingOutlined, RightOutlined } from '@ant-design/icons-vue'
import { useI18n } from 'vue-i18n'
import StreamList from '../StreamList/index.vue'
import { selectionKey } from '../../object-capability/dashboard'
import { objectOverviewMessages } from './messages'
import type { ObjectContentEntry } from '../../object-capability/types'
const props = defineProps<{ entries: ObjectContentEntry[]; disabled?: boolean; inline?: boolean; active?: ObjectContentEntry; loading?: boolean }>()
const emit = defineEmits<{ choose: [entry: ObjectContentEntry]; dismiss: [] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const open = ref(false), keyword = ref('')
const label = (entry: ObjectContentEntry) => entry.presentation?.label?.() || entry.member?.name || entry.selection.member.id
const actions = computed(() => props.entries.map(entry => ({ id: selectionKey(entry.selection), label: label(entry), entry })))
const filtered = computed(() => {
  const text = keyword.value.trim().toLocaleLowerCase()
  return actions.value.filter(row => !text || [row.label, row.entry.member?.sourceName].some(value => value?.toLocaleLowerCase().includes(text)))
})
const duplicateNames = computed(() => {
  const seen = new Set<string>(), duplicates = new Set<string>()
  for (const row of actions.value) { if (seen.has(row.label)) duplicates.add(row.label); else seen.add(row.label) }
  return duplicates
})
const slots = useSlots()
const fromPicker = ref(false)
const current = computed(() => props.active && selectionKey(props.active.selection))
const pickerPanel = computed(() => !!slots.panel && !!current.value && fromPicker.value && !props.loading)
const onQuick = (id: string) => !fromPicker.value && current.value === id
// 仅提供面板的使用方需要浮层，普通对象页仍直接渲染原按钮。
function QuickAnchor({ id }: { id: string }, { slots: trigger }: SetupContext) {
  if (!slots.panel) return trigger.default?.()
  const shown = onQuick(id) && !props.loading
  return h(Popover, {
    trigger: 'click', placement: 'topRight', open: shown, destroyTooltipOnHide: true,
    'onUpdate:open': (value: boolean) => { if (!value && shown) emit('dismiss') },
  }, {
    // Ant 会给禁用的触发器临时包一层，固定锚点让执行前后按钮尺寸、焦点都保持稳定。
    default: () => h('span', { class: 'object-actions__anchor' }, [
      trigger.default?.(), props.loading && onQuick(id) ? h(LoadingOutlined, { class: 'object-actions__spinner' }) : null,
    ]),
    content: () => shown && slots.panel?.(),
  })
}
function togglePicker(value: boolean) {
  if (!value && pickerPanel.value) emit('dismiss')
  open.value = value && !props.disabled
}
function choose(entry: ObjectContentEntry, picker = false) {
  if (props.disabled || !entry.member || entry.state.status === 'failed') return
  if (props.active && !picker && onQuick(selectionKey(entry.selection))) return
  fromPicker.value = picker
  open.value = false
  emit('choose', entry)
}
watch(() => props.disabled, disabled => { if (disabled) open.value = false })
watch(open, value => { if (!value) keyword.value = '' })
</script>
<template>
  <div class="object-actions" :class="{ 'object-actions--many': actions.length > 3, 'object-actions--inline': inline }">
    <QuickAnchor v-for="row in actions.slice(0, 3)" :key="row.id" :id="row.id">
      <Button class="object-actions__quick" :disabled="disabled || !row.entry.member || row.entry.state.status === 'failed'"
        :aria-haspopup="slots.panel ? 'dialog' : undefined" :aria-expanded="slots.panel ? onQuick(row.id) && !loading : undefined"
        :aria-busy="loading && onQuick(row.id)" :title="[row.label, row.entry.member?.sourceName].filter(Boolean).join('\n')"
        @click="choose(row.entry)">
        <span>{{ row.label }}<small v-if="duplicateNames.has(row.label)">{{ row.entry.member?.sourceName || row.entry.selection.member.providerId }}</small></span>
      </Button>
    </QuickAnchor>
    <Popover v-if="actions.length > 3" :open="open || pickerPanel" trigger="click" :placement="slots.panel ? 'topRight' : 'bottomRight'" @update:open="togglePicker" destroy-tooltip-on-hide :overlay-style="{ maxWidth: 'calc(100vw - 32px)' }">
      <span class="object-actions__more"><Button type="text" :disabled="disabled" aria-haspopup="dialog" :aria-expanded="open || pickerPanel" :aria-busy="loading && fromPicker">
        {{ t('allActions', { count: actions.length }) }}<LoadingOutlined v-if="loading && fromPicker" /><RightOutlined v-else />
      </Button></span>
      <template #content>
        <slot v-if="pickerPanel" name="panel" />
        <section v-else class="object-actions__picker" role="dialog" :aria-label="t('operations')" @keydown.esc.stop="open = false">
          <InputSearch v-model:value="keyword" allow-clear :placeholder="t('searchActions')" :aria-label="t('searchActions')" />
          <StreamList :key="keyword" :data="filtered" :item-height="48">
            <template #renderItem="row"><button type="button" class="object-actions__choice" :disabled="disabled || !row.entry.member || row.entry.state.status === 'failed'" :title="row.label" @click="choose(row.entry, true)"><span>{{ row.label }}</span><small v-if="duplicateNames.has(row.label)">{{ row.entry.member?.sourceName || row.entry.selection.member.providerId }}</small></button></template>
            <template #empty><Empty :image="Empty.PRESENTED_IMAGE_SIMPLE" :description="t('noMatches')" /></template>
          </StreamList>
        </section>
      </template>
    </Popover>
  </div>
</template>
<style scoped>
.object-actions { container-type:inline-size; display:flex; align-items:center; gap:8px; min-width:0; }
.object-actions--inline { container-type:normal; flex-wrap:wrap; }
.object-actions__quick { flex:0 1 auto; min-width:0; }
.object-actions :deep(.object-actions__quick[aria-busy="true"]:disabled) { background:var(--shell-btn-primary-bg, #282342); color:var(--shell-btn-primary-ink, white); }
.object-actions :deep(.object-actions__quick[aria-busy="true"] > span:last-child) { margin-inline-start:0; position:relative; inset-inline-start:6px; }
.object-actions :deep(.object-actions__anchor) { display:inline-flex; position:relative; min-width:0; max-width:100%; }
.object-actions :deep(.object-actions__spinner) { color:var(--shell-btn-primary-ink, white); pointer-events:none; position:absolute; inset-inline-start:5px; inset-block:0; margin-block:auto; height:1em; font-size:12px; display:flex; }
.object-actions__more { flex:none; }
.object-actions > .ant-btn, .object-actions__quick { max-width:100%; overflow:hidden; text-overflow:ellipsis; }
.object-actions small { margin-inline-start:8px; color:var(--ink-3); font-size:var(--fs-12,12px); }
.object-actions__picker { display:flex; flex-direction:column; gap:12px; width:min(360px,calc(100vw - 64px)); height:min(360px,60vh); }
.object-actions__choice { display:flex; align-items:center; gap:8px; width:100%; height:44px; padding:8px; border:0; border-radius:var(--r-2,6px); background:transparent; color:var(--ink-1); text-align:start; font:inherit; cursor:pointer; }
.object-actions__choice > span { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.object-actions__choice > small { flex:none; max-width:40%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:var(--fs-12,12px); color:var(--ink-3); }
.object-actions__choice:hover { background:var(--bg-hover); }
.object-actions__choice:focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
.object-actions__choice:disabled { color:var(--text-color-disabled); cursor:default; }
@container (max-width:460px) { .object-actions--many:not(.object-actions--inline) > .object-actions__quick, .object-actions--many:not(.object-actions--inline) :deep(.object-actions__anchor) { display:none; } }
</style>
