<template>
  <a-popover
    v-if="hasMenuContent()"
    v-model:open="open"
    trigger="click"
    :placement="placement"
    :overlay-class-name="overlayClassName"
    :arrow="false"
  >
    <a-button
      type="default"
      class="detail-action-menu__trigger"
      :disabled="disabled"
      :loading="loading"
      :aria-label="resolvedAriaLabel"
      :aria-expanded="open"
      aria-haspopup="menu"
    >
      <slot name="trigger">
        <span>{{ resolvedTriggerLabel }}</span>
        <AIcon type="DownOutlined" class="detail-action-menu__caret" aria-hidden="true" />
      </slot>
    </a-button>

    <template #content>
      <div class="detail-action-menu__panel" role="menu">
        <template v-if="hasBeforeItems()">
          <div class="detail-action-menu__custom" @click="handleCustomClick">
            <slot name="before-items" :close="closeMenu" />
          </div>
          <div v-if="visibleItems.length" class="detail-action-menu__divider" role="separator" />
        </template>
        <template v-for="(item, index) in visibleItems" :key="item.key">
          <div
            v-if="item.separated && index > 0"
            class="detail-action-menu__divider"
            role="separator"
          />
          <PermissionButton
            type="text"
            class="detail-action-menu__item"
            :class="{ 'detail-action-menu__item--danger': item.danger }"
            role="menuitem"
            :danger="item.danger"
            :disabled="disabled || item.disabled"
            :loading="item.loading"
            :has-permission="item.permission"
            :tooltip="item.tooltip ? { title: item.tooltip } : null"
            :pop-confirm="resolvePopConfirm(item)"
            :pop-confirm-before="item.popConfirm ? closeMenu : undefined"
            @click="handleItemClick(item)"
          >
            <template v-if="item.icon" #icon>
              <AIcon :type="item.icon" aria-hidden="true" />
            </template>
            {{ item.label }}
          </PermissionButton>
        </template>
      </div>
    </template>
  </a-popover>
</template>

<script setup lang="ts">
import { Comment, Fragment, Text, computed, ref, useSlots, type VNode } from 'vue'
import { useI18n } from 'vue-i18n'
import AIcon from '../../base/Icon'
import PermissionButton from '../../PermissionButton'
import type { PermissionPopConfirmConfig } from '../../PermissionButton/usePermissionButton'
import type { DetailActionMenuItem } from './types'

defineOptions({ name: 'DetailActionMenu' })

const props = withDefaults(defineProps<{
  items: DetailActionMenuItem[]
  triggerLabel?: string
  triggerAriaLabel?: string
  disabled?: boolean
  loading?: boolean
  placement?: 'bottomRight' | 'bottomLeft'
  closeOnCustomClick?: boolean
}>(), {
  triggerLabel: '',
  triggerAriaLabel: '',
  disabled: false,
  loading: false,
  placement: 'bottomRight',
  closeOnCustomClick: true,
})

const emit = defineEmits<{
  select: [key: string]
}>()

const { t } = useI18n()
const slots = useSlots()
const open = ref(false)
const overlayClassName = 'detail-action-menu-overlay'

function hasRenderableVNodes(nodes: VNode[] | undefined): boolean {
  if (!nodes?.length) return false
  return nodes.some((node) => {
    if (!node || node.type === Comment) return false
    if (node.type === Text) return String(node.children ?? '').trim().length > 0
    if (node.type === Fragment) {
      return Array.isArray(node.children) && hasRenderableVNodes(node.children as VNode[])
    }
    return true
  })
}

const visibleItems = computed(() => props.items.filter(item => !item.hidden))
// slots 对象本身非响应式，须在渲染期按需求值以响应父级动态条件插槽切换。
const hasBeforeItems = () => hasRenderableVNodes(slots['before-items']?.({ close: closeMenu }))
const hasMenuContent = () => visibleItems.value.length > 0 || hasBeforeItems()
const resolvedTriggerLabel = computed(() => props.triggerLabel || t('components.DetailActionMenu.manage'))
const resolvedAriaLabel = computed(() => props.triggerAriaLabel || resolvedTriggerLabel.value)

function closeMenu() {
  open.value = false
}

function handleCustomClick(event: MouseEvent) {
  if (!props.closeOnCustomClick) return
  const target = event.target as HTMLElement | null
  const clickable = target?.closest?.('button, a, [role="menuitem"]') as HTMLElement | null
  if (!clickable || clickable.hasAttribute('disabled') || clickable.getAttribute('aria-disabled') === 'true') {
    return
  }
  closeMenu()
}

function handleItemClick(item: DetailActionMenuItem) {
  if (item.popConfirm) return
  open.value = false
  emit('select', item.key)
}

function resolvePopConfirm(item: DetailActionMenuItem): PermissionPopConfirmConfig | null {
  if (!item.popConfirm) return null
  const originalConfirm = item.popConfirm.onConfirm
  const originalCancel = item.popConfirm.onCancel
  return {
    ...item.popConfirm,
    onConfirm: async (...args: any[]) => {
      open.value = false
      if (originalConfirm) {
        return await originalConfirm(...args)
      }
      emit('select', item.key)
    },
    onCancel: async (...args: any[]) => {
      if (originalCancel) {
        return await originalCancel(...args)
      }
    },
  }
}
</script>

<style scoped lang="less">
.detail-action-menu__trigger {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}

.detail-action-menu__caret {
  font-size: var(--fs-12);
}

.detail-action-menu__panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 9.5rem;
  max-width: min(16rem, calc(100vw - 2rem));
}

.detail-action-menu__custom {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);

  :deep(.ant-btn) {
    display: inline-flex;
    align-items: center;
    justify-content: flex-start;
    width: 100%;
    text-align: start;
  }
}

.detail-action-menu__divider {
  height: 1px;
  margin: var(--space-1) var(--space-2);
  background: var(--line);
}

.detail-action-menu__item {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  width: 100%;
  min-height: 2.125rem;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--r-4);
  font-size: var(--fs-13);
  text-align: start;
  transition: background-color var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out);

  &:not(:disabled) {
    color: var(--text-color);
  }

  &:hover:not(:disabled) {
    background: var(--bg-hover);
  }

  &:disabled {
    color: var(--text-color-disabled);
    cursor: not-allowed;
  }
}

.detail-action-menu__item--danger:not(:disabled) {
  color: var(--danger);
}

:global(.detail-action-menu-overlay .ant-popover-inner) {
  padding: var(--space-2);
  border-radius: var(--shell-radius-popover, var(--r-6));
  background: var(--shell-surface-solid, var(--bg-elev));
  box-shadow: var(--shadow-shell-menu, var(--shadow-pop));
}
</style>
