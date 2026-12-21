<script setup lang="ts">
import { ref, watch } from 'vue'
import { AimOutlined } from '@ant-design/icons-vue'
import { useI18n } from 'vue-i18n'
import type { ObjectReference } from '../../object-capability/types'
import { objectOverviewMessages } from './messages'
import ObjectGoals from './ObjectGoals.vue'

const props = defineProps<{ object: ObjectReference; disabled?: boolean; compact?: boolean }>()
const emit = defineEmits<{ open: [object: ObjectReference] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const visible = ref(false)
watch([() => props.object.type, () => props.object.id, () => props.disabled], () => { visible.value = false })
</script>

<template>
  <a-button type="text" size="small" :disabled="disabled" :aria-label="t('goals')" :title="t('goals')" @click="visible = true">
    <AimOutlined /><template v-if="!compact">{{ t('goals') }}</template>
  </a-button>
  <ObjectGoals v-if="visible && !disabled" :object="object" @close="visible = false" @open="visible = false; emit('open', $event)" />
</template>
