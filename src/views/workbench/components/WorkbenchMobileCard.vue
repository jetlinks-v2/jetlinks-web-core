<template>
  <WorkbenchCard :header="headerConfig" @hide="emit('hide')">
    <div class="wb2-mobile">
      <svg
        class="wb2-mobile__qr"
        width="96"
        height="96"
        viewBox="-6 -6 96 96"
        role="img"
        :aria-label="$t('projectWorkbench.mobile.qrAria')"
      >
        <rect x="-6" y="-6" width="96" height="96" fill="#ffffff" />
        <rect
          v-for="cell in qrCells"
          :key="`${cell.x}-${cell.y}`"
          :x="cell.x * 4"
          :y="cell.y * 4"
          width="3.4"
          height="3.4"
          rx="1"
          fill="#1f2329"
        />
        <g v-for="corner in finderCorners" :key="`${corner.x}-${corner.y}`">
          <rect :x="corner.x * 4" :y="corner.y * 4" width="28" height="28" rx="6" fill="#1f2329" />
          <rect :x="(corner.x + 1) * 4" :y="(corner.y + 1) * 4" width="20" height="20" rx="4" fill="#ffffff" />
          <rect :x="(corner.x + 2) * 4" :y="(corner.y + 2) * 4" width="12" height="12" rx="2" fill="#1f2329" />
        </g>
      </svg>

      <div class="wb2-mobile__info">
        <b>{{ $t('projectWorkbench.mobile.appName') }}</b>
        <span>{{ $t('projectWorkbench.mobile.desc') }}</span>
        <span class="wb2-mobile__stores">{{ $t('projectWorkbench.mobile.stores') }}</span>
      </div>
    </div>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import { buildStaticQrCells } from '../services/workbenchHelpers'

defineOptions({ name: 'WorkbenchMobileCard' })

const props = withDefaults(defineProps<{
  seed?: string
}>(), {
  seed: 'jetlinks-cloud-mobile',
})

const emit = defineEmits<{
  hide: []
}>()

const { t: $t } = useI18n()

const finderCorners = [
  { x: 0, y: 0 },
  { x: 14, y: 0 },
  { x: 0, y: 14 },
]

const qrCells = computed(() => buildStaticQrCells(props.seed))

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'MobileOutlined',
  title: $t('projectWorkbench.mobile.title'),
  hideable: true,
  hideLabel: $t('projectWorkbench.common.hideBlock', { name: $t('projectWorkbench.blocks.mobile') }),
}))
</script>
