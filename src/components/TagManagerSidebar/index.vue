<template>
  <a-card class="tag-manager-sidebar" :bordered="false">
    <template #title>
      <div class="tag-manager-sidebar__title">
        <span>{{ mergedTexts.tags }}</span>
      </div>
    </template>
    <template #extra>
      <div class="tag-manager-sidebar__header-actions">
        <div
          v-if="selectedTagItems.length"
          class="tag-manager-sidebar__selected-summary"
        >
          <a-tooltip :title="selectedTagTooltip">
            <button type="button" class="tag-manager-sidebar__selected-trigger">
              <span>{{ mergedTexts.selectedTags }}</span>
              <span class="tag-manager-sidebar__selected-trigger-count">
                {{ selectedTagItems.length }}
              </span>
            </button>
          </a-tooltip>
          <a-button type="link" size="small" @click="clearSelectedTagIds">
            {{ mergedTexts.clearSelectedTags }}
          </a-button>
        </div>

        <template v-if="!editing">
          <j-permission-button
            v-if="permission"
            :hasPermission="updatePermission"
            size="small"
            @click="enterEditMode"
          >
            <AIcon type="EditOutlined" />
            {{ mergedTexts.edit }}
          </j-permission-button>
          <a-button v-else size="small" @click="enterEditMode">
            <AIcon type="EditOutlined" />
            {{ mergedTexts.edit }}
          </a-button>
        </template>
        <a-button v-else size="small" @click="exitEditMode">
          <AIcon type="CheckOutlined" />
          {{ mergedTexts.finishEdit }}
        </a-button>
      </div>
    </template>

    <a-spin :spinning="loading || sorting">
      <div v-if="categoryGroups.length" class="tag-manager-sidebar__group-list">
        <section
          v-for="group in categoryGroups"
          :key="group.id"
          class="tag-manager-sidebar__group"
          :class="{
            'tag-manager-sidebar__group--dragging': draggingCategoryId === group.id,
            'tag-manager-sidebar__group--drag-over': dragOverCategoryId === group.id,
          }"
          @dragover.prevent="handleCategoryDragOver(group.id)"
          @dragleave="handleCategoryDragLeave(group.id)"
          @drop.prevent="handleCategoryDrop(group.id)"
        >
          <div class="tag-manager-sidebar__group-header">
            <div class="tag-manager-sidebar__group-title">
              <IconValueView
                class="tag-manager-sidebar__group-icon"
                :value="group.icon"
                :size="20"
                :border-radius="6"
                :fallback-text="group.name"
              />
              <span
                v-if="editing"
                class="tag-manager-sidebar__drag-handle"
                :title="mergedTexts.dragSort"
                draggable="true"
                @dragstart.stop="handleCategoryDragStart($event, group.id)"
                @dragend.stop="handleCategoryDragEnd"
              >
                <AIcon type="HolderOutlined" />
              </span>
              <span class="tag-manager-sidebar__group-name">{{ group.name }}</span>
              <span class="tag-manager-sidebar__group-count">{{ group.tags.length }}</span>
            </div>
            <div class="tag-manager-sidebar__group-line" />
            <a-space v-if="editing" :size="4">
              <a-tooltip :title="mergedTexts.editCategory">
                <j-permission-button
                  v-if="permission"
                  :hasPermission="updatePermission"
                  type="text"
                  size="small"
                  @click="openCategoryDialog('edit', group)"
                >
                  <AIcon type="EditOutlined" />
                </j-permission-button>
                <a-button
                  v-else
                  type="text"
                  size="small"
                  @click="openCategoryDialog('edit', group)"
                >
                  <AIcon type="EditOutlined" />
                </a-button>
              </a-tooltip>
              <a-tooltip :title="mergedTexts.deleteCategory">
                <j-permission-button
                  v-if="permission"
                  :hasPermission="deletePermission"
                  type="text"
                  size="small"
                  danger
                  @click="handleDeleteCategory(group)"
                >
                  <AIcon type="DeleteOutlined" />
                </j-permission-button>
                <a-button
                  v-else
                  type="text"
                  size="small"
                  danger
                  @click="handleDeleteCategory(group)"
                >
                  <AIcon type="DeleteOutlined" />
                </a-button>
              </a-tooltip>
            </a-space>
          </div>

          <div class="tag-manager-sidebar__group-content">
            <div v-if="group.tags.length || editing" class="tag-manager-sidebar__tag-list">
              <button
                v-for="tag in group.tags"
                :key="tag.id"
                type="button"
                class="tag-manager-sidebar__tag-chip"
                :class="getTagChipClass(group.id, tag)"
                @dragover.prevent="handleTagDragOver(group.id, tag.id)"
                @dragleave="handleTagDragLeave(group.id, tag.id)"
                @drop.prevent="handleTagDrop(group.id, tag.id)"
                @click="handleTagClick(tag)"
              >
                <span
                  v-if="editing"
                  class="tag-manager-sidebar__drag-handle tag-manager-sidebar__drag-handle--tag"
                  :title="mergedTexts.dragSort"
                  draggable="true"
                  @click.stop.prevent
                  @dragstart.stop="handleTagDragStart($event, group.id, tag.id)"
                  @dragend.stop="handleTagDragEnd"
                >
                  <AIcon type="HolderOutlined" />
                </span>
                <IconValueView
                  class="tag-manager-sidebar__tag-icon"
                  :value="tag.icon"
                  :size="18"
                  :border-radius="5"
                  :fallback-text="tag.name"
                />
                <span>{{ tag.name }}</span>
                <span
                  v-if="editing"
                  class="tag-manager-sidebar__tag-action"
                  @click.stop="handleDeleteTag(tag)"
                >
                  <AIcon type="DeleteOutlined" />
                </span>
              </button>

              <button
                v-if="editing"
                type="button"
                class="tag-manager-sidebar__tag-chip tag-manager-sidebar__tag-chip--add"
                @click="openTagDialog('add', undefined, group.id)"
              >
                <AIcon type="PlusOutlined" />
              </button>
            </div>
            <div v-else class="tag-manager-sidebar__group-empty">
              {{ mergedTexts.emptyTags }}
            </div>
          </div>
        </section>
      </div>
      <CloudEmpty
        v-else
        :description="mergedTexts.emptyTagCategory"
      />

      <button
        v-if="editing"
        type="button"
        class="tag-manager-sidebar__add-bar"
        :title="mergedTexts.addCategory"
        @click="openCategoryDialog('add')"
      >
        <AIcon type="PlusOutlined" />
        <span>{{ mergedTexts.addCategory }}</span>
      </button>
    </a-spin>
  </a-card>

  <a-modal
    v-model:open="categoryDialog.visible"
    :title="categoryDialogTitle"
    :confirm-loading="categorySubmitting"
    destroy-on-close
    @ok="submitCategory"
  >
    <a-form ref="categoryFormRef" layout="vertical" :model="categoryForm" :rules="categoryRules">
      <a-form-item :label="mergedTexts.categoryName" name="name">
        <a-input
          v-model:value="categoryForm.name"
          :placeholder="mergedTexts.categoryNamePlaceholder"
        />
      </a-form-item>
      <a-form-item :label="mergedTexts.categoryCode" name="code">
        <a-input
          v-model:value="categoryForm.code"
          :placeholder="mergedTexts.categoryCodePlaceholder"
        />
      </a-form-item>
      <a-form-item :label="mergedTexts.icon" name="icon">
        <IconValueEditor
          v-model="categoryForm.icon"
          :preview-size="48"
          :preview-fallback="categoryForm.name || categoryForm.code"
        />
      </a-form-item>
    </a-form>
  </a-modal>

  <a-modal
    v-model:open="tagDialog.visible"
    :title="tagDialogTitle"
    :confirm-loading="tagSubmitting"
    destroy-on-close
    @ok="submitTag"
  >
    <a-form ref="tagFormRef" layout="vertical" :model="tagForm" :rules="tagRules">
      <a-form-item :label="mergedTexts.tagName" name="name">
        <a-input
          v-model:value="tagForm.name"
          :placeholder="mergedTexts.tagNamePlaceholder"
        />
      </a-form-item>
      <a-form-item :label="mergedTexts.tagCategory" name="categoryId">
        <a-select
          v-model:value="tagForm.categoryId"
          show-search
          option-filter-prop="label"
          :options="categoryOptions"
          :placeholder="mergedTexts.tagCategoryPlaceholder"
        />
      </a-form-item>
      <a-form-item :label="mergedTexts.state" name="state">
        <a-select v-model:value="tagForm.state">
          <a-select-option value="enabled">{{ mergedTexts.enabled }}</a-select-option>
          <a-select-option value="disabled">{{ mergedTexts.disabled }}</a-select-option>
        </a-select>
      </a-form-item>
      <a-form-item :label="mergedTexts.icon" name="icon">
        <IconValueEditor
          v-model="tagForm.icon"
          :preview-size="48"
          :preview-fallback="tagForm.name"
        />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { IconValueEditor, IconValueView } from '@jetlinks-web-core/components/IconValue'
import { useTagManager, tagManagerProps } from './useTagManager'

const props = defineProps(tagManagerProps)
const emit = defineEmits(['update:selectedTagIds', 'change', 'refresh'])
const {
  loading, sorting, editing, draggingCategoryId, dragOverCategoryId, categoryFormRef, tagFormRef,
  categorySubmitting, tagSubmitting, mergedTexts, updatePermission, deletePermission, permission,
  categoryGroups, selectedTagItems, selectedTagTooltip, categoryOptions, categoryDialog, tagDialog,
  categoryForm, tagForm, categoryDialogTitle, tagDialogTitle, categoryRules, tagRules, getTagChipClass,
  handleTagClick, clearSelectedTagIds, enterEditMode, exitEditMode, handleCategoryDragStart,
  handleCategoryDragOver, handleCategoryDragLeave, handleCategoryDragEnd, handleCategoryDrop,
  handleTagDragStart, handleTagDragOver, handleTagDragLeave, handleTagDragEnd, handleTagDrop,
  openCategoryDialog, openTagDialog, submitCategory, submitTag, handleDeleteCategory, handleDeleteTag,
  exposed
} = useTagManager(props, emit)
defineExpose(exposed)
</script>

<style scoped src="./tag-manager.css"></style>
