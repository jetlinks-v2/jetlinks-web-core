<template>
  <div class="draggable-item" :class="{ 'dropdown-open': dropdownVisible }">
    <div v-if="draggable" class="drag-handle" :title="t('dashboardCanvas.drag')">
      <HolderOutlined class="drag-handle-icon" aria-hidden="true" />
    </div>
    <div v-if="caption" class="widget-caption">{{ caption }}</div>
    <div class="no-drag"><slot /></div>
    <div v-if="editable" class="topRight">
      <a-dropdown v-model:open="dropdownVisible">
        <a-button type="text" size="small" :aria-label="t('dashboardCanvas.configure')"><BarsOutlined /></a-button>
        <template #overlay>
          <a-menu @click="dropdownVisible = false">
            <a-menu-item v-if="configurable" key="edit" @click="$emit('configure')">
              <template #icon><EditOutlined /></template>{{ t('dashboardCanvas.configure') }}
            </a-menu-item>
            <a-menu-item key="delete" danger @click="remove">
              <template #icon><DeleteOutlined /></template>{{ t('dashboardCanvas.remove') }}
            </a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Button as AButton, Dropdown as ADropdown, Menu as AMenu, MenuItem as AMenuItem, Modal } from 'ant-design-vue'
import { BarsOutlined, DeleteOutlined, EditOutlined, HolderOutlined } from '@ant-design/icons-vue'
import { useI18n } from 'vue-i18n'
defineProps<{ caption?: string; editable: boolean; draggable: boolean; configurable: boolean }>()
const emit = defineEmits<{ configure: []; remove: [] }>()
const { t } = useI18n()
const dropdownVisible = ref(false)
function remove() {
  Modal.confirm({ title: t('dashboardCanvas.removeConfirm'), okText: t('dashboardCanvas.remove'),
    cancelText: t('dashboardCanvas.cancel'), onOk: () => emit('remove') })
}
</script>

<style scoped lang="less">
// Selection.vue's drag strip and hover menu; the business component retains ownership of its appearance.
.draggable-item { position: absolute; width: 100%; height: 100%; user-select: none; border-radius: var(--r-3, 8px); }
.draggable-item:has(> .widget-caption) { display: flex; flex-direction: column; }
.widget-caption { flex: none; padding: 2px 26px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.widget-caption + .no-drag { flex: 1; min-height: 0; }
.no-drag { width: 100%; height: 100%; }
.drag-handle {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 24px;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  box-sizing: border-box;
  padding-top: 5px;
  z-index: 1;
  cursor: grab;
  touch-action: none;
  border-top-left-radius: inherit;
  border-top-right-radius: inherit;
}
.drag-handle-icon {
  color: var(--ink-4);
  font-size: 16px;
  line-height: 1;
  opacity: 0;
  pointer-events: none;
  transform: rotate(90deg);
  transition: opacity .2s ease;
}
// 鼠标点击业务控件会保留焦点，仅键盘可见焦点延续拖拽提示。
.draggable-item:hover > .drag-handle .drag-handle-icon,
.draggable-item:has(:focus-visible) > .drag-handle .drag-handle-icon { opacity: 1; }
.drag-handle:hover { background: linear-gradient(to bottom, rgba(0, 0, 0, .05), transparent); }
.drag-handle:active { cursor: grabbing; }
.topRight { position: absolute; top: 0; right: 0; z-index: 2; opacity: 0; pointer-events: none; transition: opacity .25s; }
.draggable-item:hover > .topRight, .draggable-item:focus-within > .topRight,
.draggable-item.dropdown-open > .topRight { opacity: 1; pointer-events: auto; }
@media (hover: none) {
  .drag-handle-icon { opacity: 1; }
  .topRight { opacity: 1; pointer-events: auto; }
}
</style>
