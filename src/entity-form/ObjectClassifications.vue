<script setup lang="ts">
import { computed, toRef } from 'vue'
import { Alert, Button, Select, Space, Spin, Tag } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import SelectOption from '../components/SelectOption/index.vue'
import { useObjectClassifications, type ClassificationSource } from './useObjectClassifications'

const props = defineProps<{
  id: string
  source: ClassificationSource
  writable?: boolean
  beforeChange?: () => Promise<boolean>
}>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { label: '分类', empty: '未分类', choose: '选择分类', edit: '编辑', save: '保存', cancel: '取消', retry: '重新加载', leave: '放弃尚未保存的分类修改？' },
  en: { label: 'Classification', empty: 'Unclassified', choose: 'Select classification', edit: 'Edit', save: 'Save', cancel: 'Cancel', retry: 'Reload', leave: 'Discard unsaved classification changes?' },
  ja: { label: '分類', empty: '未分類', choose: '分類を選択', edit: '編集', save: '保存', cancel: 'キャンセル', retry: '再読み込み', leave: '未保存の分類の変更を破棄しますか？' },
} })
const { current, draft, editing, loading, saving, error, dirty, names, load, cancel, select, save } =
  useObjectClassifications(toRef(props, 'id'), toRef(props, 'source'), computed(() => !!props.writable))
const options = computed(() => current.value?.options.map(({ id, name, description }) =>
  ({ value: id, label: name, description })) ?? [])
function beforeLeave() {
  return !saving.value && (!dirty.value || window.confirm(t('leave')))
}
async function submit() {
  if (await save(props.beforeChange)) emit('saved')
}
defineExpose({ beforeLeave })
</script>

<template>
  <Spin v-if="loading" size="small" />
  <div v-else-if="options.length || error" class="object-classifications">
    <Space v-if="current && options.length" wrap>
      <span class="object-classifications__label"><slot name="label">{{ t('label') }}</slot></span>
      <template v-if="editing && writable">
        <Select class="object-classifications__select" :aria-label="t('choose')" :placeholder="t('choose')"
          :mode="current.multiple ? 'multiple' : undefined" allow-clear show-search option-filter-prop="label"
          :options="options" :value="current.multiple ? draft : draft[0]" :disabled="saving"
          @update:value="select">
          <template #option="{ label, description }"><SelectOption :label="label" :description="description" /></template>
        </Select>
        <Button type="primary" size="small" :loading="saving" :disabled="!dirty" @click="submit">{{ t('save') }}</Button>
        <Button size="small" :disabled="saving" @click="cancel">{{ t('cancel') }}</Button>
      </template>
      <template v-else>
        <span v-if="!names.length">{{ t('empty') }}</span>
        <Tag v-for="(name, index) in names" :key="index">{{ name }}</Tag>
        <Button v-if="writable" type="link" size="small" @click="editing = true">{{ t('edit') }}</Button>
      </template>
    </Space>
    <Alert v-if="error" type="warning" show-icon :message="error">
      <template #action><Button size="small" @click="beforeLeave() && load()">{{ t('retry') }}</Button></template>
    </Alert>
  </div>
</template>

<style scoped>
.object-classifications { display: grid; gap: 8px; margin-block: 12px }
.object-classifications__label { color: var(--jet-theme-text-secondary, var(--text-color-secondary, #4e5969)) }
.object-classifications__select { width: min(300px, 60vw) }
</style>
