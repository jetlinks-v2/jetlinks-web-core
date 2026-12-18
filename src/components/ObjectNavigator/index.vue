<script setup lang="ts">
import { computed, watch } from 'vue'
import { InputSearch } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { watchDebounced } from '@vueuse/core'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { useObjectNavigator } from './useObjectNavigator'
import ObjectNavigatorContent from './ObjectNavigatorContent.vue'
import type { CapabilityContext } from '../../data-capability/types'
import type { ObjectReference } from '../../object-capability/types'
import type { ObjectNavigatorResolution, ObjectNavigatorSource } from './types'
const props = defineProps<{ type: string; value?: ObjectReference; source?: ObjectNavigatorSource; context?: CapabilityContext }>()
const emit = defineEmits<{ select: [value: ObjectReference]; resolve: [value: ObjectNavigatorResolution] }>()
const { t } = useI18n(), presentations = useObjectPresentationRegistry()
const source = computed(() => props.source ?? presentations.value.get(props.type)?.directory)
const state = useObjectNavigator(() => ({ ...props, source: source.value }))
watch(state.resolution, value => emit('resolve', value), { immediate: true })
watchDebounced(state.keyword, () => { void state.search() }, { debounce: 250 })
</script>
<template>
  <section class="object-navigator">
    <div class="object-navigator__search"><InputSearch v-model:value="state.keyword.value" :placeholder="t('ObjectNavigator.search')" :aria-label="t('ObjectNavigator.search')" allow-clear /><slot name="actions" /></div>
    <slot name="after-search" />
    <ObjectNavigatorContent :state="state" :type="type" :value="value" @select="emit('select', $event)"><template v-if="$slots.row" #row="scope"><slot name="row" v-bind="scope" /></template></ObjectNavigatorContent>
  </section>
</template>
<style scoped>
.object-navigator { display:flex; flex-direction:column; gap:var(--space-2,8px); height:100%; min-width:0; min-height:0; }
.object-navigator__search { display:flex; align-items:center; gap:var(--space-2,8px); }
.object-navigator__search > :first-child { flex:1; min-width:0; }
</style>
