import type { ObjectSpec, VariableObjectSpec, RelationSpec, RelationInfo, RelationObjectType } from '../../types/relation'

export interface RelationSelectorOrigin {
  key: string
  label: string
  root: Omit<VariableObjectSpec, 'related'>
}

export interface RelationSelectorOptions {
  origins: RelationSelectorOrigin[]
  /** 缺省允许任意终点；空数组表示当前调用方没有可选终点。 */
  targetTypes?: string[]
  /** 已授权的候选图。distance 是从该类型到可选终点的最少剩余跳数。 */
  scope?: ReadonlyMap<string, RelationObjectType & { relations: RelationInfo[]; distance: number; rootOnly?: boolean }>
  /** 已核验当前选择不可用，仍允许沿关系继续查找。 */
  excludeSelected?: boolean
  /** 仅限制路径跳数，不改变已保存路径。 */
  maxSteps?: number
  /** 在已授权的完整模型上按目标推荐路径。显式路径始终优先。 */
  navigation?: { members: readonly import('../../object-capability/types').ObjectMember[]; preview?: boolean }
}

export interface RelationSelectorCatalog {
  types(): Promise<RelationObjectType[]>
  relations(type: string): Promise<RelationInfo[]>
  paths?(type: string, targetType: string, depth: number): Promise<{
    paths: { steps: { relation: string; targetType: string; reverse: boolean }[] }[]; limited: boolean
  }>
  resolve?(spec: ObjectSpec): Promise<{ objects: { type: string; id: string }[]; limited: boolean }>
}

export type RelationStep = Omit<RelationSpec, 'next'>
export type { ObjectSpec, VariableObjectSpec, RelationSpec, RelationInfo, RelationObjectType }
