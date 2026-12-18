import path from 'node:path'
import type { Alias } from 'vite'

/** 仅映射已核验的历史共享 UI 入口。 */
export function sharedUiAliases(source: string): Alias[] {
  const local = (find: RegExp, relative: string) => ({ find, replacement: path.resolve(source, relative) })
  return [
    local(/^@jetlinks-web\/components$/, 'components/base.ts'),
    local(/^@jetlinks-web\/components\/es\/ProTable\/Pagination(?:\.js)?$/, 'components/base/ProTable/Pagination.vue'),
    local(
      /^@jetlinks-web\/components\/es\/(BadgeStatus\/color|ProLayout\/(?:RouteContext|defaultSettings)|ProTable\/hooks|Search\/hooks\/useTermOptions|VirtualTable|locale\/(?:zh-CN|en-US))$/,
      'components/base/$1'
    ),
    local(/^@jetlinks-web\/hooks$/, 'hooks/shared/compat.ts'),
    local(/^@jetlinks-web\/utils$/, 'utils/shared/index.ts'),
    local(/^@jetlinks-web\/utils\/src\/storage$/, 'utils/shared/storage.ts')
  ]
}
