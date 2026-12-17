import { request } from '@jetlinks-web/core'

export { queryDashboard as dashboard, queryDashboard as trendData_api } from '../comm'

export const productCount = (data?: Record<string, unknown>) =>
  request.post<number>('/device-product/_count', data)

export const deviceCount = (data?: Record<string, unknown>) =>
  request.get<number>('/device/instance/_count', data)

export const channelCount = (data?: Record<string, unknown>) =>
  request.post<number>('/data-collect/channel/_count', data)

export const collectorCount = (data?: Record<string, unknown>) =>
  request.post<number>('/data-collect/collector/_count', data)

export const collectorPoints = (data?: Record<string, unknown>) =>
  request.post<number>('/data-collect/point/_count', data)

export const videoDevicesNum = (data?: Record<string, unknown>) =>
  request.get<number>('/media/device/_count', data)

export const alarmNum = (data?: Record<string, unknown>) =>
  request.post<number>('/alarm/config/_count', data)

export const queryFlow = (beginTime: number, endTime: number, data: Record<string, unknown>) =>
  request.post(`/network/flow/_query/${beginTime}/${endTime}`, data)
