<template>
  <div
    class="mp-res-layout"
    :class="{ 'mp-res-layout--fixed': !!panelHeight }"
    :style="panelHeight ? { height: panelHeight } : undefined"
  >
    <div
      v-if="showTypeTabs"
      class="mp-res-layout__types"
    >
      <a-tabs
        v-model:activeKey="activeType"
        type="line"
        class="mp-res-layout__tabs"
      >
        <a-tab-pane
          v-for="ty in typeOptions"
          :key="ty.value"
          :tab="ty.label"
        />
      </a-tabs>
    </div>

    <div
      v-if="!typeOptions.length"
      class="mp-res-layout__empty"
    >
      <CloudEmpty :description="mergedLabels.noResourceTypes" />
    </div>

    <div
      v-else
      class="mp-res-layout__body"
    >
      <aside class="mp-res-layout__aside">
        <div class="mp-res-layout__aside-title">{{ mergedLabels.tags }}</div>
        <a-spin :spinning="tagsLoading">
          <div class="mp-res-layout__tag-list">
            <button
              type="button"
              class="mp-res-layout__tag"
              :class="{ 'mp-res-layout__tag--active': !selectedTagIds.length }"
              @click="clearTagFilter"
            >
              {{ mergedLabels.all }}
            </button>
            <template
              v-for="section in sidebarSections"
              :key="section.id"
            >
              <div
                v-if="isSectionVisible(section)"
                class="mp-res-layout__sidebar-section"
              >
                <button
                  type="button"
                  class="mp-res-layout__sidebar-classifier"
                  :class="{ 'mp-res-layout__sidebar-classifier--active': sectionSelectedCount(section) > 0 }"
                  :style="{ paddingLeft: `${10 + section.depth * 12}px` }"
                  @click="toggleClassifier(section.id)"
                >
                  <span class="mp-res-layout__sidebar-classifier-name">{{ section.name }}</span>
                  <span class="mp-res-layout__sidebar-classifier-meta">
                    <span
                      v-if="sectionSelectedCount(section) > 0"
                      class="mp-res-layout__sidebar-classifier-picked"
                    >
                      {{ sectionSelectedCount(section) }}
                    </span>
                    <span
                      v-if="section.tags.length"
                      class="mp-res-layout__sidebar-classifier-count"
                    >
                      {{ section.tags.length }}
                    </span>
                    <AIcon
                      type="DownOutlined"
                      class="mp-res-layout__sidebar-classifier-caret"
                      :class="{ 'mp-res-layout__sidebar-classifier-caret--open': isClassifierExpanded(section.id) }"
                    />
                  </span>
                </button>
                <div
                  v-if="isClassifierExpanded(section.id) && section.tags.length"
                  class="mp-res-layout__tag-row"
                  :style="{ paddingLeft: `${10 + section.depth * 12}px` }"
                >
                  <TagFilterChip
                    v-for="tg in section.tags"
                    :key="tg.id"
                    :tag="tg"
                    :selected="isTagSelected(tg.id)"
                    @toggle="toggleTag(tg.id)"
                  />
                </div>
              </div>
            </template>
          </div>
        </a-spin>
      </aside>

      <div class="mp-res-layout__main">
        <div class="mp-res-layout__toolbar">
          <a-input-search
            v-model:value="keyword"
            allow-clear
            class="mp-res-layout__search"
            :placeholder="mergedLabels.searchPlaceholder"
            @search="onSearch"
            @pressEnter="onSearch"
          />
          <slot
            name="toolbar-extra"
            :active-type="activeType"
            :keyword="keyword"
          />
        </div>

        <div
          v-if="selectedTagItems.length"
          class="mp-res-layout__selected"
        >
          <span class="mp-res-layout__selected-title">{{ mergedLabels.selectedTags }}</span>
          <div class="mp-res-layout__selected-list">
            <TagFilterChip
              v-for="tag in selectedTagItems"
              :key="tag.id"
              :tag="tag"
              :selected="true"
              @toggle="toggleTag(tag.id)"
            />
          </div>
          <button
            type="button"
            class="mp-res-layout__selected-clear"
            @click="clearTagFilter"
          >
            {{ mergedLabels.clearSelected }}
          </button>
        </div>

        <div
          class="mp-res-layout__list-scroll"
          @scroll.passive="onListScroll"
        >
          <a-spin :spinning="listLoading">
            <CloudEmpty
              v-if="!records.length && !listLoading"
              :description="mergedLabels.empty"
            />
            <template v-else>
              <div class="mp-res-layout__grid">
                <template
                  v-for="row in records"
                  :key="row.id"
                >
                  <slot
                    name="card"
                    :record="row"
                    :selected="isRecordSelected(row)"
                    :selectable="selectionMode !== 'none'"
                    :on-select="() => onCardClick(row)"
                    :show-version-select="showVersionRow(row)"
                    :version="selectedVersion"
                    :version-options="versionOptions"
                    :versions-loading="versionsLoading"
                    :version-label="mergedLabels.version"
                    :version-placeholder="mergedLabels.versionPlaceholder"
                    :view-release-notes="mergedLabels.viewReleaseNotes"
                    :release-notes-title="mergedLabels.releaseNotesTitle"
                    :view-document="mergedLabels.viewDocument"
                    :resource-document-title="mergedLabels.resourceDocumentTitle"
                    :version-summary-label="mergedLabels.versionSummary"
                    :on-version-change="emitVersion"
                  >
                    <PickerResourceCard
                      :record="row"
                      :selectable="selectionMode !== 'none'"
                      :selected="isRecordSelected(row)"
                      :enabled-label="enabledLabel"
                      :disabled-label="disabledLabel"
                      :show-version-select="showVersionRow(row)"
                      :version="selectedVersion"
                      :version-options="versionOptions"
                      :versions-loading="versionsLoading"
                      :version-label="mergedLabels.version"
                      :version-placeholder="mergedLabels.versionPlaceholder"
                      :view-release-notes="mergedLabels.viewReleaseNotes"
                      :release-notes-title="mergedLabels.releaseNotesTitle"
                      :view-document="mergedLabels.viewDocument"
                      :resource-document-title="mergedLabels.resourceDocumentTitle"
                      :version-summary-label="mergedLabels.versionSummary"
                      @update:version="emitVersion"
                      @click="onCardClick(row)"
                    />
                  </slot>
                </template>
              </div>
              <div
                v-if="loadingMore"
                class="mp-res-layout__load-hint"
              >
                <a-spin size="small" />
              </div>
              <div
                v-else-if="!showPagination && !hasMore && records.length > 0"
                class="mp-res-layout__list-end"
              >
                {{ mergedLabels.noMore }}
              </div>
            </template>
          </a-spin>
        </div>

        <div
          v-if="showPagination && total > 0"
          class="mp-res-layout__pager"
        >
          <CorePagination
            v-model:current="pageIndex"
            :total="total"
            v-model:page-size="pageSize"
            :total-known="totalKnown"
            :page-size-options="pageSizeOptions"
            @change="fetchPage"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import CorePagination from '../CorePagination'
import TagFilterChip from './TagFilterChip.vue'
import PickerResourceCard from './PickerResourceCard.vue'
import { useMarketplacePicker, type MarketplacePickerProps, type MarketplacePickerEvents } from './useMarketplacePicker'

const props = withDefaults(
  defineProps<MarketplacePickerProps>(),
  {
    showTypeTabs: true,
    defaultType: '',
    selectionMode: 'none',
    modelValue: undefined,
    defaultKeyword: '',
    pageSize: 12,
    showPagination: false,
    enableVersionSelect: false,
    version: undefined,
    panelHeight: undefined
  }
)
const emit = defineEmits<MarketplacePickerEvents>()
const {
  mergedLabels, activeType, selectedTagIds, keyword, pageIndex, pageSize, total, totalKnown, records,
  listLoading, loadingMore, hasMore, tagsLoading, sidebarSections, versionOptions, versionsLoading,
  selectedVersion, fetchPage, onListScroll, isTagSelected, selectedTagItems, isClassifierExpanded,
  toggleClassifier, isSectionVisible, sectionSelectedCount, toggleTag, clearTagFilter, onSearch,
  isRecordSelected, showVersionRow, emitVersion, onCardClick, exposed
} = useMarketplacePicker(props, emit)
defineExpose(exposed)
</script>

<style scoped src="./marketplace-picker.css"></style>
