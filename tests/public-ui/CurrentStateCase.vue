<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ConditionFilter, { buildQueryFilter, decodeConditionFilterQuery, encodeConditionFilterQuery, type ConditionFilterTerm } from '../../src/components/ConditionFilter'
import { latestCatalogDurationFields, latestCatalogSchema } from '../../../modules/device-manager-ui/views/device/list/hooks/latestCatalogField'
import { collapseStateDurationTerms, expandStateDurationTerms, stateDurationColumn } from '../../../modules/device-manager-ui/views/device/list/hooks/latestStateDuration'
import type { ObjectCatalogEntry } from '../../src/api/relation-objects'

const { t, locale } = useI18n()
const column = `semantic.${'a'.repeat(64)}`
const entry: ObjectCatalogEntry = {
  id: 'a'.repeat(64), ownerKey: 'b'.repeat(32), definitionScope: 'type', thingType: 'device', thingId: null,
  memberKey: 'property/state', memberId: 'state', memberType: 'property', name: '连接状态', objectName: '设备', sourceKey: 'c'.repeat(64),
  metadata: {
    valueType: { type: 'enum', elements: [
      { value: 'online', text: '在线', textI18n: { en: 'Online', ja: 'オンライン' } },
      { value: 'offline', text: '离线', textI18n: { en: 'Offline', ja: 'オフライン' } },
    ] },
    expands: { valueSemantics: 'state', i18nMessages: { name: { en: 'Connection state', ja: '接続状態' } } },
  },
}
const fields = computed(() => [...latestCatalogDurationFields(column, entry, t), latestCatalogSchema(column, entry, t)])
const terms = ref<ConditionFilterTerm[]>([])
const query = computed(() => ({ terms: expandStateDurationTerms(buildQueryFilter(terms.value, fields.value).terms) }))
const restored = ref(false)
const preset = () => {
  terms.value = [{ column: stateDurationColumn(column, 'offline'), termType: 'gt', value: 86400000 }]
  restored.value = false
}
const share = () => {
  const encoded = encodeConditionFilterQuery(expandStateDurationTerms(terms.value), fields.value)
  history.replaceState(null, '', `${location.pathname}?q=${encodeURIComponent(encoded)}`)
  terms.value = collapseStateDurationTerms(decodeConditionFilterQuery(encoded, []))
  restored.value = true
}
const saved = new URLSearchParams(location.search).get('q')
if (saved) terms.value = collapseStateDurationTerms(decodeConditionFilterQuery(saved, []))
</script>

<template>
  <main>
    <h1>当前状态与持续时长</h1>
    <p>使用真实目录字段适配和公共条件编辑器；本页只验证条件输出，不访问业务数据。</p>
    <a-space><a-button @click="preset">离线超过 1 天</a-button><a-button @click="share">分享并恢复</a-button><a-button @click="terms = []">清空</a-button></a-space>
    <a-space><a-button @click="locale = 'zh'">中文</a-button><a-button @click="locale = 'en'">English</a-button><a-button @click="locale = 'ja'">日本語</a-button></a-space>
    <section><ConditionFilter v-model="terms" :fields="fields" /></section>
    <p v-if="restored" role="status">已从稳定字段引用恢复条件</p>
    <pre data-testid="current-state-query">{{ JSON.stringify(query, null, 2) }}</pre>
  </main>
</template>

<style scoped>
main { margin: 32px auto; max-width: 900px; padding: 20px; }
h1 { font-size: 22px; } section { margin: 24px 0; } pre { overflow: auto; background: #f5f5f5; padding: 16px; }
</style>
