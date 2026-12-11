<template>
  <main class="wb-page">
    <Transition name="wb-bar-swap" mode="out-in">
      <WorkbenchEditBar
        v-if="editing"
        key="edit"
        v-model:draft-name="draftName"
        :is-default-view="false"
        :can-delete-view="!freshView"
        @open-gallery="galleryOpen = true"
        @delete-view="deleteCurrentEditView"
        @cancel="cancelEdit"
        @save="saveEdit"
      />

      <WorkbenchHeroBar
        v-else
        key="hero"
        :views="views"
        :active-view-id="activeViewId"
        :home-view-id="homeViewId"
        :is-ai-view="isAiView"
        @select-view="selectView"
        @create-view="createView"
        @set-home-view="setHomeView"
        @start-edit="startEdit"
      />
    </Transition>

    <Transition :name="viewTransitionName" mode="out-in">
      <WorkbenchAiView
        v-if="isAiView"
        :key="activeViewId"
        :side-collapsed="aiSideCollapsed"
        @toggle-side="toggleAiSide"
        @toast="showToast"
      />

      <WorkbenchGridView
        v-else
        :key="activeViewId"
        :layout="packedLayout"
        :editing="editing"
        @start-edit="startEdit"
        @open-gallery="galleryOpen = true"
        @resize-card="resizeCard"
        @remove-card="removeCard"
        @move-card="moveCardByOffset"
        @reorder-card="reorderCard"
        @toast="showToast"
      />
    </Transition>

    <WorkbenchCardDrawer
      :open="galleryOpen"
      :draft-cards="draftCards"
      @close="galleryOpen = false"
      @add-card="addCard"
    />

    <Transition name="wb-toast-fade">
      <div v-if="toast" class="wb-toast" role="status">
        <span>{{ toast.text }}</span>
        <button
          v-if="toast.undo"
          type="button"
          class="wb-toast__undo"
          @click="triggerUndo"
        >
          {{ $t('projectHeader.appLauncher.undo') }}
        </button>
      </div>
    </Transition>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import WorkbenchAiView from './components/WorkbenchAiView.vue'
import WorkbenchCardDrawer from './components/WorkbenchCardDrawer.vue'
import WorkbenchEditBar from './components/WorkbenchEditBar.vue'
import WorkbenchGridView from './components/WorkbenchGridView.vue'
import WorkbenchHeroBar from './components/WorkbenchHeroBar.vue'
import { AI_VIEW_ID, useWorkbenchViews } from './useWorkbenchViews'

defineOptions({ name: 'ProjectWorkbenchPage' })

const { t: $t } = useI18n()

const {
  views,
  activeViewId,
  homeViewId,
  aiSideCollapsed,
  isAiView,
  editing,
  draftName,
  draftCards,
  freshView,
  galleryOpen,
  packedLayout,
  toast,
  showToast,
  triggerUndo,
  selectView,
  setHomeView,
  toggleAiSide,
  startEdit,
  createView,
  cancelEdit,
  saveEdit,
  deleteCurrentEditView,
  addCard,
  removeCard,
  resizeCard,
  moveCardByOffset,
  reorderCard,
} = useWorkbenchViews()

// 按视图标签栏从左到右的顺序决定切换方向，保证空间直觉一致。
const viewTransitionName = ref<'wb-view-forward' | 'wb-view-backward'>('wb-view-forward')
const activeViewOrder = computed(() => {
  if (activeViewId.value === AI_VIEW_ID) return 0
  const idx = views.value.findIndex(item => item.id === activeViewId.value)
  return idx >= 0 ? idx + 1 : 1
})

watch(activeViewOrder, (next, prev) => {
  if (prev === undefined || next === prev) return
  viewTransitionName.value = next > prev ? 'wb-view-forward' : 'wb-view-backward'
})

const handleEscape = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  if (galleryOpen.value) {
    galleryOpen.value = false
  } else if (editing.value) {
    cancelEdit()
  }
}

onMounted(() => window.addEventListener('keydown', handleEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', handleEscape))
</script>

<style lang="less" src="./workbench.less"></style>
