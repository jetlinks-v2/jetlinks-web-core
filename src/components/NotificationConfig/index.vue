<template>
  <component :is="editor" :key="metadata.type + ':' + metadata.id" :metadata="display"
    :disabled="disabled" :preview-text="previewText" :query-command="queryCommand"
    v-model:configuration="configuration" v-model:template="template">
    <slot />
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { notificationRegistration } from './provider'
import { legacyNotificationLabels } from './legacy'
import NotificationFields from './NotificationFields.vue'
import type { NotificationConfigProps, NotificationValues } from './types'

const props = defineProps<NotificationConfigProps>()
const configuration = defineModel<NotificationValues>('configuration', { required: true })
const template = defineModel<Record<string, string>>('template', { required: true })

// 注册项只决定编辑方式，可选服务商与字段由调用方的服务端决定。
const { t } = useI18n()
const editor = computed(() => notificationRegistration(props.metadata)?.component ?? NotificationFields)
const display = computed(() => editor.value === NotificationFields
  ? legacyNotificationLabels(props.metadata, t) : props.metadata)
</script>
