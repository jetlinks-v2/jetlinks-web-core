<template>
  <div class="jetlinks-table-group-error-warp">
    {{ item.label }} ({{ item.effective }})
    <a-tooltip
      v-if="error"
      color="#ffffff"
      :arrow-point-at-center="true"
      :get-popup-container="getContainer"
    >
      <template #title>
        <span style="color: #1d2129">{{ locale.Group.validate }}</span>
      </template>
      <div class="jetlinks-table-group-error-target" />
    </a-tooltip>
  </div>
</template>

<script setup lang="ts">
import { useLocaleReceiver } from '../LocaleReciver'
import type { Group } from './useGroups'
defineProps<{ item: Group; error: boolean; getContainer: (node: HTMLElement) => HTMLElement }>()
const [locale] = useLocaleReceiver('EditTable')
</script>
