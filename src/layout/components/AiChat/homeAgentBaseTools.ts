import i18n from '@jetlinks-web-core/locales'
import router from '@jetlinks-web-core/router'
import {
  clientToolOutput,
  clientToolResult,
  defineClientTool,
  defineClientTools,
  type ClientToolDefinition,
} from './clientToolApi'
import type { HomeAgentCapabilityContext, HomeAgentContextAdapter } from './homeAgentContracts'
import { homeAgentMenuChoices, isSafeMenuNavigation, openApprovedHomeAgentMenu } from './homeAgentContext'
import {
  compactHomeAgentCapabilities,
  filterHomeAgentCapabilities,
} from './homeAgentCatalog'
import { homeAgentCapabilityRegistry } from './homeAgentRegistry'
import { agentRouteSummary, clampLimit, isPlainRecord, normalizeKeyword, readHomeAgentProviderContribution, uniqueStrings } from './homeAgentShared'

const pageFieldHelp = (context: HomeAgentCapabilityContext, field?: string, section?: string) => {
  const fields = homeAgentCapabilityRegistry.getProviders('page').flatMap(provider =>
    readHomeAgentProviderContribution(provider.id, 'pageFields', () => provider.getPageFields?.(context)))
  const matches = fields.filter(item => (!field || normalizeKeyword(item.name) === normalizeKeyword(field))
    && (!section || normalizeKeyword(item.section) === normalizeKeyword(section)))
  if (field && matches.length === 1) {
    const { name, section, description, required, options } = matches[0]
    return [{ name, section, description, required, options }]
  }
  // An unspecified or ambiguous field can only be clarified from the current labels.
  return matches.map(({ name, section }) => ({ name, section }))
}

const readPageFacts = async (context: HomeAgentCapabilityContext) => {
  const sources = homeAgentCapabilityRegistry.getProviders('page').filter(provider => provider.getPageFacts)
  if (sources.length !== 1) return null
  const [source] = sources
  try {
    const facts = await source.getPageFacts?.(context)
    return homeAgentCapabilityRegistry.getProviders('page').includes(source) ? facts ?? null : null
  } catch {
    // A stale response cannot establish the state of the active page.
    return null
  }
}

const defineHomeClientTool = (
  definition: ClientToolDefinition<Record<string, any>, HomeAgentCapabilityContext, any>,
) => defineClientTool(definition)

const menuUnavailable = (message = i18n.global.t('components.AiChat.homeAgent.tools.openMenu.unavailable')) => (
  clientToolResult.failure({
    code: 'navigation.target_unavailable', message, failureDisposition: 'permission/user',
    recoveryAction: 'terminal', retryable: false,
  })
)

export const createHomeAgentBaseTools = (
  contextAdapter?: HomeAgentContextAdapter,
  onMenuOpened?: () => void,
) => defineClientTools<HomeAgentCapabilityContext>([
  defineHomeClientTool({
    id: 'home_agent_get_context',
    description: {
      text: i18n.global.t('components.AiChat.homeAgent.tools.context.description'),
      capabilities: ['session.context.read'],
      activation: 'BOOTSTRAP',
    },
    presentation: {
      displayName: i18n.global.t('components.AiChat.homeAgent.tools.context.displayName'),
      progressText: i18n.global.t('components.AiChat.homeAgent.tools.context.progressText'),
    },
    inputs: [
      { id: 'field', name: 'field', valueType: 'string', required: false,
        description: i18n.global.t('components.AiChat.homeAgent.tools.context.field') },
      { id: 'section', name: 'section', valueType: 'string', required: false,
        description: i18n.global.t('components.AiChat.homeAgent.tools.context.section') },
      { id: 'includeFacts', name: 'includeFacts', valueType: 'boolean', required: false,
        description: i18n.global.t('components.AiChat.homeAgent.tools.context.includeFacts') },
    ],
    effect: { kind: 'READ' },
    output: clientToolOutput.lookup({
      name: 'session-context',
      shape: 'session.context',
    }),
    owner: { module: 'jetlinks-web-core', group: 'home-agent' },
    execute: async (args, context) => {
      const pageFacts = args.includeFacts === true ? await readPageFacts(context) : undefined
      const pageFields = pageFieldHelp(context, args.field, args.section)
      // Completing a help lookup does not prove coverage of every field on the page.
      return clientToolResult.success({
        currentRoute: agentRouteSummary(context.currentRoute),
        currentView: context.currentView,
        pageFields,
        ...(pageFacts !== undefined ? { pageFacts } : {}),
        menuCount: context.menus.length,
        capabilityCount: context.capabilities.length,
        categories: uniqueStrings(context.capabilities.map(item => item.category)),
        capabilityKinds: uniqueStrings(context.capabilities.map(item => item.kind)),
      }, {
        summary: {
          scope: i18n.global.t(pageFields.length
            ? 'components.AiChat.homeAgent.tools.context.helpScope'
            : 'components.AiChat.homeAgent.tools.context.noHelp'),
        },
        requestSatisfied: pageFacts !== null,
        exhaustive: false,
        supportsAbsenceClaim: false,
      })
    },
  }),
  defineHomeClientTool({
    id: 'home_agent_search_capabilities',
    description: {
      text: i18n.global.t('components.AiChat.homeAgent.tools.search.description'),
      capabilities: ['client-capability.search'],
      intents: [
        '查询当前会话、页面或菜单提供了哪些能力和功能入口',
        'find capabilities, features, menus, or page entries available in the current session',
      ],
      notFor: [
        '使用已声明业务工具查询或分析平台数据',
        'query or analyze business data with an already declared tool',
      ],
      activation: 'ON_DEMAND',
    },
    presentation: {
      displayName: i18n.global.t('components.AiChat.homeAgent.tools.search.displayName'),
      progressText: i18n.global.t('components.AiChat.homeAgent.tools.search.progressText'),
    },
    inputs: [
      {
        id: 'keyword',
        name: 'keyword',
        description: i18n.global.t('components.AiChat.homeAgent.tools.search.keyword'),
        required: false,
        valueType: 'string',
      },
      {
        id: 'kind',
        name: 'kind',
        description: i18n.global.t('components.AiChat.homeAgent.tools.search.kind'),
        required: false,
        valueType: 'string',
      },
      {
        id: 'category',
        name: 'category',
        description: i18n.global.t('components.AiChat.homeAgent.tools.search.category'),
        required: false,
        valueType: 'string',
      },
      {
        id: 'limit',
        name: 'limit',
        description: i18n.global.t('components.AiChat.homeAgent.tools.search.limit'),
        required: false,
        valueType: 'int',
      },
    ],
    consumes: [{
      name: 'natural-language-query', type: 'structured-data', mediaType: 'text/plain',
      shape: 'query.natural-language', required: false, sourcePolicy: 'CONTEXT',
    }],
    effect: { kind: 'READ' },
    output: clientToolOutput.lookup<any>({
      name: 'client-capability-candidates',
      shape: 'capability.candidates',
      select: result => result.items,
    }),
    owner: { module: 'jetlinks-web-core', group: 'home-agent' },
    execute: (args, context) => {
      const matches = filterHomeAgentCapabilities(context.capabilities, args)
      const items = compactHomeAgentCapabilities(matches.slice(0, clampLimit(args.limit)))
      const menuNames = matches.filter(item => item.kind === 'menu').map(item => normalizeKeyword(item.name))
      return clientToolResult.success({
        keyword: args.keyword,
        kind: args.kind,
        category: args.category,
        total: matches.length,
        items,
      }, {
        summary: {
          catalogSize: context.capabilities.length,
          matchedCount: matches.length,
          returnedCount: items.length,
          ...(!matches.length && { scope: i18n.global.t('components.AiChat.homeAgent.tools.search.noMatch') }),
          ...(new Set(menuNames).size < menuNames.length && {
            scope: i18n.global.t('components.AiChat.homeAgent.tools.search.sameName'),
          }),
        },
        requestSatisfied: true,
        exhaustive: items.length === matches.length,
        displayTruncated: items.length < matches.length,
        supportsAbsenceClaim: false,
      })
    },
  }),
  defineHomeClientTool({
    id: 'home_agent_open_menu',
    description: {
      text: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.description'),
      capabilities: ['navigation.menu.open'],
    },
    presentation: {
      displayName: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.displayName'),
      progressText: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.progressText'),
    },
    inputs: [
      {
        id: 'menuCode',
        name: 'menuCode',
        description: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.menuCode'),
        required: true,
        valueType: 'string',
      },
      {
        id: 'query',
        name: 'query',
        description: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.query'),
        required: false,
        valueType: { type: 'object' },
      },
      {
        id: 'params',
        name: 'params',
        description: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.params'),
        required: false,
        valueType: { type: 'object' },
      },
    ],
    consumes: [{
      name: 'menu-code', type: 'structured-data', mediaType: 'text/plain',
      shape: 'navigation.menu-code', required: false, sourcePolicy: 'EITHER',
    }],
    effect: {
      kind: 'EXTERNAL_ACTION',
      idempotency: 'IDEMPOTENT',
      reversible: true,
      confirmation: {
        title: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.confirmTitle'),
        okText: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.okText'),
        cancelText: i18n.global.t('verify.cancel'),
      },
    },
    output: clientToolOutput.stateChange({
      name: 'navigation-receipt',
      shape: 'navigation.receipt',
      transition: 'NAVIGATION',
    }),
    owner: { module: 'jetlinks-web-core', group: 'home-agent' },
    prepare: async (args, context, call) => {
      const { query, params } = args
      if (!isSafeMenuNavigation({ query, params })) return menuUnavailable()
      const choices = homeAgentMenuChoices(context.menus, String(args.menuCode || args.routeName || ''), call.executionContext)
      let menu = choices[0]
      let selectedForNavigation = false
      if (choices.length > 1) {
        const options = choices.map(item => ({ id: item.code, title: item.breadcrumb.join(' / ') }))
        if (!call.requestInput || new Set(options.map(item => item.id)).size !== options.length
          || new Set(options.map(item => normalizeKeyword(item.title))).size !== options.length) {
          return menuUnavailable(i18n.global.t('components.AiChat.homeAgent.tools.openMenu.ambiguous'))
        }
        const openOnSelect = !!context.findCurrentMenu && !Object.keys(query ?? {}).length && !Object.keys(params ?? {}).length
        const selection = await call.requestInput({
          ...(openOnSelect && { editor: 'navigation' as const }),
          question: i18n.global.t(openOnSelect
            ? 'components.AiChat.homeAgent.tools.openMenu.chooseAndOpen'
            : 'components.AiChat.homeAgent.tools.openMenu.choose'),
          options,
          cancelText: i18n.global.t('verify.cancel'),
        })
        if (!selection?.optionId) {
          return clientToolResult.failure({
            code: 'client_tool.input_cancelled',
            message: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.cancelled'),
            failureDisposition: 'tool', recoveryAction: 'terminal', retryable: false,
          })
        }
        const selected = choices.find(item => item.code === selection.optionId)
        if (!selected || selection.searchText !== undefined) return menuUnavailable()
        menu = selected
        selectedForNavigation = openOnSelect
      }
      if (!menu || context.findMenu(menu.code) !== menu) return menuUnavailable()
      const current = context.findCurrentMenu?.(menu.code)
      if (context.findCurrentMenu && !current) return menuUnavailable()
      // Only this call's explicit click can open a plain destination. A resolved path is not consent.
      if (selectedForNavigation) {
        if (current?.breadcrumb.join(' / ') !== menu.breadcrumb.join(' / ')) return menuUnavailable()
        return { arguments: { menuCode: menu.code }, skipConfirmation: true }
      }
      return {
        arguments: { ...args, menuCode: menu.code },
        confirmation: {
          content: i18n.global.t('components.AiChat.homeAgent.tools.openMenu.confirmContent', [menu.breadcrumb.join(' / ')]),
        },
      }
    },
    execute: async (args, context) => {
      const menuCode = String(args.menuCode || args.routeName || '')
      // Revalidate the scope captured before the confirmation, even if both projects expose the same route.
      const menu = context.findCurrentMenu ? context.findCurrentMenu(menuCode) : context.findMenu(menuCode)
      const previousPath = router.currentRoute.value.fullPath
      const opened = !!menu && await openApprovedHomeAgentMenu(menuCode, menu, {
        query: isPlainRecord(args.query) ? args.query : {},
        params: isPlainRecord(args.params) ? args.params : {},
      }, contextAdapter)
      // A legacy synchronous adapter acknowledges dispatch, not arrival.
      if (opened && (!contextAdapter?.navigateToMenu || contextAdapter.openApprovedMenu)
        && router.currentRoute.value.fullPath !== previousPath) onMenuOpened?.()
      return {
        ok: opened,
        menu: opened && menu ? {
          code: menu.code,
          title: menu.title,
          breadcrumb: menu.breadcrumb,
          path: menu.path,
          routeName: menu.routeName,
        } : undefined,
        error: opened ? undefined : i18n.global.t('components.AiChat.homeAgent.tools.openMenu.notFound'),
      }
    },
  }),
])
