import { defineAsyncComponent, defineComponent, h, ref, type AsyncComponentLoader, type Component } from 'vue'
import DetailWorkspaceSkeleton, {
  type DetailSkeletonBodyPreset,
} from '../../PageRouteSkeleton/DetailSkeleton.vue'
import DetailTabErrorFallback from './DetailTabErrorFallback.vue'

export interface CreateDetailAsyncTabOptions {
  bodyPreset?: DetailSkeletonBodyPreset
  delay?: number
  timeout?: number
  errorMessage?: string
}

export function createDetailAsyncTab(
  loader: AsyncComponentLoader,
  options: CreateDetailAsyncTabOptions = {},
): Component {
  const { bodyPreset = 'split', delay = 0, timeout, errorMessage } = options

  return defineComponent({
    name: 'DetailAsyncTabHost',
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const attempt = ref(0)

      const makeAsyncView = () =>
        defineAsyncComponent({
          loader,
          delay,
          timeout,
          loadingComponent: () =>
            h(DetailWorkspaceSkeleton, {
              embedded: true,
              showTabs: false,
              bodyPreset,
            }),
          errorComponent: () =>
            h(DetailTabErrorFallback, {
              message: errorMessage,
              onRetry: () => {
                attempt.value += 1
              },
            }),
        })

      let currentComponent = makeAsyncView()
      let lastAttempt = attempt.value

      return () => {
        if (attempt.value !== lastAttempt) {
          lastAttempt = attempt.value
          currentComponent = makeAsyncView()
        }
        return h(currentComponent, { ...attrs, key: attempt.value }, slots)
      }
    },
  })
}
