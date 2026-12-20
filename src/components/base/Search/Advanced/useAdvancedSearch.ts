import { computed, reactive, inject, ref, watch, useAttrs, type ExtractPropTypes, type CSSProperties } from 'vue'
import { cloneDeep, isObject } from 'lodash-es'
import { useHandleColumns, useOptionMapContent, useRouteQuery } from '../hooks'
import type { SearchItemData } from '../typing'
import { compatibleOldTerms, getItemDefaultValue, termsParamsFormat } from '../util'
import { useLocaleReceiver } from '../../LocaleReciver'
import { SearchConfig } from '../../utils/constants'
import useSearchStyle from '../style'
import type { advancedSearchProps } from './props'

type SearchProps = Readonly<ExtractPropTypes<typeof advancedSearchProps>>
type SearchDefaults = {
  saveRequest?: SearchProps['request']
  historyRequest?: SearchProps['historyRequest']
  deleteRequest?: SearchProps['deleteRequest']
  deleteKey?: string
}
export function useAdvancedSearch(props: SearchProps, emit: (event: 'search' | 'reset', data: unknown) => void) {
  const columnsOptionMap = ref({}) // 存储每个columnItem的option
  const terms = reactive<{ terms: SearchItemData[] }>({ terms: [] }) // 当前查询条件
  const expand = ref(false)
  const layout = ref('horizontal')
  const compatible = ref(false)
  const screenSize = ref(true)
  const expandedTermsCache = ref<SearchItemData[]>([])

  const context = inject<SearchDefaults>(SearchConfig, {})

  const prefixCls = computed(() => 'JSearch')
  const [, hashId] = useSearchStyle(prefixCls)

  const [contextLocale] = useLocaleReceiver('Search')
  const attrs = useAttrs() as { class?: string; style?: CSSProperties }
  const q = useRouteQuery('q')
  const target = useRouteQuery('target')
  const { initValues, columnsMap, defaultCacheValues } = useHandleColumns(props, terms, { mode: 'advanced' })

  useOptionMapContent(columnsOptionMap)

  const getExpandedTerms = () => {
    if (expandedTermsCache.value.length) {
      const cacheTerms = cloneDeep(expandedTermsCache.value)

      if (terms.terms[0]) {
        cacheTerms[0] = cloneDeep(terms.terms[0] as SearchItemData)
      }

      return cacheTerms
    }

    const arr = Object.values(columnsMap.value)
    const mergeArr = []

    for (let i = 1; i < 6; i++) {
      const indexIn = i % arr.length
      const obj = getItemDefaultValue(arr[indexIn], defaultCacheValues.value)
      if (i === 3) {
        obj.type = 'and'
      }
      mergeArr.push(obj)
    }

    return [...terms.terms, ...mergeArr]
  }

  const expandChange = () => {
    if (!Object.keys(columnsMap.value).length) return
    if (expand.value) {
      expandedTermsCache.value = cloneDeep(terms.terms as SearchItemData[])
      terms.terms = terms.terms.slice(0, 1)
    } else {
      terms.terms = getExpandedTerms()
    }
    expand.value = !expand.value
  }

  const addUrlParams = () => {
    if (props.target) {
      q.value = encodeURI(JSON.stringify(terms))
      target.value = props.target
    }
  }

  const submitData = () => {
    const data = termsParamsFormat(terms, columnsMap.value)
    emit('search', data)
  }

  /**
   * 提交
   */
  const searchSubmit = () => {
    submitData()
    if (props.type === 'advanced') {
      addUrlParams()
    }
  }

  /**
   * 重置查询
   */
  const reset = () => {
    expand.value = false
    expandedTermsCache.value = []
    initValues()
    if (props.type === 'advanced') {
      q.value = undefined
      target.value = undefined
    }
    emit('search', { terms: [] })
    emit('reset', { terms: [] })
  }

  /**
   * 历史下拉单选
   * @param content {string}
   */
  const historyItemClick = (content: string) => {
    try {
      const object = compatibleOldTerms(content, columnsMap.value, defaultCacheValues.value)
      terms.terms = object.terms || []
      expand.value = object.expand
      expandedTermsCache.value = object.expand ? cloneDeep((object.terms || []) as SearchItemData[]) : []
      searchSubmit()
    } catch (e) {
      console.warn(`Search组件中han.dleUrlParams处理JSON时异常：【${e}】`)
    }
  }

  /**
   * 处理URL中的查询参数
   */
  const handleUrlParams = () => {
    if (props.target && props.target === target.value) {
      const params = decodeURI(q.value)
      historyItemClick(params)
    }
  }

  /**
   * 处理传入的默认值
   */
  const handleDefaultValues = (value: unknown) => {
    if (!isObject(value)) return

    const _value = JSON.parse(JSON.stringify(value))
    if (!(_value.terms.length === 1 && _value.terms[0].terms.length === 1)) {
      let arr = Object.values(columnsMap.value)

      for (let i = 1; i < 6; i++) {
        const aIndex = i < 3 ? 0 : 1
        const bIndex = i % 3
        const item = _value.terms[aIndex].terms[bIndex]

        if (!item) {
          const fillItem = getItemDefaultValue(arr[aIndex * 3 + bIndex], defaultCacheValues.value)
          if (i === 3) {
            fillItem.type = 'and'
          }
          _value.terms[aIndex].terms[bIndex] = fillItem
        }
      }
    }
    historyItemClick(JSON.stringify(_value))
  }

  /**
   * 清除值
   */
  const clearValue = () => {
    if (props.type === 'advanced' && props.target !== target.value) {
      q.value = undefined
      target.value = undefined
    }
  }

  handleUrlParams()

  watch(
    () => props.target,
    () => {
      clearValue()
    },
    {
      immediate: true
    }
  )

  return {
    terms,
    hashId,
    attrs,
    expand,
    compatible,
    screenSize,
    layout,
    context,
    contextLocale,
    expandChange,
    searchSubmit,
    historyItemClick,
    handleDefaultValues,
    reset
  }
}
