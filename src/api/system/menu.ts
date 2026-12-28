import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import type { AssetAccessPolicy, MenuPermissionNode } from '../../hooks/menuAssetPermissionEditor.types'
import {
  APPLICATION_SCOPE_HEADER,
  getApplicationScopeHeader,
  isProjectApplicationScope,
  type MenuApplicationScope,
} from '@jetlinks-web-core/utils/application-scope'

export interface MenuGrantDetail {
  menus: MenuPermissionNode[]
  assetAccesses: AssetAccessPolicy[]
}

/** 按授权目标读取菜单候选与独立资产策略，保留两组数据各自的结构。 */
export const getMenuGrantDetail = (
  targetType: string,
  targetId: string,
  query?: Record<string, unknown>,
): Promise<AxiosResponseRewrite<MenuGrantDetail> & { message?: string }> =>
  request.get(
    `/menu/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/_grant/detail`,
    query,
    { orgScope: false },
  )

// /**
//  * 获取当前用户可访问菜单
//  * @param data
//  * @returns
//  */
// export const getMenuTree = (data: any) => request.post(`/menu/_all/tree`, data);

/**
 * 获取当前用户可访问菜单 包含权限
 * @param data
 * @returns
 */
export const getOwnMenuThree = (
  data: any,
  applicationScope?: MenuApplicationScope,
  requestConfig?: { signal?: AbortSignal },
) => {
  const config = applicationScope === false || isProjectApplicationScope(applicationScope)
    ? { applicationScope: false }
    : applicationScope
      ? { headers: { [APPLICATION_SCOPE_HEADER]: getApplicationScopeHeader(applicationScope) } }
      : undefined

  return request.post('/menu/user-own/tree', data, { ...config, ...requestConfig, orgScope: false })
}

/** 仅成功响应中的菜单数组属于有效结果；空数组不等于请求失败。 */
export const readOwnMenuTree = (response: Awaited<ReturnType<typeof getOwnMenuThree>>) => {
  if (!response?.success || !Array.isArray(response.result)) {
    throw new Error(response?.message || 'Failed to load menus')
  }
  return response.result
}

/** 在目标应用的 Scope 下预检，不更改当前标签页菜单。 */
export const preflightBusinessApplicationMenus = async (applicationId: string) => {
  const response = await getOwnMenuThree({
    paging: false,
    terms: [{ column: 'owner', value: 'app' }],
    sorts: [{ name: 'sortIndex', order: 'asc' }],
  }, `business_application:${applicationId}`)
  readOwnMenuTree(response)
}
// /**
//  * 校验编码唯一性
//  * @param data
//  */
// export const validMenuCode = (data: any) => request.get(`/menu/code/_validate`,data);
//
// /**
//  * 获取资产类型
//  * @returns
//  */
// export const getAssetsType = () => request.get(`/asset/types`);
//
// /**
//  * 获取菜单详情
//  * @returns
//  */
// export const getMenuInfo = (id: string) => request.get(`/menu/${id}`);
//
// /**
//  * 编辑菜单信息
//  * @returns
//  */
// export const updateMenu = (data: any) => request.patch(`/menu`, data);
//
// /**
//  * 新增菜单信息
//  * @returns
//  */
// export const addMenu = (data: any) => request.post(`/menu`, data);
//
// /**
//  * 删除菜单信息
//  * @returns
//  */
// export const delMenu = (id: string) => request.remove(`/menu/${id}`);
//
// /**
//  * 获取支持的数采协议
//  */
// export const getProviders = () => request.get(`/data-collect/channel/providers`);
//
// // 获取当前用户可访问菜单
// export const getMenuTree_api = (data: object) => request.post(`/menu/_all/tree`, data);
//
// /**
//  * 校验编码唯一性
//  * @param data
//  */
// export const validCode_api = (data:object) => request.get(`/menu/code/_validate`,data);
//
// // 获取菜单详情
// export const getMenuInfo_api = (id:string) => request.get(`/menu/${id}`);
// // 编辑菜单信息
// export const saveMenuInfo_api = (data: object) => request.patch(`/menu`, data);
// // 新增菜单信息
// export const addMenuInfo_api = (data: object) => request.post(`/menu`, data);
// // 删除菜单信息
// export const delMenuInfo_api = (id: string) => request.remove(`/menu/${id}`);
