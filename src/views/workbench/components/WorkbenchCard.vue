<template>
  <section :id="header.anchorId" class="wb2-card">
    <header class="wb2-card__hd">
      <span class="wb2-card__icon" aria-hidden="true">
        <AIcon :type="header.icon" />
      </span>

      <button
        v-if="header.clickable"
        type="button"
        class="wb2-card__title-link"
        @click="emit('title-click')"
      >
        <span>{{ header.title }}</span>
        <span class="wb2-card__chev" aria-hidden="true">›</span>
      </button>
      <span v-else class="wb2-card__title">{{ header.title }}</span>

      <span v-if="header.count !== undefined && header.count > 0" class="wb2-card__count">
        {{ formatCount(header.count) }}
      </span>

      <div class="wb2-card__right">
        <slot name="extra" />
        <a-tooltip v-if="header.hideable" :title="header.hideLabel">
          <button
            type="button"
            class="wb2-icon-btn"
            :aria-label="header.hideLabel"
            @click="emit('hide')"
          >
            <AIcon type="EyeInvisibleOutlined" />
          </button>
        </a-tooltip>
      </div>
    </header>

    <div class="wb2-card__body">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { AIcon } from '@jetlinks-web/components'

export interface WorkbenchCardHeaderConfig {
  icon: string
  title: string
  count?: number
  clickable?: boolean
  hideable?: boolean
  hideLabel?: string
  anchorId?: string
}

defineOptions({ name: 'WorkbenchCard' })

defineProps<{
  header: WorkbenchCardHeaderConfig
}>()

const emit = defineEmits<{
  'title-click': []
  hide: []
}>()

const formatCount = (value: number): string => Math.round(value).toLocaleString('en-US')
</script>
