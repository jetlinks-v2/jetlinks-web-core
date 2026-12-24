<template>
  <a-modal open :title="t('mappingTitle')" :closable="!saving" :mask-closable="false" :keyboard="!saving"
    @cancel="emit('close')" @ok="submit()" :ok-text="t('saveMapping')" :ok-button-props="{ disabled: !sourceId || error }"
    :confirm-loading="saving" :cancel-button-props="{ disabled: saving }">
    <a-form layout="vertical" :disabled="saving">
      <a-form-item v-if="types.length > 1" :label="t('businessType')">
        <a-select v-model:value="type" :options="types" :field-names="{ label: 'name', value: 'id' }" />
      </a-form-item>
      <a-alert v-if="error" type="error" show-icon :message="t('mappingFailed')">
        <template #action><a-button type="link" @click="refresh++">{{ t('retry') }}</a-button></template>
      </a-alert>
      <a-spin v-else-if="loading" />
      <template v-else-if="data && members.length">
        <a-form-item :label="t('standardMember')">
          <a-select v-model:value="memberId" show-search option-filter-prop="label" :options="members" />
        </a-form-item>
        <a-form-item v-if="memberId" :label="t('mappedSource')">
          <span v-if="active">{{ active.source.objectId }} · {{ active.source.memberId }}</span>
          <span v-else>—</span>
          <a-tag v-if="active && !direct">{{ t('fromTemplate') }}</a-tag>
          <a-popconfirm v-if="direct" :title="t('clearMappingHint')" @confirm="submit(true)">
            <a-button size="small" type="link" danger>{{ t('clearMapping') }}</a-button>
          </a-popconfirm>
        </a-form-item>
        <a-form-item v-if="target.source && memberId" :label="t('sourceMember', { name: target.source.name || target.source.id })">
          <a-select v-model:value="sourceId" :not-found-content="t('noCompatibleSource')" show-search option-filter-prop="label" :options="sources" />
        </a-form-item>
        <a-typography-text v-else-if="!target.source" type="secondary">{{ t('chooseMappingSource') }}</a-typography-text>
      </template>
      <a-empty v-else-if="data" :description="t('noMappingMembers')" />
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { MappingTarget, MappingType, MappingRequest } from '../../object-capability/modelMapping'
import { useObjectModelMapping } from '../../object-capability/useObjectModelMapping'

const props = defineProps<{ target: MappingTarget; types: MappingType[]; request: MappingRequest }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const { t: translate } = useI18n()
const t = (key: string, values = {}) => translate('components.ObjectModelMapping.' + key, values)
const { type, data, members, memberId, sources, sourceId, direct, active, submit, saving, loading, error, refresh }
  = useObjectModelMapping(props, () => emit('saved'))
</script>
