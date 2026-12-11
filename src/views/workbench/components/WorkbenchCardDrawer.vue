<template>
  <a-drawer
    :open="open"
    :width="440"
    :title="$t('projectWorkbench.gallery.title')"
    placement="right"
    class="wb-gallery-drawer"
    @close="emit('close')"
  >
    <div v-for="group in groupedCards" :key="group.key" class="wb-gallery__section">
      <div class="wb-gallery__group">{{ $t(`projectWorkbench.gallery.groups.${group.key}`) }}</div>
      <div v-for="card in group.items" :key="card.key" class="wb-gallery__item">
        <span class="wb-gallery__icon" aria-hidden="true">
          <AIcon :type="card.icon" />
        </span>
        <div class="wb-gallery__meta">
          <b>{{ $t(card.titleKey) }}</b>
          <p>{{ $t(card.descKey) }}</p>
          <em>
            {{ $t('projectWorkbench.gallery.sizesLabel') }}：{{
              card.sizes.map(sz => $t(`projectWorkbench.sizes.${sz}`)).join(' · ')
            }}
          </em>
        </div>
        <button
          v-if="existingKeys.has(card.key)"
          type="button"
          class="wb-pill wb-pill--sm"
          disabled
        >
          {{ $t('projectWorkbench.gallery.added') }}
        </button>
        <button
          v-else
          type="button"
          class="wb-pill wb-pill--sm is-primary"
          @click="emit('add-card', card.key)"
        >
          {{ $t('projectWorkbench.gallery.add') }}
        </button>
      </div>
    </div>
  </a-drawer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import {
  WORKBENCH_CARD_DEFINITIONS,
  WORKBENCH_CARD_GROUPS,
} from '../workbenchCards'
import type { WorkbenchCardItem } from '../types'

defineOptions({ name: 'WorkbenchCardDrawer' })

const props = defineProps<{
  open: boolean
  draftCards: WorkbenchCardItem[]
}>()

const emit = defineEmits<{
  close: []
  'add-card': [key: string]
}>()

const { t: $t } = useI18n()

const existingKeys = computed(() => new Set(props.draftCards.map(item => item.k)))

const groupedCards = computed(() => (
  WORKBENCH_CARD_GROUPS.map(groupKey => ({
    key: groupKey,
    items: Object.values(WORKBENCH_CARD_DEFINITIONS).filter(def => def.group === groupKey),
  })).filter(group => group.items.length > 0)
))
</script>
