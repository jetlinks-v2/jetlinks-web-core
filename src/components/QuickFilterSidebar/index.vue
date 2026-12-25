<template>
  <div
    class="quick-filter-sidebar"
    :class="`quick-filter-sidebar--${variant}`"
  >
    <div v-if="title" class="quick-filter-sidebar__title">
      {{ title }}
    </div>
    <div
      v-for="section in sections"
      :key="section.key"
      class="quick-filter-sidebar__section"
    >
      <div
        class="quick-filter-sidebar__section-header"
        :class="{ 'quick-filter-sidebar__section-header--static': getHeaderActions(section).length > 0 }"
      >
        <button
          type="button"
          class="quick-filter-sidebar__section-title"
          :disabled="section.collapsible === false"
          :aria-expanded="section.collapsible === false ? undefined : isSectionOpen(section.key)"
          @click="toggleSection(section.key)"
        >
          <AIcon v-if="section.icon" :type="section.icon" class="quick-filter-sidebar__section-icon" aria-hidden="true" />
          <span class="quick-filter-sidebar__section-label">{{ section.title }}</span>
          <span v-if="section.meta" class="quick-filter-sidebar__section-meta">{{ section.meta }}</span>
          <AIcon
            v-if="section.collapsible !== false"
            type="DownOutlined"
            class="quick-filter-sidebar__caret"
            :class="{ 'quick-filter-sidebar__caret--open': isSectionOpen(section.key) }"
          />
        </button>

        <div v-if="getHeaderActions(section).length" class="quick-filter-sidebar__header-actions">
          <template
            v-for="action in getHeaderActions(section)"
            :key="`${section.key}:${action.key || action.label || action.icon}`"
          >
            <a-tooltip
              v-if="action.tooltip"
              :title="action.tooltip"
            >
              <a-button
                type="link"
                size="small"
                class="quick-filter-sidebar__header-action"
                :danger="action.danger"
                :disabled="action.disabled"
                @click.stop="handleHeaderAction(section, action)"
              >
                <AIcon v-if="action.icon" :type="action.icon" />
                <span v-if="action.label">{{ action.label }}</span>
              </a-button>
            </a-tooltip>
            <a-button
              v-else
              type="link"
              size="small"
              class="quick-filter-sidebar__header-action"
              :danger="action.danger"
              :disabled="action.disabled"
              @click.stop="handleHeaderAction(section, action)"
            >
              <AIcon v-if="action.icon" :type="action.icon" />
              <span v-if="action.label">{{ action.label }}</span>
            </a-button>
          </template>
        </div>
      </div>

      <div v-if="isSectionOpen(section.key)" class="quick-filter-sidebar__items">
        <div
          v-for="item in getSectionItems(section)"
          :key="resolveItemKey(section.key, item)"
          class="quick-filter-sidebar__row"
          :class="{ 'quick-filter-sidebar__row--active': isItemActive(section, item) }"
        >
          <button
            type="button"
            class="quick-filter-sidebar__item"
            :class="{ 'quick-filter-sidebar__item--active': isItemActive(section, item) }"
            :disabled="item.disabled"
            @click="handleSelect(section, item)"
          >
            <slot
              name="item"
              :section="section"
              :item="item"
              :active="isItemActive(section, item)"
            >
              <div class="quick-filter-sidebar__item-content">
                <span v-if="item.icon" class="quick-filter-sidebar__item-icon">
                  <AIcon :type="item.icon" />
                </span>
                <a-tooltip :title="item.tooltip || item.label">
                  <span class="quick-filter-sidebar__item-main">
                    <span class="quick-filter-sidebar__item-text">{{ item.label }}</span>
                    <span v-if="item.description" class="quick-filter-sidebar__item-description">
                      {{ item.description }}
                    </span>
                  </span>
                </a-tooltip>
              </div>
              <span v-if="item.meta" class="quick-filter-sidebar__item-meta">{{ item.meta }}</span>
            </slot>
          </button>

          <div v-if="getItemActions(item).length" class="quick-filter-sidebar__item-actions">
            <template
              v-for="action in getItemActions(item)"
              :key="`${resolveItemKey(section.key, item)}:${action.key || action.label || action.icon}`"
            >
              <a-tooltip
                v-if="action.tooltip"
                :title="action.tooltip"
              >
                <button
                  type="button"
                  class="quick-filter-sidebar__item-action-btn"
                  :class="{ 'quick-filter-sidebar__item-action-btn--danger': action.danger }"
                  :disabled="action.disabled"
                  @click.stop="handleItemAction(section, item, action)"
                >
                  <AIcon :type="action.icon || 'DeleteOutlined'" />
                </button>
              </a-tooltip>
              <button
                v-else
                type="button"
                class="quick-filter-sidebar__item-action-btn"
                :class="{ 'quick-filter-sidebar__item-action-btn--danger': action.danger }"
                :disabled="action.disabled"
                @click.stop="handleItemAction(section, item, action)"
              >
                <AIcon :type="action.icon || 'DeleteOutlined'" />
              </button>
            </template>
          </div>
        </div>

        <div
          v-if="!section.items?.length && section.emptyText"
          class="quick-filter-sidebar__empty"
        >
          {{ section.emptyText }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useQuickFilterSidebar, quickFilterSidebarProps, type QuickFilterSidebarEvents } from './useQuickFilterSidebar'

const props = defineProps(quickFilterSidebarProps)
const emit = defineEmits<QuickFilterSidebarEvents>()
const {
  isSectionOpen, toggleSection, resolveItemKey, getHeaderActions, getItemActions, handleSelect,
  isItemActive, handleHeaderAction, handleItemAction, getSectionItems
} = useQuickFilterSidebar(props, emit)
</script>

<style scoped src="./quick-filter-sidebar.css"></style>

<style src="./tag-variant.css"></style>
