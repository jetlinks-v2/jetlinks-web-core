<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Button, Empty, InputSearch, Popover } from 'ant-design-vue'
import { RightOutlined } from '@ant-design/icons-vue'
import { useI18n } from 'vue-i18n'
import StreamList from '../StreamList/index.vue'
import { selectionKey } from '../../object-capability/dashboard'
import { objectOverviewMessages } from './messages'
import type { ObjectContentEntry } from '../../object-capability/types'
const props = defineProps<{ entries: ObjectContentEntry[]; disabled?: boolean; inline?: boolean }>()
const emit = defineEmits<{ choose: [entry: ObjectContentEntry] }>()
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
function choose(entry: ObjectContentEntry) {
  if (props.disabled || !entry.member || entry.state.status === 'failed') return
  open.value = false
  emit('choose', entry)
}
watch(() => props.disabled, disabled => { if (disabled) open.value = false })
watch(open, value => { if (!value) keyword.value = '' })
</script>
<template>
  <div class="object-actions" :class="{ 'object-actions--many': actions.length > 3, 'object-actions--inline': inline }">
    <Button v-for="row in actions.slice(0, 3)" :key="row.id" class="object-actions__quick" :disabled="disabled || !row.entry.member || row.entry.state.status === 'failed'" :title="[row.label, row.entry.member?.sourceName].filter(Boolean).join('\n')" @click="choose(row.entry)">{{ row.label }}<small v-if="duplicateNames.has(row.label)">{{ row.entry.member?.sourceName || row.entry.selection.member.providerId }}</small></Button>
    <Popover v-if="actions.length > 3" v-model:open="open" trigger="click" placement="bottomRight" destroy-tooltip-on-hide :overlay-style="{ maxWidth: 'calc(100vw - 32px)' }">
      <Button type="text" class="object-actions__more" :disabled="disabled" aria-haspopup="dialog" :aria-expanded="open">{{ t('allActions', { count: actions.length }) }}<RightOutlined /></Button>
      <template #content>
        <section class="object-actions__picker" role="dialog" :aria-label="t('operations')" @keydown.esc.stop="open = false">
          <InputSearch v-model:value="keyword" allow-clear :placeholder="t('searchActions')" :aria-label="t('searchActions')" />
          <StreamList :key="keyword" :data="filtered" :item-height="48">
            <template #renderItem="row"><button type="button" class="object-actions__choice" :disabled="disabled || !row.entry.member || row.entry.state.status === 'failed'" :title="row.label" @click="choose(row.entry)"><span>{{ row.label }}</span><small v-if="duplicateNames.has(row.label)">{{ row.entry.member?.sourceName || row.entry.selection.member.providerId }}</small></button></template>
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
.object-actions__more { flex:none; }
.object-actions > .ant-btn { max-width:100%; overflow:hidden; text-overflow:ellipsis; }
.object-actions small { margin-inline-start:8px; color:var(--ink-3); font-size:var(--fs-12,12px); }
.object-actions__picker { display:flex; flex-direction:column; gap:12px; width:min(360px,calc(100vw - 64px)); height:min(360px,60vh); }
.object-actions__choice { display:flex; align-items:center; gap:8px; width:100%; height:44px; padding:8px; border:0; border-radius:var(--r-2,6px); background:transparent; color:var(--ink-1); text-align:start; font:inherit; cursor:pointer; }
.object-actions__choice > span { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.object-actions__choice > small { flex:none; max-width:40%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:var(--fs-12,12px); color:var(--ink-3); }
.object-actions__choice:hover { background:var(--bg-hover); }
.object-actions__choice:focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
.object-actions__choice:disabled { color:var(--text-color-disabled); cursor:default; }
@container (max-width:460px) { .object-actions--many:not(.object-actions--inline) > .object-actions__quick { display:none; } }
</style>
