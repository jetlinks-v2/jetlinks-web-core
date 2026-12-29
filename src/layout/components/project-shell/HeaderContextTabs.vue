<template>
  <div ref="hostRef" class="header-context-tabs">
    <a-tooltip v-if="context.canGoBack" :title="context.backLabel || $t('projectShell.back')">
      <button
        type="button"
        class="header-context-tabs__back"
        :aria-label="context.backLabel || $t('projectShell.back')"
        @click="emit('back')"
      >
        <AIcon type="ArrowLeftOutlined" aria-hidden="true" />
      </button>
    </a-tooltip>

    <nav v-if="context.mode === 'breadcrumb' && context.breadcrumbs?.length" class="header-context-breadcrumb" aria-label="Breadcrumb">
      <ol>
        <li v-for="(item, index) in context.breadcrumbs" :key="item.key">
          <span v-if="index" class="header-context-breadcrumb__separator" aria-hidden="true">/</span>
          <span v-if="item.current" aria-current="page" :title="item.label">{{ item.label }}</span>
          <button v-else type="button" :title="item.label" @click="emit('select', item.tab)">
            {{ item.label }}
          </button>
        </li>
      </ol>
    </nav>

    <template v-else-if="context.mode === 'tabs' && context.tabs.length > 1">
      <div
        ref="measureRef"
        class="header-context-tabs__measure"
        aria-hidden="true"
      >
        <span
          v-for="tab in context.tabs"
          :key="tab.key"
          :data-tab-measure-key="tab.key"
          :class="{ 'is-active': tab.key === context.activeTabKey }"
          class="header-context-tabs__item"
        >
          <span class="header-context-tabs__label">{{ tab.label }}</span>
          <span v-if="tab.badgeText" class="header-context-tabs__badge">{{ tab.badgeText }}</span>
        </span>
      </div>

      <nav
        ref="capsuleRef"
        class="header-context-tabs__capsule"
        :class="{ 'has-thumb': thumbVisible }"
        :aria-label="context.areaLabel || $t('projectShell.topbarNavAriaLabel')"
      >
        <span
          class="header-context-tabs__thumb"
          :class="{ 'is-animated': thumbAnimated }"
          :style="thumbStyle"
          aria-hidden="true"
        />

        <button
          v-for="tab in visibleTabs"
          :key="tab.key"
          type="button"
          class="header-context-tabs__item"
          :class="{
            'is-active': tab.key === context.activeTabKey,
            'is-disabled': tab.disabled,
          }"
          :disabled="tab.disabled"
          :aria-current="tab.key === context.activeTabKey && !context.isDetail ? 'page' : undefined"
          :title="tab.label"
          @click="emit('select', tab)"
        >
          <span class="header-context-tabs__label">{{ tab.label }}</span>
          <span v-if="tab.badgeText" class="header-context-tabs__badge">{{ tab.badgeText }}</span>
        </button>

        <a-dropdown
          v-if="hasOverflow"
          v-model:open="moreOpen"
          placement="bottomRight"
          :trigger="['hover', 'click']"
          overlay-class-name="header-context-tabs-overflow-overlay"
        >
          <button
            type="button"
            class="header-context-tabs__more"
            :aria-label="$t('projectShell.moreTabs')"
            :aria-expanded="moreOpen"
            aria-haspopup="menu"
          >
            <span>{{ $t('projectShell.moreTabs') }}</span>
            <span class="header-context-tabs__more-count">{{ overflowTabs.length }}</span>
            <AIcon type="DownOutlined" class="header-context-tabs__more-caret" aria-hidden="true" />
          </button>
          <template #overlay>
            <a-menu class="header-context-tabs__overflow-menu" @click="moreOpen = false">
              <a-menu-item
                v-for="tab in overflowTabs"
                :key="tab.key"
                :disabled="tab.disabled"
                @click="emit('select', tab)"
              >
                <span class="header-context-tabs__overflow-item">
                  <span>{{ tab.label }}</span>
                  <span v-if="tab.badgeText" class="header-context-tabs__badge">{{ tab.badgeText }}</span>
                </span>
              </a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </nav>
    </template>

    <h1 v-else-if="context.title" class="header-context-tabs__title" :title="context.title">
      {{ context.title }}
    </h1>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import { useSlidingPillIndicator } from '../../hooks/useSlidingPillIndicator'
import { useHeaderContextTabs } from '../../hooks/useHeaderContextTabs'
import type { ProjectTopbarContext, ProjectTopbarTab } from '../../hooks/useProjectShellNavigation'

defineOptions({ name: 'HeaderContextTabs' })

const props = defineProps<{
  context: ProjectTopbarContext
}>()

const emit = defineEmits<{
  (event: 'select', tab: ProjectTopbarTab): void
  (event: 'back'): void
}>()

const { t: $t, locale } = useI18n()
const hostRef = ref<HTMLElement>()
const measureRef = ref<HTMLElement>()
const capsuleRef = ref<HTMLElement>()

const tabsRef = computed(() => props.context.mode === 'tabs' ? props.context.tabs : [])
const activeKeyRef = computed(() => props.context.activeTabKey)
const reserveWidth = computed(() => props.context.canGoBack ? 44 : 0)

const { visibleTabs, overflowTabs, hasOverflow, hostWidth, moreOpen } = useHeaderContextTabs(
  hostRef,
  measureRef,
  tabsRef,
  activeKeyRef,
  reserveWidth,
  { gap: 28, padding: 0, moreWidth: 84 },
)

const {
  visible: thumbVisible,
  animated: thumbAnimated,
  thumbStyle,
} = useSlidingPillIndicator(capsuleRef, {
  deps: () => [
    props.context.activeTabKey,
    visibleTabs.value.map(item => `${item.key}:${item.label}:${item.badgeText ?? ''}`).join('|'),
    locale.value,
    hostWidth.value,
  ],
})
</script>

<style scoped lang="less" src="./HeaderContextTabs.less"></style>
