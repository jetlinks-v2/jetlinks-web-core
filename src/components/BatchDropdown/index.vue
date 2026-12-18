<template>
    <div>
        <a-space v-if="selected.key && visible">
            <j-permission-button
                :type="'primary'"
                :ghost="true"
                :hasPermission="selected.permission ? selected.permission : true"
                v-bind="{ ...omit(selected, 'icon'), ...selected.selected }"
            >
                <template #icon><AIcon :type="selected.icon" /></template>
                {{ selected.text }}
            </j-permission-button>
            <a-button type="link" @click="reload"
                ><AIcon type="RedoOutlined" />{{ $t('BatchDropdown.index.755305-0') }}</a-button
            >
        </a-space>
        <a-dropdown :overlayStyle="{ zIndex: 1000 }" v-else>
            <a-button>{{ $t('BatchDropdown.index.755305-1') }} <AIcon type="DownOutlined" /></a-button>
            <template #overlay>
                <a-menu @click="handleMenuClick">
                    <a-menu-item v-for="item in actions" :key="item.key" :disabled="item.disabled">
                        <a-flex class="batch-dropdown_selected" align="center" gap="small">
                        <j-permission-button
                            style="flex: 1; min-width: 0"
                            :hasPermission="item.permission || true "
                            v-bind="omit(item, 'icon')"
                            :popConfirm="confirmation(item)"
                        >
                            <template #icon
                                ><AIcon :type="item.icon"
                            /></template>
                            {{ item.text }}
                        </j-permission-button>
                        <slot name="item-extra" :item="item" />
                        </a-flex>
                    </a-menu-item>
                </a-menu>
            </template>
        </a-dropdown>
    </div>
</template>

<script lang="ts" setup>
import type { PropType } from 'vue';
import type { BatchActionsType } from './types';
import AIcon from '../base/Icon'
import {omit} from "lodash-es";
import { useBatchActions } from './useBatchActions'

defineOptions({ name: 'BatchDropdown' })

const props = defineProps({
    actions: {
        type: Array as PropType<BatchActionsType[]>,
        default: () => [],
    },
    isCheck: {
        type: Boolean,
        default: false,
    },
});

const emits = defineEmits(['update:isCheck', 'change']);

const { visible, selected, handleMenuClick, reload, confirmation } = useBatchActions(props, emits)
defineExpose({ reload })
</script>

<style scoped lang="less">
.batch-dropdown_selected:has(> .document-help__trigger) {
    position: relative;
    :deep(> .ant-btn:first-child) { padding-right: 36px; }
    :deep(> .document-help__trigger) {
        position: absolute;
        right: 4px;
        top: 50%;
        transform: translateY(-50%);
    }
}
</style>
