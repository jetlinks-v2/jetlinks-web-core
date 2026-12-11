<template>
  <header class="wb-hero">
    <div class="wb-hero__greeting">
      <h1>{{ greetingText }}</h1>
    </div>

    <div class="wb-hero__actions">
      <div
        ref="viewsBarRef"
        class="wb-views"
        :class="{ 'has-thumb': thumbVisible }"
        role="tablist"
        :aria-label="$t('projectWorkbench.views.ariaLabel')"
      >
        <span
          class="wb-views__thumb"
          :class="{ 'is-animated': thumbAnimated }"
          :style="thumbStyle"
          aria-hidden="true"
        />
        <button
          type="button"
          role="tab"
          class="wb-views__tab"
          :class="{ 'is-active': activeViewId === aiViewId }"
          :aria-selected="activeViewId === aiViewId"
          @click="emit('select-view', aiViewId)"
        >
          <span class="wb-views__ai-badge" aria-hidden="true">
            <AIcon type="ThunderboltFilled" />
          </span>
          <span>{{ $t('projectWorkbench.views.aiAssistant') }}</span>
        </button>

        <button
          v-for="view in views"
          :key="view.id"
          type="button"
          role="tab"
          class="wb-views__tab"
          :class="{ 'is-active': activeViewId === view.id }"
          :aria-selected="activeViewId === view.id"
          @click="emit('select-view', view.id)"
        >
          {{ view.name }}
        </button>

        <button
          type="button"
          class="wb-views__icon-btn"
          :aria-label="$t('projectWorkbench.views.newView')"
          :title="$t('projectWorkbench.views.newView')"
          @click="emit('create-view')"
        >
          <AIcon type="PlusOutlined" />
        </button>

        <a-dropdown v-if="views.length" placement="bottomRight" :trigger="['click']">
          <button
            type="button"
            class="wb-views__icon-btn"
            :aria-label="$t('projectWorkbench.views.settings')"
            :title="$t('projectWorkbench.views.settings')"
          >
            <AIcon type="DownOutlined" />
          </button>
          <template #overlay>
            <a-menu class="wb-home-menu" @click="handleHomeMenuClick">
              <div class="wb-home-menu__header">{{ $t('projectWorkbench.views.defaultOnOpen') }}</div>
              <a-menu-item key="__last">
                <span class="wb-home-menu__item">
                  <AIcon v-if="!homeViewId" type="CheckOutlined" class="wb-home-menu__check" />
                  <span v-else class="wb-home-menu__check-placeholder" />
                  <span>{{ $t('projectWorkbench.views.lastViewed') }}</span>
                </span>
              </a-menu-item>
              <a-menu-item :key="aiViewId">
                <span class="wb-home-menu__item">
                  <AIcon v-if="homeViewId === aiViewId" type="CheckOutlined" class="wb-home-menu__check" />
                  <span v-else class="wb-home-menu__check-placeholder" />
                  <span>{{ $t('projectWorkbench.views.aiAssistant') }}</span>
                </span>
              </a-menu-item>
              <a-menu-item v-for="view in views" :key="view.id">
                <span class="wb-home-menu__item">
                  <AIcon v-if="homeViewId === view.id" type="CheckOutlined" class="wb-home-menu__check" />
                  <span v-else class="wb-home-menu__check-placeholder" />
                  <span>{{ view.name }}</span>
                </span>
              </a-menu-item>
              <div class="wb-home-menu__footer">{{ $t('projectWorkbench.views.accountScopeHint') }}</div>
            </a-menu>
          </template>
        </a-dropdown>
      </div>

      <button
        v-if="!isAiView"
        type="button"
        class="wb-pill"
        @click="emit('start-edit')"
      >
        <AIcon type="EditOutlined" aria-hidden="true" />
        <span>{{ $t('projectWorkbench.edit.customize') }}</span>
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useNow } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { useSlidingPillIndicator } from '@jetlinks-web-core/layout/hooks/useSlidingPillIndicator'
import { AI_VIEW_ID } from '../useWorkbenchViews'
import type { WorkbenchViewConfig } from '../types'

defineOptions({ name: 'WorkbenchHeroBar' })

const props = defineProps<{
  views: WorkbenchViewConfig[]
  activeViewId: string
  homeViewId: string
  isAiView: boolean
}>()

const emit = defineEmits<{
  'select-view': [id: string]
  'create-view': []
  'set-home-view': [id: string]
  'start-edit': []
}>()

const { t: $t, locale } = useI18n()
const userStore = useUserStore()
const now = useNow({ interval: 60_000 })
const aiViewId = AI_VIEW_ID
const viewsBarRef = ref<HTMLElement>()

const {
  visible: thumbVisible,
  animated: thumbAnimated,
  thumbStyle,
} = useSlidingPillIndicator(viewsBarRef, {
  deps: () => [
    props.activeViewId,
    props.views.map(item => `${item.id}:${item.name}`).join('|'),
    locale.value,
  ],
})

// 与数据概览 useSaasWelcome 保持一致的 5 时段划分，并每分钟自动刷新。
const greetingText = computed(() => {
  const hour = now.value.getHours()
  const periodKey = hour >= 5 && hour < 9
    ? 'projectWorkbench.greeting.earlyMorning'
    : hour >= 9 && hour < 12
      ? 'projectWorkbench.greeting.morning'
      : hour >= 12 && hour < 14
        ? 'projectWorkbench.greeting.noon'
        : hour >= 14 && hour < 18
          ? 'projectWorkbench.greeting.afternoon'
          : 'projectWorkbench.greeting.evening'
  const userName = userStore.userInfo?.name || userStore.userInfo?.username || ''
  return userName
    ? $t('projectWorkbench.greeting.withName', { period: $t(periodKey), name: userName })
    : $t(periodKey)
})

const handleHomeMenuClick = ({ key }: { key: string | number }) => {
  const value = String(key)
  emit('set-home-view', value === '__last' ? '' : value)
}
</script>
