<script setup lang="ts">
import { computed, watch } from 'vue'
import EntityFormExtensions from '../src/entity-form/EntityFormExtensions.vue'
import { bindEntityProperties } from '../src/entity-form/model'
import { useObjectCapabilities } from '../src/object-capability/useObjectCapabilities'
import { objectCapabilityId } from '../src/object-capability/metadata'
import type { ObjectPageProps } from '../src/types/object-page'
import type { FormPropertyMetadata } from '../src/components/Form/metadata'
import { fixtureMembers, fixtureText } from './spaceProfileFixtures'

const props = defineProps<ObjectPageProps>()
const key = objectCapabilityId(fixtureMembers.facilityCount)
const { members, values, loading, failed, refresh } = useObjectCapabilities(computed(() => props.object), {
  selected: computed(() => [key]), active: computed(() => props.active && !props.preview),
})
const fields = computed(() => members.value.filter(member => objectCapabilityId(member.ref) === key)
  .map(member => member.metadata as FormPropertyMetadata))
const bindings = computed(() => bindEntityProperties(fields.value, props.object.id))
const data = computed(() => ({ [fixtureMembers.facilityCount.id]: values.value[key]?.value }))
watch(() => props.refreshKey, refresh)
</script>
<template>
  <a-spin :spinning="loading">
    <a-alert v-if="failed || values[key]?.status === 'failed'" type="warning" :message="fixtureText('loadFailed')" show-icon />
    <EntityFormExtensions v-else point="entity:space:information" mode="update" :bindings="bindings" :values="data"
      :context="{ subject: object }" readonly :show-actions="false" hide-single-section-title field-layout="inline" />
  </a-spin>
</template>
