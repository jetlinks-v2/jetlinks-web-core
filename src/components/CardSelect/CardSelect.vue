<template>
  <div class="j-card-panel" :class="{ 'no-column': noColumn }">
    <CardTemplate v-slot="{ item }">
      <div
        class="j-card-item"
        :class="[type, float, { active: selected.includes(item.value), disabled: disabled || item.disabled }]"
        @click="select(item)"
      >
        <div class="j-card-title-warp">
          <div class="title">
            <slot name="title" :title="item.label" :option="item">
              <Ellipsis>{{ item.label }}</Ellipsis>
            </slot>
          </div>
          <div v-if="item.subLabel && showSubLabel" class="sub-title">
            <slot name="subLabel" :sub-label="item.subLabel" :option="item">{{ item.subLabel }}</slot>
          </div>
        </div>
        <div v-if="showImage" class="j-card-image">
          <slot name="image" :image="item.iconUrl" :option="item">
            <a-avatar class="icon box-shadow" :src="getFileReadUrl(item.iconUrl)" />
          </slot>
        </div>
      </div>
    </CardTemplate>
    <a-row v-if="!noColumn" :gutter="[16, 16]">
      <a-col v-for="item in options" :key="item.value" :span="24 / column">
        <CardItem :item="item" />
      </a-col>
    </a-row>
    <template v-else>
      <CardItem v-for="item in options" :key="item.value" :item="item" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { createReusableTemplate } from '@vueuse/core'
import Ellipsis from '../base/Ellipsis'
import { useIconCardSelect, type IconCardOption, type IconCardProps } from './useIconCardSelect'

defineOptions({ name: 'IconCardSelect' })
const props = withDefaults(defineProps<IconCardProps>(), {
  type: 'horizontal', float: 'left', options: () => [], column: 3, showImage: true, showSubLabel: true
})
const emit = defineEmits(['update:value', 'change', 'select'])
const [CardTemplate, CardItem] = createReusableTemplate<{ item: IconCardOption }>()
const { selected, select } = useIconCardSelect(props, emit)
</script>

<style scoped>
.j-card-panel .j-card-item {
  border: 1px solid var(--jet-theme-border-secondary, var(--line-strong));
  border-radius: var(--r-1);
  cursor: pointer;
  color: var(--jet-theme-text, var(--ink-1));
  display: flex;
  width: 100%;
  gap: var(--space-3);
}
.j-card-panel .j-card-item .j-card-title-warp {
  flex: 1 1 auto;
  max-width: 100%;
}
.j-card-panel .j-card-item .j-card-title-warp .title {
  word-break: keep-all;
  width: 100%;
}
.j-card-panel .j-card-item.vertical {
  flex-direction: column-reverse;
  padding: 1.375rem 0.25rem;
  align-items: center;
}
.j-card-panel .j-card-item.vertical .j-card-image {
  margin-bottom: var(--space-1);
}
.j-card-panel .j-card-item.horizontal {
  padding: var(--space-5);
}
.j-card-panel .j-card-item .sub-title {
  color: color-mix(in srgb, var(--ink-1) 24%, transparent);
}
.j-card-panel .j-card-item.right {
  flex-direction: row-reverse;
}
.j-card-panel.no-column {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
}
.j-card-panel.no-column .j-card-item {
  min-width: 2.25rem;
  width: unset;
}
.j-card-panel.no-column .j-card-item.vertical {
  padding: 0.875rem 1rem;
}
.j-card-panel .active {
  border: 1px solid var(--jet-theme-primary, var(--accent)) !important;
}
.j-card-panel .disabled {
  cursor: not-allowed;
  opacity: 0.75;
}</style>
