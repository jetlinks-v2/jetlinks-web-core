import { ref } from 'vue'
import { TermTypeMap } from '../setting'
import { useLocaleReceiver } from '../../LocaleReciver'

export type TermValue = ReturnType<typeof TermTypeMap>[keyof ReturnType<typeof TermTypeMap>]['value']

type OptionsType = {
  omit?: TermValue[]
  pick?: TermValue[]
}

export const useTermOptions = (options?: OptionsType) => {
  const [contextLocale] = useLocaleReceiver('Search')
  const termTypeMap = TermTypeMap(contextLocale.value)
  const termsOptionsCache = Object.values(termTypeMap)
  const termOptions = ref()

  const termsKey = Object.fromEntries(Object.entries(termTypeMap).map(([key, term]) => [key, term.value]))
  const { omit, pick } = options || {}
  termOptions.value = termsOptionsCache.filter((item) =>
    omit ? !omit.includes(item.value) : !pick || pick.includes(item.value)
  )

  return {
    termOptions,
    termsKey
  }
}
