import { onBeforeUnmount, onMounted, type PropType } from 'vue'
import { wsClient } from '@jetlinks-web/core'
import type { Subscription } from 'rxjs'

export const systemGaugeProps = {
  data: { type: Object as PropType<{ type?: string; componentProps?: { background?: string } }>, default: () => ({}) }
}

/** 旧目录仍可手动刷新订阅。原模板没有图表挂载点，避免为隐藏内容创建实例和窗口监听。 */
export function useSystemGauge() {
  let subscription: Subscription | undefined
  function refreshManual() {
    subscription?.unsubscribe()
    subscription = wsClient
      .getWebSocket('operations-statistics-system-info-realTime', '/dashboard/systemMonitor/stats/info/realTime', {
        type: 'all',
        serverNodeId: '',
        interval: '1s',
        agg: 'avg'
      })
      .subscribe()
  }
  onMounted(refreshManual)
  onBeforeUnmount(() => subscription?.unsubscribe())
  return { exposed: { refreshManual } }
}
