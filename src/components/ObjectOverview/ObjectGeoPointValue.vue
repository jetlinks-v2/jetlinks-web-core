<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { geoPointValue } from '../../object-capability/geoPointValue'
import { objectOverviewMessages } from './messages'

const props = defineProps<{ value?: unknown }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const AMapComponent = defineAsyncComponent(() => import('../AMapComponent'))
const point = computed(() => {
  const value = geoPointValue(props.value)
  return value ? [value.lon, value.lat] : undefined
})
const mapOpen = ref(false)
let map: { setCenter(point: number[]): void } | undefined

function initializeMap(instance: { setCenter(point: number[]): void }) {
  map = instance
  if (point.value) map.setCenter(point.value)
}

watch(point, value => { if (mapOpen.value && map && value) map.setCenter(value) })
watch(mapOpen, open => { if (!open) map = undefined })
onBeforeUnmount(() => { map = undefined })
</script>

<template>
  <span v-if="point" class="object-geo-point-value">
    <span>{{ t('longitude') }}: {{ point[0] }}</span>
    <span>{{ t('latitude') }}: {{ point[1] }}</span>
    <a-button type="link" size="small" @click="mapOpen = true">{{ t('viewMap') }}</a-button>
    <a-modal v-model:open="mapOpen" :title="t('mapTitle')" :footer="null" :width="720" destroy-on-close>
      <div v-if="mapOpen" class="object-geo-point-value__map">
        <AMapComponent :AMapUI="false" @init="initializeMap">
          <el-amap-marker :position="point" />
        </AMapComponent>
      </div>
    </a-modal>
  </span>
</template>

<style scoped>
.object-geo-point-value {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
.object-geo-point-value__map {
  width: 100%;
  height: min(60vh, 480px);
}
</style>
