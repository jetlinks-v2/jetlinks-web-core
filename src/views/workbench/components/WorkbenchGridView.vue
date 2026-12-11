<template>
  <div v-if="!layout.cards.length" class="wb-empty-view">
    <b>{{ editing ? $t('projectWorkbench.empty.editingTitle') : $t('projectWorkbench.empty.viewTitle') }}</b>
    <button
      type="button"
      class="wb-pill is-primary"
      @click="editing ? emit('open-gallery') : emit('start-edit')"
    >
      <AIcon :type="editing ? 'PlusOutlined' : 'EditOutlined'" aria-hidden="true" />
      <span>{{ editing ? $t('projectWorkbench.edit.addCard') : $t('projectWorkbench.edit.customize') }}</span>
    </button>
  </div>

  <div v-else class="wb-grid" :class="{ 'is-editing': editing }">
    <section
      v-for="card in layout.cards"
      :key="card.k"
      class="wb-card"
      :class="{
        'is-dragging': draggingKey === card.k,
        'is-drop-before': dropTarget?.key === card.k && !dropTarget.after,
        'is-drop-after': dropTarget?.key === card.k && dropTarget.after,
      }"
      :draggable="editing"
      :aria-label="cardTitle(card.k)"
      :style="{
        gridRow: `${card.r + 1} / span ${card.h}`,
        gridColumn: `${card.c + 1} / span ${card.w}`,
      }"
      @dragstart="handleDragStart(card.k, $event)"
      @dragover="handleDragOver(card.k, $event)"
      @drop="handleDrop(card.k, $event)"
      @dragend="handleDragEnd"
    >
      <div v-if="editing" class="wb-card__edit-bar">
        <button
          type="button"
          class="wb-card__drag"
          :title="$t('projectWorkbench.edit.dragHint')"
          :aria-label="$t('projectWorkbench.edit.moveCardAria', { name: cardTitle(card.k) })"
          @keydown="handleMoveKey(card.k, $event)"
        >
          <AIcon type="HolderOutlined" />
        </button>
        <span class="wb-card__edit-name">{{ cardTitle(card.k) }}</span>

        <span
          v-if="cardSizes(card.k).length > 1"
          class="wb-card__size-group"
          role="group"
          :aria-label="$t('projectWorkbench.edit.sizeGroupAria', { name: cardTitle(card.k) })"
        >
          <button
            v-for="sz in cardSizes(card.k)"
            :key="sz"
            type="button"
            :aria-pressed="sz === card.z"
            @click="emit('resize-card', card.k, sz)"
          >
            {{ $t(`projectWorkbench.sizes.${sz}`) }}
          </button>
        </span>
        <span v-else class="wb-card__spacer" />

        <button
          type="button"
          class="wb-card__remove"
          :title="$t('projectWorkbench.edit.removeCard')"
          :aria-label="$t('projectWorkbench.edit.removeCardAria', { name: cardTitle(card.k) })"
          @click="emit('remove-card', card.k)"
        >
          −
        </button>
      </div>

      <div class="wb-card__body" :class="{ 'is-inert': editing }">
        <template v-if="card.k === 'kpi'">
          <div class="wb-card__hd">
            <span class="wb-card__title">
              <AIcon type="DashboardOutlined" class="wb-card__icon" aria-hidden="true" />
              <span>{{ cardTitle(card.k) }}</span>
            </span>
            <button type="button" class="wb-card__go" @click="goOverview">
              {{ $t('projectHeader.nav.overview') }} ›
            </button>
          </div>
          <component
            :is="kpiComponent"
            v-if="kpiComponent"
            mode="strip"
            :columns="card.w <= 2 ? 2 : 4"
            :max-items="4"
          />
          <div v-else class="wb-card-empty">
            <span>{{ $t('projectWorkbench.cards.overviewUnavailable') }}</span>
          </div>
        </template>

        <template v-else-if="card.k === 'apps'">
          <div class="wb-card__hd">
            <span class="wb-card__title">
              <AIcon type="AppstoreOutlined" class="wb-card__icon" aria-hidden="true" />
              <span>{{ cardTitle(card.k) }}</span>
              <span class="wb-card__count">{{ $t('projectWorkbench.apps.count', { count: apps.length }) }}</span>
            </span>
          </div>
          <WorkbenchAppsCard
            :density="resolveAppsDensity(card)"
            @toast="(text, undo) => emit('toast', text, undo)"
          />
        </template>

        <template v-else-if="card.k === 'quick'">
          <div class="wb-card__hd">
            <span class="wb-card__title">
              <AIcon type="LinkOutlined" class="wb-card__icon" aria-hidden="true" />
              <span>{{ cardTitle(card.k) }}</span>
            </span>
          </div>
          <WorkbenchQuickLinksCard :wide="card.w >= 2" />
        </template>

        <template v-else-if="overviewWidgetKey(card.k)">
          <component
            :is="overviewWidgetHost"
            v-if="overviewWidgetHost"
            :widget="overviewWidgetKey(card.k)"
          />
          <div v-else class="wb-card-empty">
            <span>{{ $t('projectWorkbench.cards.overviewUnavailable') }}</span>
          </div>
        </template>
      </div>
    </section>

    <div
      v-for="hole in layout.holes"
      :key="`hole-${hole[0]}-${hole[1]}`"
      class="wb-hole"
      aria-hidden="true"
      :style="{ gridRow: hole[0] + 1, gridColumn: hole[1] + 1 }"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import { useMenuAppStore } from '@jetlinks-web-core/store/menuApp'
import WorkbenchAppsCard from './WorkbenchAppsCard.vue'
import WorkbenchQuickLinksCard from './WorkbenchQuickLinksCard.vue'
import {
  resolveOverviewKpiComponent,
  resolveOverviewWidgetHostComponent,
  WORKBENCH_CARD_DEFINITIONS,
} from '../workbenchCards'
import { CARD_SIZE_ORDER } from '../workbenchPack'
import type {
  PackedWorkbenchCard,
  PackedWorkbenchLayout,
  WorkbenchCardSize,
} from '../types'

defineOptions({ name: 'WorkbenchGridView' })

const props = defineProps<{
  layout: PackedWorkbenchLayout
  editing: boolean
}>()

const emit = defineEmits<{
  'start-edit': []
  'open-gallery': []
  'resize-card': [key: string, size: WorkbenchCardSize]
  'remove-card': [key: string]
  'move-card': [key: string, delta: number]
  'reorder-card': [fromKey: string, toKey: string, after: boolean]
  toast: [text: string, undo?: () => void]
}>()

const { t: $t } = useI18n()
const router = useRouter()
const menuAppStore = useMenuAppStore()
const { apps } = storeToRefs(menuAppStore)

const registryRevision = ref(0)
const disposeRegistry = moduleRegistry.onChange(() => {
  registryRevision.value += 1
})
onUnmounted(disposeRegistry)

const kpiComponent = computed(() => {
  registryRevision.value
  return resolveOverviewKpiComponent()
})

const overviewWidgetHost = computed(() => {
  registryRevision.value
  return resolveOverviewWidgetHostComponent()
})

const draggingKey = ref<string | null>(null)
const dropTarget = ref<{ key: string; after: boolean } | null>(null)

const cardTitle = (key: string) => {
  const def = WORKBENCH_CARD_DEFINITIONS[key]
  return def ? $t(def.titleKey) : key
}

const cardSizes = (key: string): WorkbenchCardSize[] => {
  const def = WORKBENCH_CARD_DEFINITIONS[key]
  if (!def) return []
  return CARD_SIZE_ORDER.filter(sz => def.sizes.includes(sz))
}

const overviewWidgetKey = (key: string) => WORKBENCH_CARD_DEFINITIONS[key]?.overviewWidget

const resolveAppsDensity = (card: PackedWorkbenchCard): 'xl' | 'md' | 'sm' => {
  if (card.h === 1) return 'sm'
  if (card.w >= 4) return 'xl'
  return 'md'
}

const goOverview = () => {
  void router.push('/overview')
}

const handleDragStart = (key: string, event: DragEvent) => {
  if (!props.editing) return
  draggingKey.value = key
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', key)
  }
}

const handleDragOver = (key: string, event: DragEvent) => {
  if (!props.editing || !draggingKey.value) return
  event.preventDefault()
  if (key === draggingKey.value) {
    dropTarget.value = null
    return
  }
  const el = event.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  dropTarget.value = {
    key,
    after: event.clientX > rect.left + rect.width / 2,
  }
}

const handleDrop = (key: string, event: DragEvent) => {
  if (!props.editing || !draggingKey.value) return
  event.preventDefault()
  const from = draggingKey.value
  const after = dropTarget.value?.key === key ? dropTarget.value.after : false
  draggingKey.value = null
  dropTarget.value = null
  if (from !== key) {
    emit('reorder-card', from, key, after)
  }
}

const handleDragEnd = () => {
  draggingKey.value = null
  dropTarget.value = null
}

const handleMoveKey = (key: string, event: KeyboardEvent) => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault()
    emit('move-card', key, -1)
  } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault()
    emit('move-card', key, 1)
  }
}
</script>
