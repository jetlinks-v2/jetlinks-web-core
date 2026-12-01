export type LocaleMessages = Record<string, string>

export type MenuI18nMessages = Record<string, string | LocaleMessages | undefined> & {
  name?: LocaleMessages
}

export type MenuButton = {
  id?: string
  name?: string
  i18nMessages?: LocaleMessages
  permissions?: Array<{
    permission: string
  }>
}

export type MenuItem = {
  id?: string
  code?: string
  name?: string
  i18nName?: string
  i18nMessages?: MenuI18nMessages
  showPage?: string[]
  buttons?: MenuButton[]
  children?: MenuItem[]
  options?: {
    hasProtocol?: boolean
    show?: boolean
  }
  owner?: string
}

export type MenuTreeNode = {
  id: string
  title: string
  children?: MenuTreeNode[]
}

export type MenuFilter = (menus: MenuItem[]) => MenuItem[] | Promise<MenuItem[]>


export const collectExpandedKeys = (tree: MenuTreeNode[], level = 1): string[] => {
  return tree.reduce<string[]>((keys, item) => {
    if (item.children?.length && level < 3) {
      keys.push(item.id, ...collectExpandedKeys(item.children, level + 1))
    }

    return keys
  }, [])
}

/** 个人画布只修改浏览器数据。此按钮由菜单授权，无需附带服务端资源动作。 */
export function initDashboardButtons<T extends { id?: string }>(menu: { code?: string; buttons?: T[] }) {
  const buttons = menu.buttons ?? []
  // 拓展部署可单独提供设备子菜单；仅在初始化菜单定义时补齐按钮，角色权限仍取服务端授权。
  if (menu.code === 'iot-user/device/list' && !buttons.some(button => button.id === 'dashboardEdit')) {
    return [...buttons, {
      id: 'dashboardEdit', name: '仪表盘编辑', permissions: [],
      i18nMessages: { zh_CN: '仪表盘编辑', en: 'Edit dashboard', en_US: 'Edit dashboard', ja: 'ダッシュボード編集', ja_JP: 'ダッシュボード編集' },
    }]
  }
  return buttons
}

export function isSupportedMenuButton(button: MenuButton, permissions: string[]) {
  return (button.id === 'dashboardEdit' && button.permissions?.length === 0)
    || !!button.permissions?.some(resource => permissions.includes(resource.permission))
}
