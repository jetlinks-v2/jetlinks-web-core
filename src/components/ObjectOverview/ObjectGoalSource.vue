<script setup lang="ts">
import { toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { PlusOutlined, RightOutlined } from '@ant-design/icons-vue'
import type { ObjectAssociationEndpoint, ObjectReference } from '../../object-capability/types'
import { useObjectGoals } from '../../object-capability/useObjectGoals'
import { goalRoleLabels, type GoalSummary } from '../../object-capability/objectGoals'
import ObjectReferenceDisplay from './ObjectReferenceDisplay.vue'
import { i18nText } from '../I18n/text'
import type { I18nMessages } from '../I18n/types'
import { objectOverviewMessages } from './messages'

const props = defineProps<{ object: ObjectReference; source: ObjectAssociationEndpoint }>()
const emit = defineEmits<{ open: [object: ObjectReference]; close: [] }>()
const { t, locale } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const { goals, navigation, failed, busy, cursor, load, navigate, opening, navigationFailed, canOpen } =
  useObjectGoals(toRef(props, 'object'), toRef(props, 'source'))
const colors = { achieved: 'success', missed: 'error', undecided: 'warning', notApplicable: 'default' }
async function visit(goal?: GoalSummary) {
  if (await navigate(goal)) emit('close')
}
</script>

<template>
  <section class="goal-source">
    <header>
      <strong>{{ navigation?.label || i18nText(source.query?.name, (source.query?.expands?.i18nMessages as I18nMessages | undefined)?.name, locale) || t('goalAgreements') }}</strong>
      <a-button v-if="navigation?.create && !failed && !busy" type="link" size="small" :disabled="opening" @click="visit()">
        <PlusOutlined />{{ t('newGoal') }}
      </a-button>
    </header>
    <p v-if="source.query?.expands?.snapshotMembership === true" class="goal-caption">{{ t('goalSnapshot') }}</p>
    <a-alert v-if="failed" type="warning" show-icon :message="t('goalsUnavailable')">
      <template #action><a-button type="link" @click="load()">{{ t('retry') }}</a-button></template>
    </a-alert>
    <template v-else>
      <a-alert v-if="navigationFailed" type="warning" show-icon :message="t('goalOpenFailure')" />
      <article v-for="goal in goals" :key="goal.identity">
        <header>
          <b>{{ goal.name }}</b>
          <a-button v-if="canOpen" type="link" size="small" :disabled="opening" @click="visit(goal)">
            {{ t('openBusinessPage') }}<RightOutlined />
          </a-button>
        </header>
        <p v-if="goal.name !== goal.requirement">{{ goal.requirement }}</p>
        <div class="goal-caption">
          <template v-if="goal.applicability !== 'pending'">
            <span v-for="label in goalRoleLabels(goal.roles, goal.result?.level)" :key="label">{{ t(label) }}</span>
          </template>
          <span v-if="goal.applicability === 'snapshot' && !source.query?.expands?.snapshotMembership">{{ t('goalSnapshot') }}</span>
          <span v-if="goal.time">{{ goal.time }}</span>
          <span v-if="goal.responsible">{{ t('goalResponsible', { name: goal.responsible }) }}</span>
        </div>
        <p v-if="goal.applicability === 'pending'" class="goal-caption">{{ t('goalPendingCheck') }}</p>
        <div v-else-if="goal.result" class="goal-progress">
          <span>{{ t('goalLevel_' + goal.result.level) }}</span>
          <span>{{ t('goalPhase_' + goal.result.phase) }}</span>
          <a-tag v-if="goal.result.verdict" :color="colors[goal.result.verdict]">{{ t((goal.result.level === 'contribution' ? 'contribution_' : 'goalVerdict_') + goal.result.verdict) }}</a-tag>
          <span v-if="goal.result.value">{{ goal.result.value }}</span>
          <span v-else-if="goal.result.amount != null">{{ goal.result.amount.toLocaleString(locale) }}{{ goal.result.unit }}</span>
          <span v-if="goal.result.periodStart != null && goal.result.periodEnd != null">
            {{ t('goalPeriod', { from: new Date(goal.result.periodStart).toLocaleString(locale), to: new Date(goal.result.periodEnd - 1).toLocaleString(locale) }) }}
          </span>
          <time v-if="goal.result.checkedAt != null">{{ t('goalChecked', { at: new Date(goal.result.checkedAt).toLocaleString(locale) }) }}</time>
        </div>
        <p v-else class="goal-caption">{{ t('termsOnly') }}</p>
        <div v-if="goal.evidence.length" class="goal-progress">
          <span>{{ t('goalEvidence') }}</span>
          <ObjectReferenceDisplay :value="{ items: goal.evidence, limited: false }" @open="emit('open', $event)" />
        </div>
      </article>
      <a-skeleton v-if="busy" :paragraph="{ rows: 2 }" active />
      <a-button v-else-if="cursor" type="link" @click="load(true)">{{ t('showMore') }}</a-button>
      <p v-else-if="!goals?.length" class="goal-caption">{{ t('noVisibleGoals') }}</p>
    </template>
  </section>
</template>

<style scoped>
.goal-source { min-width: 0; margin-bottom: 20px; overflow-wrap: anywhere; }
.goal-source header, .goal-progress, .goal-caption { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; }
.goal-source header { justify-content: space-between; }
.goal-source article { display: grid; gap: 8px; padding: 14px 0; border-bottom: 1px solid var(--ant-color-border-secondary, #eee); }
.goal-source article header { font-size: 15px; }
.goal-source p { margin: 0; }
.goal-caption, .goal-progress time { font-size: 13px; color: var(--ant-color-text-secondary, #667085); }
.goal-source > .goal-caption { padding: 12px 0; }
.goal-progress { font-size: 14px; }
</style>
