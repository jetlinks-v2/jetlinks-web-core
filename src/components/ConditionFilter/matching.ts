export enum ConditionMatchRank { Exact, Prefix, Contains, None }

/** 按匹配程度比较，候选原有顺序负责同等匹配时的优先级。 */
export const getConditionMatchRank = (keyword: string, texts: unknown[]): ConditionMatchRank => {
  const query = keyword.trim().toLocaleLowerCase()
  if (!query) return ConditionMatchRank.None
  return texts.reduce<ConditionMatchRank>((best, text) => {
    const value = String(text ?? '').trim().toLocaleLowerCase()
    const rank = value === query ? ConditionMatchRank.Exact : value.startsWith(query)
      ? ConditionMatchRank.Prefix : value.includes(query) ? ConditionMatchRank.Contains : ConditionMatchRank.None
    return Math.min(best, rank)
  }, ConditionMatchRank.None)
}
