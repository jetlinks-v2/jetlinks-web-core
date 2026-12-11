export type WorkbenchCardSize = 's' | 'm' | 't' | 'l' | 'w' | 'x'

export type WorkbenchCardGroupKey = 'common' | 'overview' | 'other'

export interface WorkbenchCardItem {
  k: string
  z: WorkbenchCardSize
}

export interface WorkbenchViewConfig {
  id: string
  name: string
  cards: WorkbenchCardItem[]
}

export interface PackedWorkbenchCard {
  k: string
  z: WorkbenchCardSize
  r: number
  c: number
  w: number
  h: number
}

export interface PackedWorkbenchLayout {
  cards: PackedWorkbenchCard[]
  holes: Array<[number, number]>
  rows: number
}

export interface WorkbenchCardDefinition {
  key: string
  titleKey: string
  descKey: string
  icon: string
  group: WorkbenchCardGroupKey
  sizes: WorkbenchCardSize[]
  overviewWidget?: 'SaasResources' | 'SaasToday' | 'SaasRecent' | 'SaasQuotas' | 'Announcements'
}

export interface WorkbenchToastState {
  text: string
  undo?: () => void
}
