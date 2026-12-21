/** 对象类型词与目录策略分别读取。调用方只传入当前用户已获授权的类型。 */
interface ObjectDeclaration {
  expands?: { semanticTypes?: unknown; catalogVisible?: unknown; [key: string]: unknown }
}

const recordTerms = new Set(['record', 'observation', 'event', 'activity', 'result'])

function roles(type: ObjectDeclaration): string[] | undefined {
  const value = type.expands?.semanticTypes
  if (value == null) return []
  return Array.isArray(value) && value.every(term => typeof term === 'string' && term.trim())
    ? value : undefined
}

/** 缺词和仅含未知词的旧类型保留原入口。缺失目标和异常结构不能成为候选。 */
export function isResourceType(type?: ObjectDeclaration): boolean {
  if (!type) return false
  const terms = roles(type)
  return !!terms && (terms.includes('resource') || !terms.some(term => recordTerms.has(term)))
}

/** 同一类型可同时出现在资源与记录视图，隐藏独立目录不会改变记录语义。 */
export function isRecordType(type?: ObjectDeclaration): boolean {
  return !!type && !!roles(type)?.some(term => recordTerms.has(term))
}

export function isResourceEntry(type?: ObjectDeclaration): boolean {
  return type?.expands?.catalogVisible !== false && isResourceType(type)
}

type SubjectDeclaration = ObjectDeclaration & { id: string }

/** 范围可以开放记录和独立实例，但不能使非法的声明生效。 */
function validInScope(type: SubjectDeclaration, scope?: readonly string[]): boolean {
  return roles(type) !== undefined && (!scope?.length || scope.includes(type.id))
}

/** 未指定范围时沿用资源候选。完整成员引用、旧绑定回显单独读取。 */
export function isBusinessSubjectCandidate(type: SubjectDeclaration, scope?: readonly string[]): boolean {
  if (type.expands?.catalogVisible === false) return false
  return scope?.length ? validInScope(type, scope) : isResourceType(type)
}

/** 独立实例可有专用入口，仍须出现在当前来源目录并符合适用范围。 */
export function businessSubjectTypes<T extends SubjectDeclaration>(
  types: readonly T[], scope: readonly string[] | undefined, ownType: string
): T[] {
  const own = types.find(type => type.id === ownType && validInScope(type, scope))
  const others = types.filter(type => type.id !== ownType && isBusinessSubjectCandidate(type, scope))
  return own ? [own, ...others] : others
}
