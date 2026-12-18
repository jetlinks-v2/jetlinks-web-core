import type {
  WorkbenchHideableBlockKey,
  WorkbenchMenuTarget,
  WorkbenchQuickLinkDefinition,
  WorkbenchSetupStepDefinition,
} from './types'

export const WORKBENCH_TARGETS = {
  alarmList: {
    menus: ['iot-user/device/alarm', 'machine-vision/VisualAlarm', 'rule-engine/DashBoard'],
  },
  alarmConfig: {
    menus: ['iot-user/device/alarm', 'rule-engine/Scene', 'alarm-rules'],
  },
  space: {
    menus: ['space/AreaManagement', 'space'],
  },
  devices: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
  },
  addDevice: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
    query: { action: 'create' },
  },
  devicesOnline: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
    query: { status: 'online' },
  },
  devicesOffline: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
    query: { status: 'offline' },
  },
  products: {
    menus: ['device/Product'],
  },
  video: {
    menus: ['video/resources', 'media/Device', 'video/live'],
  },
  users: {
    menus: ['system/User'],
  },
  departments: {
    menus: ['system/Department'],
  },
  roles: {
    menus: ['system/Role'],
  },
  notifyChannels: {
    menus: ['system/MessageNotification/Channels', 'system/MessageNotification'],
  },
  overview: {
    menus: ['project/Overview', 'resources/Dashboard'],
    fallbackPath: '/overview',
  },
  usage: {
    menus: ['system/ProjectUsage', 'system/Operations/Quota'],
  },
  messageCenter: {
    menus: ['account/center'],
    params: { tabKey: 'StationMessage' },
    fallbackPath: '/account/center',
  },
  accountCenter: {
    menus: ['account/center'],
    fallbackPath: '/account/center',
  },
  scene: {
    menus: ['iot-user/scene-linkage', 'rule-engine/Scene', 'rule-engine/scene'],
  },
  inspectionPlan: {
    menus: ['inspection-patrol-app-config', 'inspection-patrol-app'],
  },
  inspectionTask: {
    menus: ['inspection-patrol-app-records', 'inspection-patrol-app'],
  },
} satisfies Record<string, WorkbenchMenuTarget>

export const WORKBENCH_HIDEABLE_BLOCKS: ReadonlyArray<{
  key: WorkbenchHideableBlockKey
  labelKey: string
}> = [
  { key: 'act', labelKey: 'projectWorkbench.blocks.activity' },
  { key: 'setup', labelKey: 'projectWorkbench.blocks.setup' },
  { key: 'quick', labelKey: 'projectWorkbench.blocks.quickLinks' },
  { key: 'mobile', labelKey: 'projectWorkbench.blocks.mobile' },
]

export const WORKBENCH_SETUP_STEPS: readonly WorkbenchSetupStepDefinition[] = [
  {
    key: 'space',
    titleKey: 'projectWorkbench.setup.steps.space.title',
    descKey: 'projectWorkbench.setup.steps.space.desc',
    icon: 'EnvironmentOutlined',
    showSpaceTree: true,
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.space.actionPrimary',
        target: WORKBENCH_TARGETS.space,
      },
    ],
  },
  {
    key: 'people',
    titleKey: 'projectWorkbench.setup.steps.people.title',
    descKey: 'projectWorkbench.setup.steps.people.desc',
    icon: 'TeamOutlined',
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.people.actionUsers',
        target: WORKBENCH_TARGETS.users,
      },
      {
        labelKey: 'projectWorkbench.setup.steps.people.actionRoles',
        target: WORKBENCH_TARGETS.roles,
      },
    ],
  },
  {
    key: 'device',
    titleKey: 'projectWorkbench.setup.steps.device.title',
    descKey: 'projectWorkbench.setup.steps.device.desc',
    icon: 'HddOutlined',
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.device.actionDevice',
        target: WORKBENCH_TARGETS.addDevice,
      },
      {
        labelKey: 'projectWorkbench.setup.steps.device.actionProduct',
        target: WORKBENCH_TARGETS.products,
      },
    ],
  },
  {
    key: 'alarm',
    titleKey: 'projectWorkbench.setup.steps.alarm.title',
    descKey: 'projectWorkbench.setup.steps.alarm.desc',
    icon: 'AlertOutlined',
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.alarm.actionConfig',
        target: WORKBENCH_TARGETS.alarmConfig,
      },
      {
        labelKey: 'projectWorkbench.setup.steps.alarm.actionChannel',
        target: WORKBENCH_TARGETS.notifyChannels,
      },
    ],
  },
  {
    key: 'inspect',
    titleKey: 'projectWorkbench.setup.steps.inspect.title',
    descKey: 'projectWorkbench.setup.steps.inspect.desc',
    icon: 'ScheduleOutlined',
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.inspect.actionPlan',
        target: WORKBENCH_TARGETS.inspectionPlan,
        staticNoticeKey: 'projectWorkbench.toast.staticInspectionEntry',
      },
      {
        labelKey: 'projectWorkbench.setup.steps.inspect.actionTemplate',
        target: WORKBENCH_TARGETS.inspectionTask,
        staticNoticeKey: 'projectWorkbench.toast.staticInspectionEntry',
      },
    ],
  },
]

export const WORKBENCH_QUICK_LINKS: readonly WorkbenchQuickLinkDefinition[] = [
  {
    id: 'space',
    labelKey: 'projectWorkbench.quickLinks.items.space',
    icon: 'EnvironmentOutlined',
    target: WORKBENCH_TARGETS.space,
    isDefault: true,
  },
  {
    id: 'devices',
    labelKey: 'projectWorkbench.quickLinks.items.devices',
    icon: 'HddOutlined',
    target: WORKBENCH_TARGETS.devices,
    isDefault: true,
  },
  {
    id: 'alarmConfig',
    labelKey: 'projectWorkbench.quickLinks.items.alarmConfig',
    icon: 'AlertOutlined',
    target: WORKBENCH_TARGETS.alarmConfig,
    isDefault: true,
  },
  {
    id: 'inspection',
    labelKey: 'projectWorkbench.quickLinks.items.inspection',
    icon: 'ScheduleOutlined',
    target: WORKBENCH_TARGETS.inspectionPlan,
    isDefault: true,
  },
  {
    id: 'users',
    labelKey: 'projectWorkbench.quickLinks.items.users',
    icon: 'TeamOutlined',
    target: WORKBENCH_TARGETS.users,
    isDefault: true,
  },
  {
    id: 'notify',
    labelKey: 'projectWorkbench.quickLinks.items.notify',
    icon: 'NotificationOutlined',
    target: WORKBENCH_TARGETS.notifyChannels,
    isDefault: true,
  },
  {
    id: 'products',
    labelKey: 'projectWorkbench.quickLinks.items.products',
    icon: 'AppstoreOutlined',
    target: WORKBENCH_TARGETS.products,
  },
  {
    id: 'video',
    labelKey: 'projectWorkbench.quickLinks.items.video',
    icon: 'VideoCameraOutlined',
    target: WORKBENCH_TARGETS.video,
  },
  {
    id: 'alarmList',
    labelKey: 'projectWorkbench.quickLinks.items.alarmList',
    icon: 'BellOutlined',
    target: WORKBENCH_TARGETS.alarmList,
  },
  {
    id: 'scene',
    labelKey: 'projectWorkbench.quickLinks.items.scene',
    icon: 'BranchesOutlined',
    target: WORKBENCH_TARGETS.scene,
  },
  {
    id: 'roles',
    labelKey: 'projectWorkbench.quickLinks.items.roles',
    icon: 'SafetyCertificateOutlined',
    target: WORKBENCH_TARGETS.roles,
  },
  {
    id: 'overview',
    labelKey: 'projectWorkbench.quickLinks.items.overview',
    icon: 'DashboardOutlined',
    target: WORKBENCH_TARGETS.overview,
  },
  {
    id: 'messages',
    labelKey: 'projectWorkbench.quickLinks.items.messages',
    icon: 'MailOutlined',
    target: WORKBENCH_TARGETS.messageCenter,
  },
  {
    id: 'account',
    labelKey: 'projectWorkbench.quickLinks.items.account',
    icon: 'UserOutlined',
    target: WORKBENCH_TARGETS.accountCenter,
  },
]

export const DEFAULT_QUICK_LINK_IDS: readonly string[] = WORKBENCH_QUICK_LINKS
  .filter(item => item.isDefault)
  .map(item => item.id)
