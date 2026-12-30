<template>
  <div
    class="card-grid-skeleton"
    :class="{
      'card-grid-skeleton--overlay': overlay,
      'card-grid-skeleton--fixed': Boolean(columns),
      'card-grid-skeleton--wide': Boolean(wideColumns),
    }"
    aria-hidden="true"
  >
    <div
      class="card-grid-skeleton__grid"
      :style="gridStyle"
    >
      <div
        v-for="index in count"
        :key="index"
        class="card-grid-skeleton__item"
      >
        <SkeletonImage
          class="card-grid-skeleton__media"
          :active="active"
          :style="{ height: cssSize(mediaHeight) }"
        />
        <Skeleton
          class="card-grid-skeleton__body"
          :active="active"
          :title="{ width: '68%' }"
          :paragraph="paragraphConfig"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, type CSSProperties } from 'vue'
import { Skeleton, SkeletonImage } from 'ant-design-vue'

defineOptions({ name: 'CardGridSkeleton' })

const props = withDefaults(defineProps<{
  count?: number
  columns?: number
  gridColumns?: number[]
  wideColumns?: number
  mediaHeight?: number | string
  paragraphRows?: number
  active?: boolean
  overlay?: boolean
}>(), {
  count: 8,
  columns: undefined,
  gridColumns: undefined,
  wideColumns: undefined,
  mediaHeight: 150,
  paragraphRows: 1,
  active: true,
  overlay: false,
})

const cssSize = (value: number | string) => typeof value === 'number' ? `${value}px` : value

// 与 JProTable useProTable 的容器断点一致：<=992 / <=1440 / <=1600 / >1600
const normalizedGridColumns = computed<[number, number, number, number]>(() => {
  const source = props.gridColumns?.length ? props.gridColumns : [2, 3, 4, 4]
  const arr = source.slice(0, 4)
  const fallback = arr[arr.length - 1] ?? 4
  while (arr.length < 4) arr.push(fallback)
  return arr as [number, number, number, number]
})

const gridStyle = computed<CSSProperties>(() => {
  if (props.columns) {
    return { gridTemplateColumns: `repeat(${props.columns}, minmax(0, 1fr))` }
  }
  const [sm, md, lg, xl] = normalizedGridColumns.value
  return {
    '--cgs-cols-sm': String(sm),
    '--cgs-cols-md': String(md),
    '--cgs-cols-lg': String(lg),
    '--cgs-cols-xl': String(xl),
    ...(props.wideColumns ? { '--cgs-cols-wide': String(props.wideColumns) } : {}),
  } as CSSProperties
})

const paragraphConfig = computed(() => ({
  rows: props.paragraphRows,
  width: props.paragraphRows === 1 ? ['44%'] : undefined,
}))
</script>

<style scoped lang="less">
.card-grid-skeleton {
  width: 100%;
  min-width: 0;
  container-type: inline-size;
}

.card-grid-skeleton--overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  overflow: hidden;
  background: transparent;
}

.card-grid-skeleton__grid {
  display: grid;
  width: 100%;
  grid-template-columns: repeat(var(--cgs-cols-xl, 4), minmax(0, 1fr));
  gap: var(--space-4);
  align-content: start;
}

.card-grid-skeleton__item {
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--r-3);
  background: var(--bg);
}

.card-grid-skeleton__media {
  width: 100%;
}

.card-grid-skeleton__media :deep(.ant-skeleton-image) {
  width: 100%;
  height: 100%;
  border-radius: 0;
}

.card-grid-skeleton__body {
  padding: var(--space-3);
}

.card-grid-skeleton__body :deep(.ant-skeleton-title) {
  margin-bottom: var(--space-2);
}

.card-grid-skeleton__body :deep(.ant-skeleton-paragraph) {
  margin: 0;
}

@container (max-width: 1600px) {
  .card-grid-skeleton:not(.card-grid-skeleton--fixed) .card-grid-skeleton__grid {
    grid-template-columns: repeat(var(--cgs-cols-lg, 4), minmax(0, 1fr));
  }
}

@container (max-width: 1440px) {
  .card-grid-skeleton:not(.card-grid-skeleton--fixed) .card-grid-skeleton__grid {
    grid-template-columns: repeat(var(--cgs-cols-md, 3), minmax(0, 1fr));
  }
}

@container (max-width: 992px) {
  .card-grid-skeleton:not(.card-grid-skeleton--fixed) .card-grid-skeleton__grid {
    grid-template-columns: repeat(var(--cgs-cols-sm, 2), minmax(0, 1fr));
  }
}

@container (min-width: 120rem) {
  .card-grid-skeleton--wide:not(.card-grid-skeleton--fixed) .card-grid-skeleton__grid {
    grid-template-columns: repeat(var(--cgs-cols-wide, 5), minmax(0, 1fr));
  }
}
</style>
