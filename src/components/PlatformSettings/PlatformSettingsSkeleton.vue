<template>
  <ContentPanel v-for="card in visibleCards" :key="card.group" :title="t(card.title)" class="platform-card">
    <p v-if="card.hint" class="platform-card__description">{{ t(card.hint) }}</p>
    <div :class="{ 'skeleton-appearance': card.group === 'appearance' }" aria-hidden="true">
      <div>
        <Skeleton
          v-for="field in settingsFieldGroups[card.group].filter(key => !hidden?.includes(key))"
          :key="field"
          class="skeleton-field"
          :data-field="field"
          :class="{ 'skeleton-field--map': card.group === 'map' }"
          :avatar="{ shape: 'square' }"
          :paragraph="{ rows: 1 }"
          active
        />
      </div>
      <div
        v-if="card.group === 'appearance'"
        class="skeleton-preview"
        :class="{ 'skeleton-preview--compact': hidden?.includes('background') }"
      />
    </div>
  </ContentPanel>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Skeleton } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import ContentPanel from '../ContentPanel/index.vue'
import { settingsFieldGroups } from './PlatformSettingsFields'

const props = defineProps<{ hidden?: readonly string[] }>()
const { t } = useI18n()
const cards = [
  { group: 'appearance', title: 'PlatformSettings.appearance', hint: 'PlatformSettings.appearanceHint' },
  { group: 'map', title: 'PlatformSettings.map', hint: 'PlatformSettings.mapHint' },
  { group: 'address', title: 'PlatformSettings.address', hint: null },
] as const
const visibleCards = computed(() => cards.filter(card => card.group !== 'address' || !props.hidden?.includes('base-path')))
</script>

<style scoped lang="less">
.skeleton-appearance {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: var(--space-4);
}

.skeleton-field {
  padding: var(--space-3) var(--space-2);
}

.skeleton-field :deep(.ant-skeleton-title) {
  margin: 0;
}

.skeleton-field :deep(.ant-skeleton-paragraph) {
  margin: var(--space-2) 0 0;
}

.skeleton-field[data-field="languages"] {
  min-height: 6rem;
}

.skeleton-field[data-field="background"] {
  min-height: 7rem;
}

.skeleton-field--map {
  padding: var(--space-4) 0;
}

.skeleton-preview {
  min-width: 0;
  align-self: start;
  width: 100%;
  padding: var(--space-4);
  border-radius: var(--panel-radius);
  background: var(--bg-sunken);
}

.skeleton-preview::before, .skeleton-preview::after {
  content: '';
  display: block;
}

.skeleton-preview::before {
  height: 4.5rem;
}

.skeleton-preview::after {
  aspect-ratio: 8 / 5;
  background: var(--bg-elev);
  border-radius: var(--r-4);
}

.skeleton-preview--compact::after {
  aspect-ratio: 12 / 5;
}

@media (max-width: 64rem) {
  .skeleton-appearance {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 48rem) {
  .skeleton-appearance .skeleton-field {
    min-height: 7rem;
  }

  .skeleton-appearance .skeleton-field[data-field="background"] {
    min-height: 10rem;
  }
}
</style>
