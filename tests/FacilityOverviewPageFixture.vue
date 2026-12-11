<script setup lang="ts">
import { computed, watch } from 'vue'
import KvGrid from '../src/components/KvGrid/index.vue'
import ObjectMemberValue from '../src/components/ObjectOverview/ObjectMemberValue.vue'
import { useObjectCapabilities } from '../src/object-capability/useObjectCapabilities'
import { objectCapabilityId } from '../src/object-capability/metadata'
import type { ObjectPageProps } from '../src/types/object-page'
import { fixtureMembers, fixtureText } from './spaceProfileFixtures'

const props = defineProps<ObjectPageProps>()
const key = objectCapabilityId(fixtureMembers.facilityCount)
const { members, values, loading, failed, refresh } = useObjectCapabilities(computed(() => props.object), {
  selected: computed(() => [key]), active: computed(() => props.active && !props.preview),
})
const member = computed(() => members.value.find(member => objectCapabilityId(member.ref) === key))
watch(() => props.refreshKey, refresh)
</script>
<template>
  <a-spin :spinning="loading">
    <a-alert v-if="failed || values[key]?.status === 'failed'" type="warning" :message="fixtureText('loadFailed')" show-icon />
    <KvGrid v-else-if="member" :cols="1" cell-layout="inline">
      <div class="kv-cell"><dt>{{ member.name }}</dt><dd>
        <ObjectMemberValue :value="values[key]?.value" :member="member" :object="object" />
      </dd></div>
    </KvGrid>
  </a-spin>
</template>
