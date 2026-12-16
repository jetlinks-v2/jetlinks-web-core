<template>
  <div class="wb2-customize">
    <button
      type="button"
      class="wb2-link-btn wb2-customize__trigger"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <AIcon type="SettingOutlined" aria-hidden="true" />
      <span>{{ $t('projectWorkbench.customize.title') }}</span>
      <em v-if="hiddenCount > 0">
        {{ $t('projectWorkbench.customize.hiddenCount', { count: hiddenCount }) }}
      </em>
    </button>

    <WorkbenchCollapse :open="expanded">
      <div class="wb2-customize__wrap">
        <div class="wb2-customize__panel">
          <div v-for="block in blocks" :key="block.key" class="wb2-customize__row">
            <span>{{ $t(block.labelKey) }}</span>
            <a-switch
              size="small"
              :checked="!hiddenBlocks[block.key]"
              :aria-label="$t('projectWorkbench.customize.toggleAria', { name: $t(block.labelKey) })"
              @change="(checked) => emit('toggle', block.key, Boolean(checked))"
            />
          </div>
        </div>
      </div>
    </WorkbenchCollapse>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import WorkbenchCollapse from './WorkbenchCollapse.vue'
import { WORKBENCH_HIDEABLE_BLOCKS } from '../constants'
import type { WorkbenchHideableBlockKey } from '../types'

defineOptions({ name: 'WorkbenchCustomizePanel' })

const props = defineProps<{
  hiddenBlocks: Partial<Record<WorkbenchHideableBlockKey, boolean>>
}>()

const emit = defineEmits<{
  toggle: [key: WorkbenchHideableBlockKey, visible: boolean]
}>()

const { t: $t } = useI18n()
const expanded = ref(false)
const blocks = WORKBENCH_HIDEABLE_BLOCKS

const hiddenCount = computed(() => (
  blocks.filter(block => Boolean(props.hiddenBlocks[block.key])).length
))
</script>
