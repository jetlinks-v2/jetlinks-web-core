<template>
  <div
    class="detail-workspace-skeleton"
    :class="{ 'detail-workspace-skeleton--embedded': embedded }"
    role="status"
    aria-busy="true"
    :aria-label="t('components.DetailWorkspace.loading')"
  >
    <div v-if="!embedded" class="detail-workspace-skeleton__header">
      <div class="detail-workspace-skeleton__identity">
        <span class="detail-workspace-skeleton__block detail-workspace-skeleton__avatar" />
        <div class="detail-workspace-skeleton__meta">
          <div class="detail-workspace-skeleton__row">
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__title" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__pill detail-workspace-skeleton__status" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__substat" />
          </div>
          <div class="detail-workspace-skeleton__row">
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__id" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__chip" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__chip detail-workspace-skeleton__chip--sm" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__chip detail-workspace-skeleton__chip--sm" />
          </div>
        </div>
      </div>
      <div class="detail-workspace-skeleton__actions">
        <span class="detail-workspace-skeleton__block detail-workspace-skeleton__pill detail-workspace-skeleton__btn" />
        <span class="detail-workspace-skeleton__block detail-workspace-skeleton__pill detail-workspace-skeleton__btn--sm" />
      </div>
    </div>

    <div v-if="!embedded && showTabs" class="detail-workspace-skeleton__tabs">
      <span
        v-for="index in normalizedTabCount"
        :key="index"
        class="detail-workspace-skeleton__block detail-workspace-skeleton__pill detail-workspace-skeleton__tab"
        :style="{ width: `${tabWidths[(index - 1) % tabWidths.length]}rem` }"
      />
    </div>

    <div class="detail-workspace-skeleton__body">
      <template v-if="bodyPreset === 'dashboard'">
        <div class="detail-workspace-skeleton__metrics">
          <div v-for="item in 3" :key="item" class="detail-workspace-skeleton__tile">
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__tile-label" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__tile-value" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__tile-foot" />
          </div>
        </div>
        <div class="detail-workspace-skeleton__kv-grid">
          <div v-for="item in 4" :key="item" class="detail-workspace-skeleton__kv">
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__kv-key" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__kv-val" />
          </div>
        </div>
        <div class="detail-workspace-skeleton__rows">
          <span v-for="row in 2" :key="row" class="detail-workspace-skeleton__block detail-workspace-skeleton__row-bar" />
        </div>
      </template>

      <template v-else-if="bodyPreset === 'table'">
        <div class="detail-workspace-skeleton__table-bar">
          <span class="detail-workspace-skeleton__block detail-workspace-skeleton__pill detail-workspace-skeleton__search" />
          <span class="detail-workspace-skeleton__block detail-workspace-skeleton__pill detail-workspace-skeleton__btn" />
        </div>
        <div class="detail-workspace-skeleton__rows">
          <span class="detail-workspace-skeleton__block detail-workspace-skeleton__table-head" />
          <span v-for="row in 5" :key="row" class="detail-workspace-skeleton__block detail-workspace-skeleton__row-bar" />
        </div>
      </template>

      <template v-else-if="bodyPreset === 'form'">
        <div class="detail-workspace-skeleton__form">
          <div class="detail-workspace-skeleton__kv-grid">
            <div v-for="item in 6" :key="item" class="detail-workspace-skeleton__kv">
              <span class="detail-workspace-skeleton__block detail-workspace-skeleton__kv-key" />
              <span class="detail-workspace-skeleton__block detail-workspace-skeleton__field" />
            </div>
          </div>
        </div>
      </template>

      <template v-else>
        <div class="detail-workspace-skeleton__split">
          <div class="detail-workspace-skeleton__split-main">
            <div class="detail-workspace-skeleton__section-head">
              <span class="detail-workspace-skeleton__block detail-workspace-skeleton__section-title" />
              <span class="detail-workspace-skeleton__block detail-workspace-skeleton__pill detail-workspace-skeleton__btn--sm" />
            </div>
            <div class="detail-workspace-skeleton__kv-grid">
              <div v-for="item in 4" :key="item" class="detail-workspace-skeleton__kv">
                <span class="detail-workspace-skeleton__block detail-workspace-skeleton__kv-key" />
                <span class="detail-workspace-skeleton__block detail-workspace-skeleton__kv-val" />
              </div>
            </div>
            <div class="detail-workspace-skeleton__kv-grid">
              <div v-for="item in 2" :key="item" class="detail-workspace-skeleton__kv">
                <span class="detail-workspace-skeleton__block detail-workspace-skeleton__kv-key" />
                <span class="detail-workspace-skeleton__block detail-workspace-skeleton__kv-val" />
              </div>
            </div>
          </div>
          <div class="detail-workspace-skeleton__split-aside">
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__aside-title" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__aside-line" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__aside-line detail-workspace-skeleton__aside-line--short" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__aside-title detail-workspace-skeleton__aside-gap" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__aside-line" />
            <span class="detail-workspace-skeleton__block detail-workspace-skeleton__aside-line detail-workspace-skeleton__aside-line--short" />
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

defineOptions({ name: 'DetailWorkspaceSkeleton' })

export type DetailSkeletonBodyPreset = 'dashboard' | 'split' | 'table' | 'form'

const props = withDefaults(defineProps<{
  bodyPreset?: DetailSkeletonBodyPreset
  tabCount?: number
  showTabs?: boolean
  embedded?: boolean
}>(), {
  bodyPreset: 'split',
  tabCount: 5,
  showTabs: true,
  embedded: false,
})

const { t } = useI18n()
const tabWidths = [3.5, 4.75, 4.25, 5.25, 4.5, 4]
const normalizedTabCount = computed(() => Math.max(1, Math.min(8, Math.round(props.tabCount))))
</script>

<style scoped lang="less" src="./detailSkeleton.less"></style>
