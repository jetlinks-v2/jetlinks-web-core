<template>
  <div class="wb-apps" :class="`wb-apps--${density}`">
    <div
      v-if="showTabs"
      class="wb-apps__tabs"
      role="tablist"
      :aria-label="$t('projectHeader.appLauncher.filterByTag')"
    >
      <button
        type="button"
        role="tab"
        class="wb-apps__tab"
        :class="{ 'is-active': activeTag === 'fav' }"
        :aria-selected="activeTag === 'fav'"
        @click="activeTag = 'fav'"
      >
        <AIcon type="StarFilled" class="wb-apps__tab-star" aria-hidden="true" />
        <span>{{ $t('projectHeader.appLauncher.favorites') }}</span>
        <em>{{ favCount }}</em>
      </button>

      <button
        type="button"
        role="tab"
        class="wb-apps__tab"
        :class="{ 'is-active': activeTag === 'all' }"
        :aria-selected="activeTag === 'all'"
        @click="activeTag = 'all'"
      >
        <span>{{ $t('projectHeader.appLauncher.all') }}</span>
        <em>{{ apps.length }}</em>
      </button>

      <button
        v-for="cat in categories"
        :key="cat.key"
        type="button"
        role="tab"
        class="wb-apps__tab"
        :class="{ 'is-active': activeTag === cat.key }"
        :aria-selected="activeTag === cat.key"
        @click="activeTag = cat.key"
      >
        <span>{{ cat.name }}</span>
        <em>{{ cat.count }}</em>
      </button>

      <button
        v-for="tag in customTags"
        :key="tag.id"
        type="button"
        role="tab"
        class="wb-apps__tab"
        :class="{ 'is-active': activeTag === `my:${tag.id}` }"
        :aria-selected="activeTag === `my:${tag.id}`"
        @click="activeTag = `my:${tag.id}`"
      >
        <span>{{ tag.name }}</span>
        <em>{{ countValidApps(tag.appCodes) }}</em>
      </button>
    </div>

    <div v-if="displayedApps.length" class="wb-apps__grid">
      <div
        v-for="app in displayedApps"
        :key="app.code"
        class="wb-apps__cell"
        :class="{ 'is-menu-open': openMenuAppCode === app.code }"
      >
        <button
          type="button"
          class="wb-apps__tile"
          :title="buildTooltip(app)"
          @click="handleOpenApp(app)"
        >
          <AppIconBadge :app="app" :size="iconSize" />
          <span class="wb-apps__name">{{ app.name }}</span>
        </button>

        <button
          v-if="showStar"
          type="button"
          class="wb-apps__star"
          :class="{ 'is-fav': menuAppStore.isFavorite(app.code) }"
          :aria-pressed="menuAppStore.isFavorite(app.code)"
          :title="menuAppStore.isFavorite(app.code) ? $t('projectHeader.appLauncher.unfavorite') : $t('projectHeader.appLauncher.favorite')"
          @click.stop="handleToggleFav(app)"
        >
          <AIcon :type="menuAppStore.isFavorite(app.code) ? 'StarFilled' : 'StarOutlined'" />
        </button>

        <a-dropdown
          v-if="showMoreMenu"
          placement="bottomRight"
          :trigger="['click']"
          @openChange="(open: boolean) => handleMenuOpenChange(app.code, open)"
        >
          <button
            type="button"
            class="wb-apps__more"
            :aria-label="$t('projectWorkbench.apps.moreActions', { name: app.name })"
            :title="$t('projectWorkbench.apps.moreTitle')"
            @click.stop
          >
            <AIcon type="EllipsisOutlined" />
          </button>
          <template #overlay>
            <a-menu class="wb-app-menu" @click="({ key }) => handleMoreAction(String(key), app)">
              <a-menu-item key="new-tab">
                <span class="wb-app-menu__row">
                  <AIcon type="ExportOutlined" />
                  <span>{{ $t('projectWorkbench.apps.openNewTab') }}</span>
                </span>
              </a-menu-item>
              <a-menu-item key="copy-link">
                <span class="wb-app-menu__row">
                  <AIcon type="CopyOutlined" />
                  <span>{{ $t('projectWorkbench.apps.copyLink') }}</span>
                </span>
              </a-menu-item>
              <div v-if="menuAppStore.getAppAccessUrl(app.code)" class="wb-app-menu__url" :title="menuAppStore.getAppAccessUrl(app.code)">
                {{ menuAppStore.getAppAccessUrl(app.code) }}
              </div>
            </a-menu>
          </template>
        </a-dropdown>
      </div>
    </div>

    <div v-else class="wb-apps__empty">
      <p>{{ activeTag === 'fav' ? $t('projectHeader.appLauncher.emptyFavorites') : $t('projectHeader.appLauncher.emptyCategory') }}</p>
      <span v-if="activeTag === 'fav'">{{ $t('projectHeader.appLauncher.emptyFavoritesHint') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import { useMenuAppStore } from '@jetlinks-web-core/store/menuApp'
import type { MenuAppItem } from '@jetlinks-web-core/utils/menuApp'
import AppIconBadge from '@jetlinks-web-core/layout/components/AppIconBadge.vue'

defineOptions({ name: 'WorkbenchAppsCard' })

const props = withDefaults(defineProps<{
  density?: 'xl' | 'md' | 'sm' | 'mini'
}>(), {
  density: 'xl',
})

const emit = defineEmits<{
  toast: [text: string, undo?: () => void]
}>()

const { t: $t } = useI18n()
const menuAppStore = useMenuAppStore()
const { apps, categories, favorites, customTags } = storeToRefs(menuAppStore)

const activeTag = ref<string>(favorites.value.length ? 'fav' : 'all')
const openMenuAppCode = ref<string>('')

const handleMenuOpenChange = (code: string, open: boolean) => {
  if (open) openMenuAppCode.value = code
  else if (openMenuAppCode.value === code) openMenuAppCode.value = ''
}

watch([categories, customTags, favorites], () => {
  if (activeTag.value === 'fav' && !favorites.value.length) {
    activeTag.value = 'all'
    return
  }
  if (activeTag.value.startsWith('cat:') && !categories.value.some(c => c.key === activeTag.value)) {
    activeTag.value = 'all'
  }
  if (activeTag.value.startsWith('my:') && !customTags.value.some(t => `my:${t.id}` === activeTag.value)) {
    activeTag.value = 'all'
  }
})

const showTabs = computed(() => props.density !== 'sm')
const showStar = computed(() => true)
const showMoreMenu = computed(() => true)

const iconSize = computed(() => (props.density === 'mini' ? 48 : 64))

const favCount = computed(() => apps.value.filter(app => favorites.value.includes(app.code)).length)

const displayedApps = computed(() => (
  props.density === 'sm'
    ? menuAppStore.filterApps('all', '')
    : menuAppStore.filterApps(activeTag.value, '')
))

const countValidApps = (codes: string[]) => (
  codes.filter(code => apps.value.some(app => app.code === code)).length
)

const buildTooltip = (app: MenuAppItem) => {
  const tags = menuAppStore.getAppTagLabels(app)
  const lines = [app.describe ? `${app.name}：${app.describe}` : app.name]
  if (tags.length) lines.push(`${$t('projectHeader.appLauncher.tagsLabel')}：${tags.join('、')}`)
  return lines.join('\n')
}

const handleOpenApp = (app: MenuAppItem) => {
  void menuAppStore.enterApp(app.code)
}

const handleToggleFav = (app: MenuAppItem) => {
  const nowFav = menuAppStore.toggleFavorite(app.code)
  emit(
    'toast',
    nowFav
      ? $t('projectWorkbench.toast.favorited', { name: app.name })
      : $t('projectWorkbench.toast.unfavorited', { name: app.name }),
    () => menuAppStore.setFavorite(app.code, !nowFav),
  )
}

const handleMoreAction = async (action: string, app: MenuAppItem) => {
  if (action === 'new-tab') {
    menuAppStore.openAppInNewTab(app.code)
    return
  }
  if (action === 'copy-link') {
    const ok = await menuAppStore.copyAppLink(app.code)
    emit(
      'toast',
      ok
        ? $t('projectWorkbench.toast.linkCopied', { name: app.name })
        : $t('projectWorkbench.toast.linkCopyFailed'),
    )
  }
}
</script>
