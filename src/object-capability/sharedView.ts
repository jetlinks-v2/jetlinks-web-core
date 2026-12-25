/** 共享视图的业务内容由调用模块解释，权限边界只依赖宿主和引用的对象身份。 */
export interface ViewObject {
  objectType: string
  objectId: string
}

export interface SharedViewTarget extends ViewObject {
  viewType: string
}

export interface SharedViewItem extends ViewObject {
  key: string
  data: Record<string, unknown>
}

export interface SharedView {
  data: Record<string, unknown>
  objects: SharedViewItem[]
}

export interface SharedViewSnapshot {
  revision: string
  view: SharedView
}

export interface SharedViewDraft extends SharedViewSnapshot {
  mutationId: string
  /** objects 按 key 新增或更新。只删除显式列出的键，未提交的对象继续保留。 */
  removedKeys?: string[]
}

export interface SharedViewReceipt {
  revision: string
  mutationId: string
}

interface Response<T> {
  status?: number
  success?: boolean
  message?: string
  code?: string
  result?: T
}

type Options = Record<string, unknown>
type Reader = { get(path: string, params?: undefined, options?: Options): Promise<unknown> }
type Writer = { put(path: string, draft: SharedViewDraft, options?: Options): Promise<unknown> }

export const sharedViewRoot = '/ontology/object-views/shared'

function path({ objectType, objectId, viewType }: SharedViewTarget) {
  return sharedViewRoot + '/' + [objectType, objectId, viewType].map(encodeURIComponent).join('/')
}

export const sharedViewApi = {
  read(client: Reader, target: SharedViewTarget, options?: Options) {
    return client.get(path(target), undefined, options) as Promise<Response<SharedViewSnapshot>>
  },
  save(client: Writer, target: SharedViewTarget, draft: SharedViewDraft, options?: Options) {
    return client.put(path(target), draft, options) as Promise<Response<SharedViewReceipt>>
  }
}
