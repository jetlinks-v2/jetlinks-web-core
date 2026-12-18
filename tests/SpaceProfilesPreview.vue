<script setup lang="ts">
import { computed, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import ObjectExtensionFields from '../src/entity-form/ObjectExtensionFields.vue'
import ObjectBusinessProfiles from '../src/components/ObjectPage/ObjectBusinessProfiles.vue'
import ObjectPageHost from '../src/components/ObjectPage/ObjectPageHost.vue'
import ContentPanel from '../src/components/ContentPanel/index.vue'
import DetailHeader from '../src/components/DetailHeader/index.vue'
import { useObjectCapabilities } from '../src/object-capability/useObjectCapabilities'
import { objectCapabilityId } from '../src/object-capability/metadata'
import type { ObjectBusinessProfile, ObjectBusinessProfileSource } from '../src/object-capability/business-profiles'
import type { ObjectReference } from '../src/object-capability/types'
import { fixtureRequest, fixtureMembers, fixturePages, fixtureText } from './spaceProfileFixtures'

const source: ObjectBusinessProfileSource = {
  list: async object => (await fixtureRequest<ObjectBusinessProfile[]>(`/spaces/${encodeURIComponent(object.id)}/profiles`))
    .map(profile => ({ ...profile, object: { ...profile.object, name: object.name } })),
  async patch(object, profile, patch) {
    if (!profile.typeBinding) throw new Error('This view uses its original business actions')
    const saved = await fixtureRequest<{ revision: number; values: Record<string, unknown> }>(`/spaces/${encodeURIComponent(object.id)}/profiles/${encodeURIComponent(profile.typeBinding.businessTypeId)}`, 'PATCH', {
      expectedRevision: profile.typeBinding.revision, changes: patch.customFields,
    })
    return { revision: saved.revision, values: { customFields: saved.values } }
  },
}
const target = { type: 'space', id: new URLSearchParams(location.search).get('space') || 'community' }
const nameKey = objectCapabilityId(fixtureMembers.spaceName), addressKey = objectCapabilityId(fixtureMembers.spaceAddress)
const { values, loading, failed } = useObjectCapabilities(computed(() => target), {
  selected: computed(() => [nameKey, addressKey]),
})
const object = computed(() => ({ ...target, name: typeof values.value[nameKey]?.value === 'string' ? values.value[nameKey].value as string : undefined }))
const address = computed(() => values.value[addressKey]?.value)
const fields = ref<InstanceType<typeof ObjectExtensionFields>>()
const profiles = ref<InstanceType<typeof ObjectBusinessProfiles>>()
const page = ref<InstanceType<typeof ObjectPageHost>>()
const writable = ['admin', 'space-editor'].includes(new URLSearchParams(location.search).get('role') || 'admin')
const overview = new URLSearchParams(location.search).get('page') === 'overview'
const opened = ref<ObjectReference>()
async function refresh() { if (overview) page.value?.refresh(); else { await fields.value?.refresh(); await profiles.value?.refresh() } }
</script>
<template>
  <a-config-provider :locale="zhCN">
    <main class="space-profiles-preview">
      <ContentPanel class="space-profiles-preview__surface" :padding="24" bordered>
        <template #title><DetailHeader :title="object.name || fixtureText('title')" variant="summary">
          <template v-if="overview" #description>{{ fixtureText('facility') }}</template>
          <template #actions><a-button @click="refresh">{{ fixtureText('refresh') }}</a-button></template>
          <template v-if="address" #meta>{{ address }}</template>
        </DetailHeader></template>
        <a-alert v-if="failed || values[nameKey]?.status === 'failed'" type="warning" :message="fixtureText('loadFailed')" show-icon />
        <a-skeleton v-else-if="loading || values[nameKey]?.status !== 'ready'" active />
        <template v-else>
          <ObjectExtensionFields v-if="!overview" ref="fields" type="space" :id="object.id" :writable="writable" />
          <ObjectPageHost v-if="overview" ref="page" :page-ref="fixturePages.facility" :object="object" />
          <ObjectBusinessProfiles v-else ref="profiles" :object="object" :source="source" appearance="sections" @open="opened = $event" />
        </template>
      </ContentPanel>
      <a-drawer :open="!!opened" :title="opened?.name || fixtureText('detail')" width="min(640px, 100vw)" destroy-on-close @close="opened = undefined">
        <ObjectPageHost v-if="opened" :page-ref="fixturePages.fireDetail" :object="opened" />
      </a-drawer>
    </main>
  </a-config-provider>
</template>
<style scoped>
.space-profiles-preview { max-width:1000px; margin:var(--space-6) auto; padding:0 var(--space-4) var(--space-8); }
.space-profiles-preview__surface { height:auto; overflow:visible; }
.space-profiles-preview__surface > :deep(.content-panel__header) { display:block; margin-bottom:0; padding-bottom:var(--space-5); border-bottom:1px solid var(--line); }
</style>
