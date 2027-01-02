import { nextTick, onUnmounted, watch, type Ref } from 'vue'
import type {
  ConditionFilterTerm,
  ConditionFilterChangePayload,
  ConditionFilterLegacySearchPayload,
  ConditionFilterSubmitOptions
} from './types'
import { cloneTerms, isSameTerms } from './utils'

interface Submission {
  fieldsBlocked: Readonly<Ref<boolean>>
  termsModel: Ref<ConditionFilterTerm[]>
  hasTermValue: (term: ConditionFilterTerm) => boolean
  payload: Readonly<Ref<ConditionFilterChangePayload>>
  emit: {
    (event: 'change', value: ConditionFilterChangePayload): void
    (event: 'search', value: ConditionFilterLegacySearchPayload): void
  }
}

/** 首次回填后再记录快照。兼容旧 search 分组与 change 查询的提交时机。 */
export function useConditionSubmission({
  fieldsBlocked,
  termsModel,
  hasTermValue,
  payload,
  emit
}: Submission) {
  const autoSearchDelay = 260
  let autoSearchTimer: number | undefined
  let autoSearchSource: ConditionFilterSubmitOptions['source']
  let lastSearchTerms: ConditionFilterTerm[] | undefined
  // 同一轮更新中确认动作优先于连续输入，最终只提交一次完整条件。
  const markSearchSource = (source: ConditionFilterSubmitOptions['source'] = 'commit') => {
    if (autoSearchSource !== 'commit') autoSearchSource = source
  }

  const emitSearch = () => {
    if (fieldsBlocked.value) return
    if (autoSearchTimer) {
      window.clearTimeout(autoSearchTimer)
      autoSearchTimer = undefined
    }

    const changePayload: ConditionFilterChangePayload = {
      terms: cloneTerms(payload.value.terms, { stripKey: true }),
      filter: {
        terms: cloneTerms(payload.value.filter.terms, { stripKey: true })
      },
      where: payload.value.where
    }

    lastSearchTerms = cloneTerms(changePayload.terms, { stripKey: true })
    emit('change', changePayload)
    // 旧 Search 以一个根分组传递条件，保留形状以便页面只替换组件标签。
    emit('search', {
      terms: [
        {
          terms: cloneTerms(changePayload.filter.terms, { stripKey: true })
        }
      ]
    })
  }

  const triggerAutoSearch = () => {
    if (!lastSearchTerms || !isSameTerms(payload.value.terms, lastSearchTerms)) emitSearch()
  }

  const flushAutoSearch = () => {
    if (autoSearchTimer) {
      window.clearTimeout(autoSearchTimer)
      autoSearchTimer = undefined
      triggerAutoSearch()
    }
  }

  const confirmAutoSearch = () => {
    // 输入与确认可能发生在同一轮，定时器尚未创建时也必须按确认提交。
    markSearchSource()
    flushAutoSearch()
    nextTick(() => {
      autoSearchSource = undefined
    })
  }

  const scheduleAutoSearch = (source: ConditionFilterSubmitOptions['source']) => {
    if (autoSearchTimer) {
      window.clearTimeout(autoSearchTimer)
      autoSearchTimer = undefined
    }

    if (lastSearchTerms && isSameTerms(payload.value.terms, lastSearchTerms)) return
    // 未完成的值不触发路由回填，避免切换无值条件时丢失当前编辑器。
    if (termsModel.value.some((term) => term.column && term.termType && !hasTermValue(term))) return

    if (source !== 'input') {
      triggerAutoSearch()
      return
    }

    autoSearchTimer = window.setTimeout(() => {
      autoSearchTimer = undefined
      triggerAutoSearch()
    }, autoSearchDelay)
  }

  // 未填值的条件仅保留编辑上下文，实际查询条件变化时才触发自动搜索。
  function startWatching() {
    // 首次回显尚未完成时，部分查询结果不能作为用户编辑后的判重基准。
    if (!fieldsBlocked.value) lastSearchTerms = cloneTerms(payload.value.terms, { stripKey: true })
    let pending = false
    watch(
      [() => payload.value.terms, fieldsBlocked],
      ([terms, blocked], [previousTerms, wasBlocked]) => {
        const source = autoSearchSource
        autoSearchSource = undefined
        if (blocked) {
          pending ||= Boolean(source || autoSearchTimer)
          return
        }
        // 仅恢复字段定义时更新初始快照；期间发生过编辑则按最新模型补交一次。
        if (wasBlocked && !pending && !source) {
          lastSearchTerms = cloneTerms(terms, { stripKey: true })
          return
        }
        pending = false
        // 清空后关闭面板时，空草稿和删除后的查询形态相同。以最近实际提交的条件判重。
        if (wasBlocked || source === 'commit' || !isSameTerms(terms, previousTerms)) {
          scheduleAutoSearch(source)
        }
      },
      { flush: 'post' }
    )
  }

  onUnmounted(() => {
    if (autoSearchTimer) {
      window.clearTimeout(autoSearchTimer)
    }
  })

  return { emitSearch, markSearchSource, confirmAutoSearch, startWatching }
}
