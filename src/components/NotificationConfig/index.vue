<template>
  <component :is="editor" :key="metadata.type + ':' + metadata.id" :metadata="metadata"
    :disabled="disabled" :preview-text="previewText"
    v-model:configuration="configuration" v-model:template="template">
    <slot />
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { componentsRegistry } from '@jetlinks-web-core/utils/components-registry'
import NotificationFields from './NotificationFields.vue'
import type { NotificationConfigProps, NotificationValues } from './types'

const props = defineProps<NotificationConfigProps>()
const configuration = defineModel<NotificationValues>('configuration', { required: true })
const template = defineModel<Record<string, string>>('template', { required: true })

// 注册项只决定编辑方式，可选服务商与字段由调用方的服务端决定。
const editor = computed(() => componentsRegistry
  .getRegistry('notification-config:' + props.metadata.type)
  .find(item => item.code === props.metadata.id)?.component ?? NotificationFields)
</script>
