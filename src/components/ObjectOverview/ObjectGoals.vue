<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ReloadOutlined } from '@ant-design/icons-vue'
import JlDrawerShell from '../JlDrawerShell/index.vue'
import type { ObjectReference } from '../../object-capability/types'
import { useGoalSources } from '../../object-capability/useObjectGoals'
import { objectOverviewMessages } from './messages'
import ObjectGoalSource from './ObjectGoalSource.vue'

defineProps<{ object: ObjectReference }>()
const emit = defineEmits<{ open: [object: ObjectReference]; close: [] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const { sources, failed, busy, discover } = useGoalSources()
</script>

<template>
  <JlDrawerShell open :title="t('goals')" :sub="object.name || t('currentObject')" :width="580" icon="AimOutlined"
                 @update:open="!$event && emit('close')">
    <template #head-extra>
      <a-button type="text" :aria-label="t('goalRefresh')" :loading="busy" @click="discover"><ReloadOutlined /></a-button>
    </template>
    <a-skeleton v-if="busy" active />
    <a-alert v-else-if="failed" type="warning" show-icon :message="t('goalsUnavailable')">
      <template #action><a-button type="link" @click="discover">{{ t('retry') }}</a-button></template>
    </a-alert>
    <a-empty v-else-if="!sources.length" :description="t('noGoalSource')" />
    <template v-else>
      <ObjectGoalSource v-for="source in sources" :key="source.ownerType" :object="object" :source="source"
                        @open="emit('open', $event)" @close="emit('close')" />
    </template>
  </JlDrawerShell>
</template>
