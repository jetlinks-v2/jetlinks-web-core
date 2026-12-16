<template>
  <Teleport to="body">
    <Transition name="wb2-ai-fade">
      <div
        v-if="open"
        class="wb2-ai-mask"
        @click="emit('close')"
      />
    </Transition>

    <Transition name="wb2-ai-slide">
      <aside
        v-if="open"
        class="wb2-ai-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="$t('projectWorkbench.ai.drawerTitle')"
      >
        <header class="wb2-ai-panel__hd">
          <span class="wb2-ai-panel__ic" aria-hidden="true">
            <AIcon type="ThunderboltOutlined" />
          </span>
          <span class="wb2-ai-panel__title">{{ $t('projectWorkbench.ai.drawerTitle') }}</span>
          <button
            type="button"
            class="wb2-ai-panel__close"
            :aria-label="$t('projectWorkbench.common.close')"
            :title="$t('projectWorkbench.common.close')"
            @click="emit('close')"
          >
            ×
          </button>
        </header>

        <div class="wb2-ai-panel__body">
          <component
            :is="aiComponent"
            v-if="aiComponent"
            :initial-prompt="initialPrompt"
          />
          <div v-else class="wb2-ai-panel__fallback">
            <CloudEmpty type="page" :description="$t('projectWorkbench.ai.unavailable')" />
          </div>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import CloudEmpty from '@jetlinks-web-core/components/CloudEmpty/index.vue'

defineOptions({ name: 'WorkbenchAiDrawer' })

defineProps<{
  open: boolean
  initialPrompt: string
  aiComponent?: Component
}>()

const emit = defineEmits<{
  close: []
}>()

const { t: $t } = useI18n()
</script>
