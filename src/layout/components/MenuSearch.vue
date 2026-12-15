<template>
  <div
    ref="rootRef"
    class="menu-search"
    :class="[
      `menu-search--${variant}`,
      { 'is-collapsed': variant === 'sider' && collapsed },
    ]"
  >
    <a-tooltip
      v-if="variant === 'sider' && collapsed"
      :title="placeholderText"
      placement="right"
    >
      <button
        type="button"
        class="menu-search__rail-trigger"
        :aria-label="placeholderText"
        @click="emit('expand-and-focus')"
      >
        <AIcon type="SearchOutlined" aria-hidden="true" />
      </button>
    </a-tooltip>

    <template v-else>
      <a-input
        ref="inputRef"
        v-model:value="keyword"
        allow-clear
        class="menu-search__input"
        :placeholder="placeholderText"
        :aria-label="placeholderText"
        autocomplete="off"
        @focus="handleFocus"
        @blur="focused = false"
        @keydown.down.prevent="moveActive(1)"
        @keydown.up.prevent="moveActive(-1)"
        @keydown.enter.prevent="handleEnter"
        @keydown.esc="handleEscape"
        @compositionstart="composing = true"
        @compositionend="composing = false"
      >
        <template #prefix>
          <AIcon type="SearchOutlined" aria-hidden="true" />
        </template>
        <template v-if="variant === 'sider' && !focused && !keyword" #suffix>
          <kbd class="menu-search__kbd" aria-hidden="true">/</kbd>
        </template>
      </a-input>

      <div
        v-if="panelVisible"
        class="menu-search__panel"
        :class="{ 'menu-search__panel--sider': variant === 'sider' }"
        role="listbox"
      >
        <template v-if="keyword.trim()">
          <div v-if="groups.length" class="menu-search__list">
            <section v-for="group in groups" :key="group.key" class="menu-search__group">
              <div class="menu-search__group-title">{{ group.title }}</div>
              <button
                v-for="item in group.items"
                :key="item.key"
                type="button"
                role="option"
                class="menu-search__item"
                :class="{ 'is-highlighted': isItemActive(item.key) }"
                :aria-selected="isItemActive(item.key)"
                @mousedown.prevent
                @mouseenter="setHighlightByKey(item.key)"
                @click="handleSelect(item)"
              >
                <span v-if="variant === 'header'" class="menu-search__parent" :title="item.parentTitle">
                  {{ item.parentTitle }}
                </span>
                <span class="menu-search__target" :title="item.title">
                  <AIcon v-if="item.icon && variant === 'header'" class="menu-search__icon" :type="item.icon" />
                  <span class="menu-search__title"><template v-for="(segment, index) in highlightTitle(item.title)" :key="index"><em v-if="segment.match" class="menu-search__hit">{{ segment.text }}</em><template v-else>{{ segment.text }}</template></template></span>
                </span>
                <span v-if="variant === 'sider'" class="menu-search__path" :title="item.parentTitle">
                  {{ item.parentTitle }}
                </span>
              </button>
            </section>
          </div>
          <div v-else class="menu-search__empty">
            {{ $t('layout.menuSearch.empty') }}
          </div>
          <RegistryComponent
            pageCode="layout"
            code="menuSearch"
            :keyword="keyword"
            :composing="composing"
            @select="close"
          />
        </template>

        <template v-else-if="variant === 'sider' && recentItems.length">
          <div class="menu-search__list">
            <section class="menu-search__group">
              <div class="menu-search__group-title">{{ $t('projectShell.recentVisits') }}</div>
              <button
                v-for="item in recentItems"
                :key="item.key"
                type="button"
                role="option"
                class="menu-search__item"
                :class="{ 'is-highlighted': isItemActive(item.key) }"
                :aria-selected="isItemActive(item.key)"
                @mousedown.prevent
                @mouseenter="setHighlightByKey(item.key)"
                @click="handleSelect(item)"
              >
                <span class="menu-search__target" :title="item.title">
                  <span class="menu-search__title">{{ item.title }}</span>
                </span>
                <span class="menu-search__path" :title="item.parentTitle">
                  {{ item.parentTitle }}
                </span>
              </button>
            </section>
          </div>
        </template>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import RegistryComponent from '../../components/RegisterComponents'
import { useMenuSearch } from '../hooks/useMenuSearch'

defineOptions({ name: 'MenuSearch' })

const props = withDefaults(defineProps<{
  variant?: 'header' | 'sider'
  collapsed?: boolean
}>(), {
  variant: 'header',
  collapsed: false,
})

const emit = defineEmits<{
  (event: 'expand-and-focus'): void
  (event: 'select'): void
}>()

const { t: $t } = useI18n()
const composing = ref(false)
const focused = ref(false)
const inputRef = ref<{ focus?: () => void }>()

const {
  keyword,
  open,
  activeIndex,
  rootRef,
  groups,
  recentItems,
  flatNavigableItems,
  highlightTitle,
  close,
  handleSelect,
  moveActive,
  selectActive,
} = useMenuSearch({
  enableRecents: props.variant === 'sider',
  onSelect: () => emit('select'),
})

const placeholderText = computed(() => (
  props.variant === 'sider'
    ? $t('projectShell.searchPlaceholder')
    : $t('layout.menuSearch.placeholder')
))

const panelVisible = computed(() => (
  open.value && (!!keyword.value.trim() || (props.variant === 'sider' && recentItems.value.length > 0))
))

const isItemActive = (key: string) => (
  activeIndex.value >= 0 && flatNavigableItems.value[activeIndex.value]?.key === key
)

const setHighlightByKey = (key: string) => {
  const idx = flatNavigableItems.value.findIndex(item => item.key === key)
  if (idx >= 0) activeIndex.value = idx
}

const handleFocus = () => {
  focused.value = true
  if (keyword.value.trim() || (props.variant === 'sider' && recentItems.value.length > 0)) {
    open.value = true
    activeIndex.value = 0
  }
}

const handleEnter = () => {
  if (composing.value) return
  selectActive()
}

const handleEscape = () => {
  if (open.value) {
    close()
  } else if (keyword.value) {
    keyword.value = ''
  }
}

const focusInput = () => {
  inputRef.value?.focus?.()
}

const handleGlobalKeydown = (event: KeyboardEvent) => {
  if (props.variant !== 'sider' || event.isComposing || event.defaultPrevented) return

  const isCommandK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'
  const isSlash = event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey
  if (!isCommandK && !isSlash) return

  if (isSlash) {
    const target = event.target as HTMLElement | null
    const tag = target?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
  }

  event.preventDefault()
  if (props.collapsed) {
    emit('expand-and-focus')
    return
  }
  focusInput()
}

onMounted(() => {
  if (props.variant === 'sider') {
    window.addEventListener('keydown', handleGlobalKeydown)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
})

defineExpose({ focusInput })
</script>

<style scoped lang="less" src="./MenuSearch.less"></style>
