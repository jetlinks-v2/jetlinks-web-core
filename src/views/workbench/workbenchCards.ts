import type { Component } from 'vue'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import type {
  WorkbenchCardDefinition,
  WorkbenchCardGroupKey,
  WorkbenchCardItem,
} from './types'

export const WORKBENCH_CARD_GROUPS: readonly WorkbenchCardGroupKey[] = [
  'common',
  'overview',
  'other',
]

export const WORKBENCH_CARD_DEFINITIONS: Record<string, WorkbenchCardDefinition> = {
  kpi: {
    key: 'kpi',
    titleKey: 'projectWorkbench.cards.kpi.title',
    descKey: 'projectWorkbench.cards.kpi.desc',
    icon: 'DashboardOutlined',
    group: 'common',
    sizes: ['w', 'm'],
  },
  apps: {
    key: 'apps',
    titleKey: 'projectWorkbench.cards.apps.title',
    descKey: 'projectWorkbench.cards.apps.desc',
    icon: 'AppstoreOutlined',
    group: 'common',
    sizes: ['x', 'l', 'w', 'm'],
  },
  quick: {
    key: 'quick',
    titleKey: 'projectWorkbench.cards.quick.title',
    descKey: 'projectWorkbench.cards.quick.desc',
    icon: 'LinkOutlined',
    group: 'common',
    sizes: ['m', 's'],
  },
  saasRecent: {
    key: 'saasRecent',
    titleKey: 'projectWorkbench.cards.recent.title',
    descKey: 'projectWorkbench.cards.recent.desc',
    icon: 'HistoryOutlined',
    group: 'common',
    sizes: ['m', 't', 's'],
    overviewWidget: 'SaasRecent',
  },
  saasResources: {
    key: 'saasResources',
    titleKey: 'projectWorkbench.cards.resources.title',
    descKey: 'projectWorkbench.cards.resources.desc',
    icon: 'ClusterOutlined',
    group: 'overview',
    sizes: ['m', 'w', 'l'],
    overviewWidget: 'SaasResources',
  },
  saasToday: {
    key: 'saasToday',
    titleKey: 'projectWorkbench.cards.today.title',
    descKey: 'projectWorkbench.cards.today.desc',
    icon: 'LineChartOutlined',
    group: 'overview',
    sizes: ['m', 'w'],
    overviewWidget: 'SaasToday',
  },
  saasQuotas: {
    key: 'saasQuotas',
    titleKey: 'projectWorkbench.cards.quotas.title',
    descKey: 'projectWorkbench.cards.quotas.desc',
    icon: 'PieChartOutlined',
    group: 'overview',
    sizes: ['m', 'l'],
    overviewWidget: 'SaasQuotas',
  },
  announcements: {
    key: 'announcements',
    titleKey: 'projectWorkbench.cards.announcements.title',
    descKey: 'projectWorkbench.cards.announcements.desc',
    icon: 'NotificationOutlined',
    group: 'other',
    sizes: ['m', 't', 's'],
    overviewWidget: 'Announcements',
  },
}

export const getDefaultViewCards = (viewId: string): WorkbenchCardItem[] => {
  if (viewId === 'v1') {
    return [
      { k: 'kpi', z: 'w' },
      { k: 'apps', z: 'x' },
    ]
  }
  if (viewId === 'v2') {
    return [
      { k: 'saasResources', z: 'm' },
      { k: 'saasToday', z: 'm' },
      { k: 'saasRecent', z: 'm' },
      { k: 'announcements', z: 'm' },
      { k: 'quick', z: 'm' },
      { k: 'saasQuotas', z: 'm' },
    ]
  }
  return [
    { k: 'apps', z: 'm' },
    { k: 'saasRecent', z: 's' },
    { k: 'quick', z: 's' },
  ]
}

export const resolveAiDialogueComponent = (): Component | undefined => (
  moduleRegistry.getResourceItem<Component>('jetlinks-ai-ui', 'components', 'AiDialogueWorkspace')
)

export const resolveOverviewKpiComponent = (): Component | undefined => (
  moduleRegistry.getResourceItem<Component>('authentication-manager-ui', 'components', 'WorkbenchKpiCard')
)

export const resolveOverviewWidgetHostComponent = (): Component | undefined => (
  moduleRegistry.getResourceItem<Component>('authentication-manager-ui', 'components', 'WorkbenchOverviewWidgetHost')
)
