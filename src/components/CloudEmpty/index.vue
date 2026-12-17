<template>
  <div
    class="cloud-empty"
    :class="[`cloud-empty--${type}`, { 'cloud-empty--headed': heading }]"
    :style="style"
  >
    <a-empty
      :description="!hasSearch && (heading || $slots.description) ? undefined : resolvedDescription"
      :image="emptyImage"
      :image-style="mergedImageStyle"
    >
      <template v-if="!hasSearch && (heading || $slots.description)" #description>
        <div v-if="heading" class="cloud-empty__heading">{{ heading }}</div>
        <slot name="description">
          <p v-if="description" class="cloud-empty__body">{{ description }}</p>
        </slot>
      </template>
      <slot v-if="showEmptyCreate" />
      <slot v-else name="search-action" />
    </a-empty>
  </div>
</template>

<script setup lang="ts">
import type { PropType, StyleValue } from 'vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEmptyCreateState } from '../../hooks/useEmptyCreateState'
import type { EmptyCreateSearch } from '../../hooks/useEmptyCreateState'
import emptyImg from '@jetlinks-web-core/assets/components/empty.svg'
import bigEmptyImg from '@jetlinks-web-core/assets/components/big-empty.svg'

defineOptions({ name: 'CloudEmpty' })

type CloudEmptyType = 'default' | 'page' | 'compact'

const props = defineProps({
  type: {
    type: String as PropType<CloudEmptyType>,
    default: 'default'
  },
  heading: {
    type: String,
    default: ''
  },
  description: {
    type: String,
    default: ''
  },
  // 仅传当前集合已生效的用户搜索；接口固定条件由调用方排除。
  search: {
    // String 先于 Boolean，避免 Vue 将空关键词 '' 转换为 true。
    type: [String, Boolean, Array] as PropType<EmptyCreateSearch>,
    default: false
  },
  searchName: {
    type: String,
    default: ''
  },
  style: {
    type: [String, Object, Array] as PropType<StyleValue>,
    default: undefined
  },
  imageStyle: {
    type: Object as PropType<Record<string, string | number>>,
    default: undefined
  }
})

const { t } = useI18n()

const defaultDescription = computed(() => t('components.CloudEmpty.description'))
const { hasSearch, showEmptyCreate } = useEmptyCreateState(() => props.search)
const resolvedDescription = computed(() => hasSearch.value
  ? t('components.CloudEmpty.searchEmpty', { name: props.searchName })
  : props.description || defaultDescription.value)

const emptyImage = computed(() => props.type === 'page' ? bigEmptyImg : emptyImg)

const defaultImageStyle = computed(() => ({
  height: props.type === 'page' ? '180px' : props.type === 'compact' ? '64px' : '60px'
}))

const mergedImageStyle = computed(() => ({
  ...defaultImageStyle.value,
  ...props.imageStyle
}))
</script>

<style lang="less" scoped>
.cloud-empty {
  width: 100%;
  text-align: center;
}

.cloud-empty--headed.cloud-empty--default {
  padding-block: var(--space-8, 32px);
}

.cloud-empty--page {
  padding: var(--space-10) 0;
}

.cloud-empty__heading {
  color: var(--jet-theme-text, #1f1f1f);
  font-size: var(--fs-16, 16px);
  font-weight: 600;
}

.cloud-empty__body {
  max-inline-size: 36rem;
  margin: var(--space-2, 8px) auto 0;
  color: var(--jet-theme-text-secondary, #595959);
  line-height: 1.7;
  overflow-wrap: anywhere;
}

:deep(.ant-empty-image img) {
  max-width: 100%;
  pointer-events: none;
}

:deep(.ant-empty-description) {
  color: var(--jet-theme-text-description);
}
</style>
