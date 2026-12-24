<template>
  <div
    class="mp-card"
    :class="{ 'mp-card--picked': selectable && selected }"
    @click="$emit('click')"
  >
    <div
      v-if="selectable && selected"
      class="mp-card__pick"
      aria-hidden="true"
    >
      <CheckOutlined />
    </div>
    <div class="mp-card__glow" />
    <div class="mp-card__head">
      <div
        class="mp-card__icon"
        aria-hidden="true"
      >
        <IconValueView
          :value="record?.icon"
          :size="48"
          :border-radius="14"
          :fallback-text="record?.name || record?.code"
        />
      </div>
      <div
        class="mp-card__head-text"
        :class="{ 'mp-card__head-text--selectable': selectable }"
      >
        <div class="mp-card__title-row">
          <div class="mp-card__name-wrap">
            <button
              v-if="documentText"
              type="button"
              class="mp-card__title-link"
              :title="record.name || viewDocumentText"
              @click.stop="openDocumentDrawer"
            >
              <j-ellipsis class="mp-card__title mp-card__title--link">{{ record.name || $t('comm.table.empty') }}</j-ellipsis>
              <span class="mp-card__title-link-affordance">
                <FileTextOutlined />
                <span>{{ viewDocumentText }}</span>
              </span>
            </button>
            <j-ellipsis
              v-else
              class="mp-card__title"
            >
              {{ record.name || $t('comm.table.empty') }}
            </j-ellipsis>
          </div>
          <span
            v-if="record.code"
            class="mp-card__code"
          >
            {{ record.code }}
          </span>
        </div>
        <div class="mp-card__state-row">
          <div
            class="mp-card__state"
            :aria-label="$t('components.MarketplaceResourcePicker.stateLabel')"
          >
            <span
              class="mp-card__dot"
              :class="enabled ? 'on' : 'off'"
            />
            <span>{{ stateLabel }}</span>
          </div>
        </div>
      </div>
    </div>
    <p
      v-if="descriptionText"
      class="mp-card__desc"
    >
      {{ descriptionText }}
    </p>
    <div class="mp-card__tags">
      <span
        v-for="(t, i) in visibleTags"
        :key="t.id || i"
        class="mp-pill"
        :title="t.name"
      >
        <IconValueView
          v-if="t.icon"
          class="mp-pill__icon"
          :value="t.icon"
          :size="16"
          :border-radius="4"
          :fallback-text="t.name"
        />
        <span class="mp-pill__text">{{ t.name }}</span>
      </span>
      <a-popover
        v-if="extraTagCount > 0"
        trigger="click"
        placement="bottomLeft"
        :overlay-inner-style="{ padding: '0.5rem', maxWidth: '20rem' }"
        destroy-tooltip-on-hide
      >
        <template #content>
          <div class="mp-card__tags-popover">
            <span
              v-for="(t, i) in hiddenTags"
              :key="t.id || `extra-${i}`"
              class="mp-pill"
              :title="t.name"
            >
              <IconValueView
                v-if="t.icon"
                class="mp-pill__icon"
                :value="t.icon"
                :size="16"
                :border-radius="4"
                :fallback-text="t.name"
              />
              <span class="mp-pill__text">{{ t.name }}</span>
            </span>
          </div>
        </template>
        <span
          class="mp-pill mp-pill--more"
          @click.stop
        >
          +{{ extraTagCount }}
        </span>
      </a-popover>
    </div>
    <div
      v-if="showVersionSelect || $slots.actions"
      class="mp-card__footer"
    >
      <div
        v-if="showVersionSelect"
        class="mp-card__footer-left"
        @click.stop
      >
        <div class="mp-card__version-line">
          <span class="mp-card__version-label">{{ versionLabel }}</span>
          <a-dropdown
            v-if="canOpenVersionDropdown"
            v-model:open="versionDropdownOpen"
            trigger="click"
            placement="bottomLeft"
          >
            <button
              type="button"
              class="mp-card__version-link"
              :title="currentVersionSummary || undefined"
              @click.stop
            >
              <span class="mp-card__version-link-text">{{ currentVersionText }}</span>
              <DownOutlined
                class="mp-card__version-link-caret"
                :class="{ 'mp-card__version-link-caret--open': versionDropdownOpen }"
              />
            </button>
            <template #overlay>
              <div
                class="mp-card__version-menu"
                @click.stop
              >
                <button
                  v-for="opt in versionOptions"
                  :key="opt.value"
                  type="button"
                  class="mp-card__version-option"
                  :class="{ 'mp-card__version-option--active': String(opt.value) === currentVersionValue }"
                  @click.stop="selectVersion(String(opt.value))"
                >
                  <span class="mp-card__version-option-main">
                    <span class="mp-card__version-option-label">{{ opt.label || opt.value }}</span>
                    <CheckOutlined
                      v-if="String(opt.value) === currentVersionValue"
                      class="mp-card__version-option-check"
                    />
                  </span>
                  <span
                    v-if="opt.summary"
                    class="mp-card__version-option-summary"
                  >
                    {{ opt.summary }}
                  </span>
                </button>
              </div>
            </template>
          </a-dropdown>
          <span
            v-else
            class="mp-card__version-link"
            :class="{
              'mp-card__version-link--static': hasVersionOptions || hasDisplayedVersion,
              'mp-card__version-link--placeholder': !hasVersionOptions && !hasDisplayedVersion
            }"
            :title="currentVersionSummary || undefined"
          >
            <span class="mp-card__version-link-text">
              {{ versionsLoading ? versionLoadingText : currentVersionText }}
            </span>
            <LoadingOutlined
              v-if="versionsLoading"
              spin
              class="mp-card__version-link-loading"
            />
          </span>
          <a-popover
            v-if="currentVersionSummary"
            trigger="hover"
            placement="topLeft"
            :overlay-inner-style="{ maxWidth: '20rem' }"
          >
            <template #content>
              <div class="mp-card__version-summary-popover">
                <div class="mp-card__version-summary-popover-title">{{ versionSummaryLabelText }}</div>
                <div class="mp-card__version-summary-popover-text">{{ currentVersionSummary }}</div>
              </div>
            </template>
            <span
              class="mp-card__version-summary-chip"
              @click.stop
            >
              <InfoCircleOutlined />
              <span class="mp-card__version-summary-chip-text">{{ currentVersionSummary }}</span>
            </span>
          </a-popover>
          <template v-if="currentVersionMeta?.releaseNotes">
            <span class="mp-card__version-divider">·</span>
            <a-button
              type="link"
              size="small"
              class="mp-card__version-notes-btn"
              @click.stop="openReleaseNotes()"
            >
              {{ viewReleaseNotesText }}
            </a-button>
          </template>
        </div>
      </div>
      <div
        v-if="$slots.actions"
        class="mp-card__actions"
        @click.stop
      >
        <slot
          name="actions"
          :record="record"
        />
      </div>
    </div>
    <a-drawer v-for="drawer in drawers" :key="drawer.key" :open="drawer.open"
      :title="drawer.title" :width="drawer.width" placement="right" destroy-on-close :z-index="1100"
      @click.stop @update:open="drawer.setOpen">
      <div class="mp-card__release-md" v-html="drawer.content" />
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { CheckOutlined, DownOutlined, FileTextOutlined, InfoCircleOutlined, LoadingOutlined } from '@ant-design/icons-vue'
import { IconValueView } from '@jetlinks-web-core/components/IconValue'
import { useResourceVersion, type ResourceVersionProps, type ResourceVersionEvents } from './useResourceVersion'

const props = withDefaults(
  defineProps<ResourceVersionProps>(),
  {
    selectable: false,
    selected: false,
    showVersionSelect: false,
    versionOptions: () => [],
    versionsLoading: false
  }
)
const emit = defineEmits<ResourceVersionEvents>()
const {
  $t, drawers, versionDropdownOpen, currentVersionMeta, currentVersionValue, currentVersionSummary,
  hasVersionOptions, hasDisplayedVersion, canOpenVersionDropdown, viewReleaseNotesText, viewDocumentText,
  versionSummaryLabelText, currentVersionText, versionLoadingText, documentText, enabled, stateLabel,
  descriptionText, visibleTags, hiddenTags, extraTagCount, openDocumentDrawer, openReleaseNotes,
  selectVersion
} = useResourceVersion(props, emit)
</script>

<style scoped src="./resource-version.css"></style>
