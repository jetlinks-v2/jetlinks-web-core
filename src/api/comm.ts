import {request} from '@jetlinks-web/core'
import type { AgentPagePointDeclaration } from '@jetlinks-web-core/types/agent-page-point'
import { FileStatic } from '../services/file-address'
export { FileStatic, FileStaticPath, getFileUrlById, getImageUrl, isPlatformFileUrl, getFileReadUrl, getFileReadFallbackUrl, getFileDownloadUrl } from '../services/file-address'
export const fileUpload = (data: any) => request.post(FileStatic, data)
// 分片上传
export const fileShardingUpload = (sessionId: string, offset: number, length: number, data: any) => request.post(`/file/upload/sharding/${sessionId}?offset=${offset}&length=${length}`, data);

/**
 * 保存查询记录
 * @param data
 * @param target
 */
export const saveSearchHistory = (data: any, target: string) => request.post(`/user/settings/${target}`, data, { orgScope: false })

/**
 * 获取查询记录
 * @param target
 */
export const getSearchHistory = (target: string) => request.get(`/user/settings/${target}`, undefined, { orgScope: false })

/**
 * 删除指定查询记录
 * @param id
 * @param target
 */
export const deleteSearchHistory = (target: string, id: string) => request.remove(`/user/settings/${target}/${id}`, undefined, { orgScope: false })

/**
 * 聚合查询
 * @param data
 * @returns
 */
export const queryDashboard = (data: Record<string, any>) => request.post(`/dashboard/_multi`, data)

export const lowCodeUrl = () => request.get('/system/config/low-code', undefined, { orgScope: false })
export { getTokenConfig, getTokenRedirect } from './share-authorization'

export const AI_AGENT_MANAGER_SERVICE_ID = 'aiAgentService:agentManager'
export const existsAiAgentSupport = (): Promise<import('@jetlinks-web/types').AxiosResponseRewrite<boolean>> => request.get(`/command-supports/service/${AI_AGENT_MANAGER_SERVICE_ID}/exists`, undefined, { orgScope: false })

// 查询当前部署智能体
export const queryAgentList = (clientType: string, clientId: string) => request.get(`/ai/agent/deploy/${clientType}/${clientId}`)
export const saveAgentList = (data: AgentPagePointDeclaration[]) => request.post(`/ai/agent/deploy/client/pagePoint/_save`, data)
export const getAgentDetailById = (agentId: string) => request.get(`/ai/agent/deploy/${agentId}/_detail`)
export interface AgentSessionSubjectQuery {
  subjectType?: string;
  subjectId?: string;
}

export const getAgentHistoryList = (
  agentId: string,
  clientType: string,
  clientId: string,
  subject?: AgentSessionSubjectQuery,
) => {
  const params = new URLSearchParams();
  params.set('clientType', clientType || '');
  params.set('clientId', clientId || '');

  if (subject?.subjectType) {
    params.set('subjectType', subject.subjectType);
  }

  if (subject?.subjectId) {
    params.set('subjectId', subject.subjectId);
  }

  return request.get(`/ai/agent/deploy/${agentId}/session/_query?${params.toString()}`);
}
export const delHistory = (sessionId: string) => request.remove(`/ai/agent/deploy/session/${sessionId}/_delete`)

export const historyData = (id: string, data: any) => request.post(`/ai/agent/deploy/session/${id}/history/_query/no-paging`, Object.assign({ 'paging': false }, data));
