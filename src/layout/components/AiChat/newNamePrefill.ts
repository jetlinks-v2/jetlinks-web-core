import i18n from '@jetlinks-web-core/locales'
import { clientToolOutput, clientToolResult, defineClientTool } from './clientToolApi'
import { confirmedPrefill } from './confirmedPrefill'
import type { HomeAgentCapabilityContext } from './homeAgentContracts'

export interface NewNamePrefillOptions {
  module: 'device-manager-ui' | 'jetlinks-space-ui'
  scope: () => string | undefined
  confirmationTarget?: () => HTMLElement | undefined
  scopeLabel: () => string
  isCurrent: (context: HomeAgentCapabilityContext) => boolean
  read: () => string | undefined
  edited: () => boolean
  set: (name: string) => void
  maxLength: number
  label: () => string
  description: () => string
}

export function createNewNamePrefillTool(options: NewNamePrefillOptions) {
  const t = (key: string) => i18n.global.t('components.AiChat.namePrefill.' + key)
  const scope = options.scope()
  const label = options.label()
  const title = t('title')
  const message = t('confirm')
  return defineClientTool({
    id: 'home_agent_prefill_name',
    description: { text: options.description(), capabilities: ['page.new-name.prefill'] },
    presentation: { displayName: title },
    inputs: [{ id: 'name', description: label, required: true,
      valueType: { type: 'string', minLength: 1, maxLength: options.maxLength } }],
    owner: { module: options.module, group: 'new-name' },
    output: clientToolOutput.stateChange({ name: 'name-prefill', shape: 'form.name.prefill', transition: 'MUTATION' }),
    ...confirmedPrefill<{ name: string }>({
      confirmationTarget: options.confirmationTarget,
      title, message, okText: t('apply'), cancelText: t('cancel'), applied: t('applied'),
      isCurrent: context => !!scope && options.scope() === scope && options.isCurrent(context),
      protectedField: () => options.edited() || !!options.read(),
      preview(args) {
        const target = options.scopeLabel()
        if (!target?.trim() || !label?.trim() || !Object.hasOwn(args, 'name') || Object.keys(args).length !== 1
          || typeof args.name !== 'string' || !args.name.trim() || args.name.length > options.maxLength) return
        return { fields: ['name'], content: [message, JSON.stringify(target), label + ' · ' + JSON.stringify(args.name)].join('\n') }
      },
      apply: ({ name }) => options.set(name),
      reject: reason => clientToolResult.failure({
        code: 'name.prefill.' + reason, message: t(reason),
        failureDisposition: reason === 'invalid' ? 'request' : 'tool', recoveryAction: 'terminal', retryable: false,
      }),
    }),
  })
}
