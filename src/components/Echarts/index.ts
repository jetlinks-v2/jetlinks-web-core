import type { App } from 'vue'
import Echarts from './Echarts.vue'
import { registerComponents } from '../register'

Echarts.install = (app: App) => registerComponents(app, { JEcharts: Echarts })
export default Echarts
