<template>
  <a-popover
    v-if="organizations.length"
    v-model:open="open"
    :arrow="false"
    placement="bottomRight"
    trigger="click"
    :overlay-inner-style="{ padding: 'var(--space-1)' }"
  >
    <a-button
      class="org-switch"
      :class="{ 'is-active': currentOrg }"
      :type="currentOrg ? 'primary' : 'text'"
      :title="title"
      :aria-label="title"
      :aria-expanded="open"
      @keydown.esc.stop="open = false"
    >
      <AIcon type="ApartmentOutlined" aria-hidden="true" />
      <span class="org-switch__label" translate="no" data-no-translate>{{ currentLabel }}</span>
    </a-button>

    <template #content>
      <div class="org-switch__menu" @keydown.esc.stop="open = false">
        <a-input
          v-if="searchable"
          v-model:value="keyword"
          allow-clear
          :placeholder="t('components.Org.search')"
          :aria-label="t('components.Org.search')"
        />
        <div class="org-switch__list">
          <a-button
            v-for="item in options"
            :key="item.id ?? ''"
            class="org-switch__option"
            type="text"
            :aria-current="item.id === scope.currentOrgId ? 'true' : undefined"
            @click.stop="select(item.id)"
          >
            <span class="org-switch__text" translate="no" data-no-translate>
              <span :title="item.name">{{ item.name }}</span>
              <span v-if="item.fullName && item.fullName !== item.name" class="org-switch__path" :title="item.fullName">
                {{ item.fullName }}
              </span>
            </span>
            <AIcon v-if="item.id === scope.currentOrgId" type="CheckOutlined" aria-hidden="true" />
          </a-button>
          <div v-if="options.length === 1" class="org-switch__empty">{{ t('components.Org.noMatches') }}</div>
        </div>
      </div>
    </template>
  </a-popover>
</template>

<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useOrganizationScopeStore, useUserStore } from '@jetlinks-web-core/store'

defineOptions({ name: 'Org' })

const { t } = useI18n()
const userStore = useUserStore()
const scope = useOrganizationScopeStore()
const open = ref(false)
const keyword = ref('')
const organizations = computed(() => userStore.availableOrganizations)
const searchable = computed(() => organizations.value.length > 8)
const currentOrg = computed(() => organizations.value.find(item => item.id === scope.currentOrgId))
const currentLabel = computed(() => currentOrg.value?.name ?? t('components.Org.all'))
const title = computed(() => t('components.Org.scope', { name: currentLabel.value }))

const options = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  const matches = query
    ? organizations.value.filter(item => item.name.toLowerCase().includes(query) || item.fullName?.toLowerCase().includes(query))
    : organizations.value
  return [{ id: undefined, name: t('components.Org.all'), fullName: undefined }, ...matches]
})

watchEffect(() => {
  if (!organizations.value.length) open.value = false
  if (!open.value || !searchable.value) keyword.value = ''
})

function select(id?: string) {
  scope.setOrganization(id)
  open.value = false
}
</script>

<style scoped lang="less">
.org-switch {
  &.ant-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-1);
    width: var(--layout-header-action-size, auto);
    min-width: var(--layout-header-action-size, auto);
    height: var(--layout-header-action-size, 2rem);
    padding: 0 var(--layout-header-action-padding, var(--space-2));
    border-radius: var(--r-pill);
    font-size: var(--fs-14);
    line-height: 1;
  }

  &__label {
    display: var(--layout-header-label-display, inline);
    max-width: 9rem;
  }

  &__label,
  &__text > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__menu {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    width: 17rem;
    max-width: calc(100vw - 2rem);
  }

  &__list {
    max-height: min(22rem, 60vh);
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  &__option.ant-btn {
    display: flex;
    align-items: center;
    width: 100%;
    min-height: 2rem;
    height: auto;
    padding: var(--space-1) var(--space-2);
    text-align: start;

    &[aria-current="true"] {
      background: var(--shell-control-bg);
      font-weight: 600;
    }
  }

  &__text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  &__path,
  &__empty {
    color: var(--shell-ink-2);
    font-size: var(--fs-12);
    font-weight: 400;
  }

  &__empty {
    padding: var(--space-2);
    text-align: center;
  }
}
</style>
