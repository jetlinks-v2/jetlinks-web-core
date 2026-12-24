<script setup lang="ts">
import { TreeSelect } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { filterSelectNode } from '../../utils/comm'
import { useDirectoryField, type DirectoryKind, type DirectoryProps } from './useDirectoryField'

const props = withDefaults(defineProps<DirectoryProps & { kind: DirectoryKind }>(), {
  showAdd: true, disabledData: () => [], disabledShowTips: () => []
})
const emit = defineEmits(['update:value', 'change'])
const { t } = useI18n()
const { bindings, provider, tree, selected, loading, error, reload, onOpen, change } = useDirectoryField(props.kind, props, emit)
</script>

<template>
  <div class="directory-field" :class="kind + '-list-warp'">
    <div style="flex: 1; min-width: 0">
      <a-tree-select
        v-model:value="selected" multiple show-search :loading="loading"
        :tree-default-expanded-keys="Array.isArray(value) ? value : value ? [value] : []"
        :placeholder="t(provider.placeholder)" :tree-data="tree.nodes"
        :field-names="{ label: 'name', value: 'id', children: 'children' }"
        :filter-tree-node="(v, node) => filterSelectNode(v, node, 'name')"
        :height="233" :show-checked-strategy="TreeSelect.SHOW_ALL"
        v-bind="bindings" @change="change"
      >
        <template v-if="error" #notFoundContent>
          <a-button type="link" @click="reload"><AIcon type="ReloadOutlined" />{{ t('StreamList.retry') }}</a-button>
        </template>
        <template #title="record">
          <a-tooltip v-if="tree.hidden.has(record.id) || disabledData.includes(record.id)"
            :title="t(tree.hidden.has(record.id) ? 'components.EditUserDialog.939453-34' : 'components.EditUserDialog.939453-35')">
            <span class="j-ellipsis j-ellipsis-line-clamp" style="-webkit-line-clamp: 1">{{ record.name }}</span>
          </a-tooltip>
          <div v-else><j-ellipsis>{{ record.name }}</j-ellipsis></div>
        </template>
        <template #tagRender="{ value: key, label, onClose }">
          <div class="ant-select-selection-item" :class="{ 'tag-blue': disabledData.includes(key) }">
            <div class="ant-select-selection-item-content">{{ label }}</div>
            <div v-if="!disabledData.includes(key) && !tree.hidden.has(key) && !disabledShowTips.includes(key)"
              class="ant-select-selection-item-remove" @click.stop="onClose"><AIcon type="CloseOutlined" /></div>
          </div>
        </template>
      </a-tree-select>
    </div>
    <j-permission-button v-if="!bindings.disabled && showAdd" :has-permission="provider.permission" @click="onOpen({ save: true })">
      <template #icon><AIcon type="PlusOutlined" /></template>
    </j-permission-button>
  </div>
</template>

<style scoped>
.directory-field { width: 100%; display: flex; gap: var(--space-2); }
.directory-field .tag-blue {
  background: var(--info-bg);
  border-color: color-mix(in srgb, var(--accent) 30%, var(--bg));
  color: var(--accent);
}
.directory-field :deep(.ant-select-selection-overflow-item) > span { width: 100%; }
</style>
