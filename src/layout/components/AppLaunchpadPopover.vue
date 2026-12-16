<template>
  <div
    class="app-launchpad"
    role="dialog"
    :aria-label="$t('projectHeader.appLauncher.ariaLabel')"
    @keydown.esc.stop="emit('close')"
  >
    <div class="app-launchpad__head">
      <button
        type="button"
        class="app-launchpad__home"
        :class="{ 'is-active': isWorkbench }"
        @click="goWorkbench"
      >
        <span class="app-launchpad__home-icon" aria-hidden="true">
          <AIcon type="AppstoreOutlined" />
        </span>
        <span>{{ $t('projectHeader.nav.workbench') }}</span>
      </button>

      <label class="app-launchpad__search">
        <AIcon type="SearchOutlined" class="app-launchpad__search-icon" aria-hidden="true" />
        <input
          ref="searchInputRef"
          v-model="keyword"
          type="search"
          :placeholder="$t('projectHeader.appLauncher.searchPlaceholder')"
          :aria-label="$t('projectHeader.appLauncher.searchPlaceholder')"
          @keydown.enter.prevent="openFirstVisibleApp"
        />
      </label>
    </div>

    <div class="app-launchpad__tags" role="tablist" :aria-label="$t('projectHeader.appLauncher.filterByTag')">
      <button
        type="button"
        role="tab"
        class="app-launchpad__tag"
        :class="{ 'is-active': activeTag === 'fav' }"
        :aria-selected="activeTag === 'fav'"
        @click="selectTag('fav')"
      >
        <AIcon type="StarFilled" class="app-launchpad__tag-star" aria-hidden="true" />
        <span>{{ $t('projectHeader.appLauncher.favorites') }}</span>
        <em>{{ favCount }}</em>
      </button>

      <button
        type="button"
        role="tab"
        class="app-launchpad__tag"
        :class="{ 'is-active': activeTag === 'all' }"
        :aria-selected="activeTag === 'all'"
        @click="selectTag('all')"
      >
        <span>{{ $t('projectHeader.appLauncher.all') }}</span>
        <em>{{ apps.length }}</em>
      </button>

      <button
        v-for="cat in categories"
        :key="cat.key"
        type="button"
        role="tab"
        class="app-launchpad__tag"
        :class="{ 'is-active': activeTag === cat.key }"
        :aria-selected="activeTag === cat.key"
        @click="selectTag(cat.key)"
      >
        <span>{{ cat.name }}</span>
        <em>{{ cat.count }}</em>
      </button>

      <button
        v-for="tag in customTags"
        :key="tag.id"
        type="button"
        role="tab"
        class="app-launchpad__tag"
        :class="{ 'is-active': activeTag === `my:${tag.id}` }"
        :aria-selected="activeTag === `my:${tag.id}`"
        @click="selectTag(`my:${tag.id}`)"
      >
        <span>{{ tag.name }}</span>
        <em>{{ countValidApps(tag.appCodes) }}</em>
      </button>

      <template v-if="creatingTag">
        <label class="app-launchpad__tag app-launchpad__tag--input">
          <input
            ref="newTagInputRef"
            v-model="newTagName"
            maxlength="12"
            :placeholder="$t('projectHeader.appLauncher.newTagPlaceholder')"
            :aria-label="$t('projectHeader.appLauncher.newTagPlaceholder')"
            @input="tagError = ''"
            @keydown.enter.prevent.stop="submitNewTag"
            @keydown.esc.prevent.stop="cancelNewTag"
            @blur="handleNewTagBlur"
          />
        </label>
        <span v-if="tagError" class="app-launchpad__error">{{ tagError }}</span>
      </template>
      <button
        v-else
        type="button"
        class="app-launchpad__tag app-launchpad__tag--add"
        :aria-label="$t('projectHeader.appLauncher.newTag')"
        :title="$t('projectHeader.appLauncher.newTag')"
        @click="startCreateTag"
      >
        <AIcon type="PlusOutlined" />
      </button>
    </div>

    <div v-if="undoDeletedTag" class="app-launchpad__bar">
      <span>{{ $t('projectHeader.appLauncher.tagDeleted', { name: undoDeletedTag.name }) }}</span>
      <span class="app-launchpad__spacer" />
      <button type="button" @click="handleUndoDeleteTag">{{ $t('projectHeader.appLauncher.undo') }}</button>
    </div>
    <div v-else-if="selectedCustomTag" class="app-launchpad__bar">
      <template v-if="renamingTagId === selectedCustomTag.id">
        <input
          ref="renameInputRef"
          v-model="renameValue"
          maxlength="12"
          :aria-label="$t('projectHeader.appLauncher.tagName')"
          @input="tagError = ''"
          @keydown.enter.prevent.stop="submitRenameTag"
          @keydown.esc.prevent.stop="cancelRenameTag"
        />
        <span v-if="tagError" class="app-launchpad__error">{{ tagError }}</span>
        <span class="app-launchpad__spacer" />
        <button type="button" @click="cancelRenameTag">{{ $t('projectHeader.appLauncher.cancel') }}</button>
        <button type="button" class="is-primary" @click="submitRenameTag">{{ $t('projectHeader.appLauncher.save') }}</button>
      </template>
      <template v-else-if="pickingTagId === selectedCustomTag.id">
        <b>{{ selectedCustomTag.name }}</b>
        <span>{{ $t('projectHeader.appLauncher.selectedCount', { count: countValidApps(selectedCustomTag.appCodes) }) }}</span>
        <span class="app-launchpad__spacer" />
        <button type="button" class="is-primary" @click="pickingTagId = ''">{{ $t('projectHeader.appLauncher.done') }}</button>
      </template>
      <template v-else>
        <b>{{ selectedCustomTag.name }}</b>
        <span>{{ $t('projectHeader.appLauncher.appCount', { count: countValidApps(selectedCustomTag.appCodes) }) }}</span>
        <span class="app-launchpad__spacer" />
        <button type="button" @click="pickingTagId = selectedCustomTag.id">{{ $t('projectHeader.appLauncher.pickApps') }}</button>
        <button type="button" @click="startRenameTag(selectedCustomTag)">{{ $t('projectHeader.appLauncher.rename') }}</button>
        <button type="button" @click="handleDeleteTag(selectedCustomTag)">{{ $t('projectHeader.appLauncher.delete') }}</button>
      </template>
    </div>

    <div class="app-launchpad__body">
      <div v-if="displayedApps.length" class="app-launchpad__grid">
        <div
          v-for="app in displayedApps"
          :key="app.code"
          class="app-launchpad__tile"
          :class="{
            'is-current': !isPicking && activeApp?.code === app.code,
            'is-picked': isPicking && isAppInSelectedTag(app.code),
          }"
        >
          <span v-if="!isPicking && activeApp?.code === app.code" class="app-launchpad__current">
            {{ $t('projectHeader.appLauncher.current') }}
          </span>
          <button
            type="button"
            class="app-launchpad__tile-btn"
            :title="buildAppTooltip(app)"
            :aria-pressed="isPicking ? isAppInSelectedTag(app.code) : undefined"
            @click="handleTileClick(app)"
          >
            <AppIconBadge :app="app" :size="46" />
            <span class="app-launchpad__tile-name">{{ app.name }}</span>
          </button>

          <span v-if="isPicking" class="app-launchpad__pick-check" aria-hidden="true">
            <AIcon type="CheckOutlined" />
          </span>
          <button
            v-else
            type="button"
            class="app-launchpad__star"
            :class="{ 'is-fav': menuAppStore.isFavorite(app.code) }"
            :aria-pressed="menuAppStore.isFavorite(app.code)"
            :title="menuAppStore.isFavorite(app.code) ? $t('projectHeader.appLauncher.unfavorite') : $t('projectHeader.appLauncher.favorite')"
            @click.stop="menuAppStore.toggleFavorite(app.code)"
          >
            <AIcon :type="menuAppStore.isFavorite(app.code) ? 'StarFilled' : 'StarOutlined'" />
          </button>
        </div>
      </div>

      <div v-else class="app-launchpad__empty">
        <p>{{ emptyMessage }}</p>
        <span v-if="emptySubMessage">{{ emptySubMessage }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import { useAppLaunchpad } from '../hooks/useAppLaunchpad'
import AppIconBadge from './AppIconBadge.vue'

defineOptions({ name: 'AppLaunchpadPopover' })

const emit = defineEmits<{ close: [] }>()

const { t: $t } = useI18n()
const searchInputRef = ref<HTMLInputElement>()
const newTagInputRef = ref<HTMLInputElement>()
const renameInputRef = ref<HTMLInputElement>()

const {
  apps,
  categories,
  activeApp,
  customTags,
  keyword,
  activeTag,
  creatingTag,
  newTagName,
  renamingTagId,
  renameValue,
  pickingTagId,
  tagError,
  undoDeletedTag,
  isWorkbench,
  favCount,
  selectedCustomTag,
  isPicking,
  displayedApps,
  emptyMessage,
  emptySubMessage,
  menuAppStore,
  countValidApps,
  isAppInSelectedTag,
  buildAppTooltip,
  selectTag,
  startCreateTag,
  cancelNewTag,
  submitNewTag,
  handleNewTagBlur,
  startRenameTag,
  cancelRenameTag,
  submitRenameTag,
  handleDeleteTag,
  handleUndoDeleteTag,
  handleTileClick,
  openFirstVisibleApp,
  goWorkbench,
} = useAppLaunchpad({
  newTagInputRef,
  renameInputRef,
  onClose: () => emit('close'),
})

onMounted(() => {
  void nextTick(() => searchInputRef.value?.focus())
})
</script>

<style scoped lang="less" src="./AppLaunchpadPopover.less"></style>
