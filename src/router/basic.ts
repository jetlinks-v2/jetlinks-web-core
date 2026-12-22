import type { RouteRecordRaw } from 'vue-router'
import { LocalStore } from '@jetlinks-web/utils'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { setApplicationScope } from '@jetlinks-web-core/utils/application-scope'
import { RouteSecurityLevel } from './types'
import { isActiveLogoutLoginReason } from './login-navigation'
import {
  clearLoginRedirect,
  clearLoginTransientState,
  getLoginRedirectOwner,
  rememberLoginRedirect,
} from '@jetlinks-web-core/views/login/utils/redirect'

export const WORKBENCH_ROUTE: RouteRecordRaw = {
  path: '/workbench',
  name: 'project/Workbench-parent',
  redirect: '/workbench',
  component: () => import('@jetlinks-web-core/layout/BasicLayoutPage.vue'),
  meta: {
    title: '工作台',
    hideInMenu: true,
    security: RouteSecurityLevel.AUTHENTICATED,
  },
  children: [
    {
      path: '/workbench',
      name: 'project/Workbench',
      meta: {
        title: '工作台',
        hideInMenu: true,
        security: RouteSecurityLevel.AUTHENTICATED,
      },
      component: () => import('@jetlinks-web-core/views/workbench/index.vue'),
    },
  ],
}

export const USER_CENTER_ROUTE: RouteRecordRaw = {
  path: '/account',
  name: 'Account',
  redirect: '/account/center',
  component: () => import('@jetlinks-web-core/layout/BasicLayoutPage.vue'),
  meta: {
    title: '个人中心',
    hideInMenu: true
  },
  children: [
    {
      path: '/account/center',
      name: 'account/center',
      meta: {
        title: '基本设置',
        icon: '',
        hideInMenu: false
      },
      component: () => import('@jetlinks-web-core/views/account/center/index.vue')
    }
  ]
}

export const LOGIN_ROUTE: RouteRecordRaw = {
  path: '/login',
  name: 'Login',
  component: () => import('@jetlinks-web-core/views/login/index.vue'),
  /**
   * 会话失效时记录来源地址，登录成功后回跳；主动退出必须清掉上一次登录的临时态，
   * 否则回跳地址、设备扫码参数与微信应用信息会带到下一次登录。
   *
   * 该守卫原先由 `saas-runtime-ui` 的 `getCoreRouteOverrides()` 挂在同名 Login 覆盖上，
   * 登录页迁入 core 后由 core 自己持有。
   */
  beforeEnter: (to, from) => {
    if (isActiveLogoutLoginReason(to.query.reason)) {
      clearLoginTransientState()
      setApplicationScope()
      return
    }
    const { loginMode } = to.query
    if (Array.isArray(loginMode) ? loginMode.includes('register') : loginMode === 'register') {
      clearLoginRedirect()
      return
    }

    const { pathname } = window.location
    const cleanPath = pathname.replace(/\/+$/, '')
    // 失效跳转已重置 Store，不能用另一标签页的账号覆盖原归属。
    const owner = getLoginRedirectOwner() || useUserStore().userInfo?.id || LocalStore.get('userId')
    rememberLoginRedirect(cleanPath ? `${cleanPath}/#${from.fullPath}` : from.fullPath, owner)
  },
  meta: {
    title: '登录页',
    security: RouteSecurityLevel.PUBLIC
  }
}

export const EDGE_TOKEN_ROUTE: RouteRecordRaw = {
  path: '/edge/token/:id',
  name: 'EdgeToken',
  meta: {
    title: 'token失效'
  },
  component: () => import('@jetlinks-web-core/views/TokenJump/index.vue')
}

export const SsoAuthorize: RouteRecordRaw = {
  path: '/sso/authorize/:appId?',
  name: 'SsoAuthorize',
  meta: {
    title: '授权登录',
    security: RouteSecurityLevel.PUBLIC,
    deferSessionBootstrap: true,
  },
  component: () => import('@jetlinks-web-core/views/sso/authorize/index.vue'),
}

export const AccountCenterBind: RouteRecordRaw = {
  path: '/account/center/bind',
  name: 'AccountCenterBind',
  meta: {
    title: '第三方',
    security: RouteSecurityLevel.PUBLIC,
    deferSessionBootstrap: true,
  },
  component: () => import('@jetlinks-web-core/views/account/center/bind/index.vue')
}

/** 身份验证结果页（邮箱/手机验证链接跳转后展示） */
export const IdentityResultRoute: RouteRecordRaw = {
  path: '/identity-result',
  name: 'identity-result',
  meta: {
    title: '验证结果',
    hideInMenu: true
  },
  component: () => import('@jetlinks-web-core/views/account/identity-result/index.vue')
}

export const OAuth2: RouteRecordRaw = {
  path: '/oauth',
  name: 'Oauth',
  meta: {
    title: '授权页',
    security: RouteSecurityLevel.PUBLIC
  },
  component: () => import('@jetlinks-web-core/views/oauth/index.vue')
}

export const INIT_HOME: RouteRecordRaw = {
  path: '/init-home',
  name: 'init-home',
  component: () => import('@jetlinks-web-core/views/init-home/index.vue'),
  meta: {
    title: '初始化',
    security: RouteSecurityLevel.SUPER_ADMIN
  }
}

export const APPLICATION_ENTRY_ROUTE: RouteRecordRaw = {
  path: '/application-entry',
  name: 'ApplicationEntry',
  component: () => import('@jetlinks-web-core/views/application-entry/index.vue'),
  meta: {
    title: 'applicationEntry.loading',
    security: RouteSecurityLevel.AUTHENTICATED,
    preserveLoginRedirect: true,
    skipMenuFetch: true,
    hideInMenu: true
  }
}

export const FORBIDDEN_ROUTE: RouteRecordRaw = {
  path: '/403',
  name: 'Forbidden',
  component: () => import('@jetlinks-web-core/views/Error/403.vue'),
  meta: {
    title: '403',
    hideInMenu: true,
    skipMenuFetch: true
  }
}

export const OAuthWechat: RouteRecordRaw = {
  path: '/oauth/wechat',
  name: 'OAuthWechat',
  meta: {
    title: '微信授权页'
  },
  component: () => import('@jetlinks-web-core/views/oauth/WeChat.vue')
}

export const AUTHORIZE_ROUTE: RouteRecordRaw = {
  path: '/share/authorize',
  name: 'Authorize',
  component: () => import('@jetlinks-web-core/views/share/authorize/index.vue'),
  meta: {
    title: '授权认证',
    security: RouteSecurityLevel.PUBLIC,
    shareSession: true
  }
}


const isDataCapabilityLabEnabled = import.meta.env.DEV || import.meta.env.VITE_DATA_CAPABILITY_LAB === 'true'

export const DATA_CAPABILITY_LAB_ROUTE: RouteRecordRaw | undefined = isDataCapabilityLabEnabled
  ? {
      path: '/data-capability/lab',
      name: 'DataCapabilityLab',
      component: () => import('@jetlinks-web-core/views/data-capability/lab/index.vue'),
      meta: {
        title: '数据能力测试',
        hideInMenu: true,
        security: RouteSecurityLevel.AUTHENTICATED
      }
    }
  : undefined

/** 独立开发验证入口，不挂业务菜单，也不进入生产包路由。 */
export const RELATION_SELECTOR_LAB_ROUTE: RouteRecordRaw | undefined = import.meta.env.DEV
  ? {
      path: '/relation-selector/lab',
      name: 'RelationSelectorLab',
      component: () => import('@jetlinks-web-core/views/relation-selector/lab/index.vue'),
      meta: { title: '关系选择器', hideInMenu: true, skipMenuFetch: true, security: RouteSecurityLevel.AUTHENTICATED },
    }
  : undefined

export const Demo: RouteRecordRaw = {
  path: '/demo',
  name: 'Demo',
  redirect: '/demo/center',
  component: () => import('@jetlinks-web-core/layout/BasicLayoutPage.vue'),
  children: [
    {
      path: '/demo/center',
      name: 'DemoCenter',
      meta: {
        title: 'Demo'
      },
      component: () => import('@jetlinks-web-core/views/demo/index.vue')
    }
  ],
  meta: {
    title: 'Demo'
  }
}

export const NOT_FOUND_ROUTE: RouteRecordRaw = {
  path: '/:pathMatch(.*)*',
  name: 'error',
  component: () => import('@jetlinks-web-core/views/Error/404.vue'),
  meta: {
    title: '404',
    hideInMenu: true
  }
}
//
// export const Scene: RouteRecordRaw = {
//   path: '/scene',
//   name: 'Scene',
//   redirect: '/scene/center',
//   children: [
//     {
//       path: '/scene/center',
//       name: 'SceneCenter',
//       meta: {
//         title: '场景商城'
//       },
//       component: () => import('@jetlinks-web-core/views/scene/index.vue')
//     },
//     {
//       path: '/scene/center/detail',
//       name: 'SceneCenterDetail',
//       meta: {
//         title: '场景商城详情'
//       },
//       component: () => import('@jetlinks-web-core/views/scene/Detail.vue')
//     }
//   ],
//   meta: {
//     title: '场景商城'
//   }
// }
