import { clientToolResult, type ClientToolDefinition } from './clientToolApi'
import type { HomeAgentCapabilityContext } from './homeAgentContracts'

type Receipt<K> = { status: 'prefilled'; fields: K[]; saved: false }
type Reason = 'unavailable' | 'invalid' | 'conflict'

/** The page supplies a closed proposal, its visible labels and a local-only setter. */
export function confirmedPrefill<T extends Record<string, string | number | undefined>>(
  options: {
    confirmationTarget?: () => HTMLElement | undefined
    title: string
    message: string
    okText: string
    cancelText: string
    applied: string
    isCurrent: (context: HomeAgentCapabilityContext) => boolean
    preview: (args: T) => { fields: (keyof T)[]; content: string } | undefined
    protectedField: (field: keyof T) => boolean
    apply: (proposal: T) => void
    reject: (reason: Reason) => ReturnType<typeof clientToolResult.failure>
  },
): Pick<ClientToolDefinition<T, HomeAgentCapabilityContext, Receipt<keyof T>>, 'effect' | 'prepare' | 'execute'> {
  const { isCurrent, reject, protectedField } = options
  const seen = new Set<string>()
  let pending: { id: string; proposal: T; content: string } | undefined
  const preview = (args: T) => {
    const result = options.preview(args)
    if (result?.fields.length && result.content?.trim()) return result
  }
  return {
    effect: {
      kind: 'EXTERNAL_ACTION', idempotency: 'NON_IDEMPOTENT', reversible: true,
      confirmation: {
        requireExplicitApproval: true, title: options.title, content: options.message,
        okText: options.okText, cancelText: options.cancelText,
      },
    },
    prepare(args, context, call) {
      if (!call.id || seen.has(call.id) || pending || call.signal?.aborted || !isCurrent(context)) return reject('unavailable')
      const checked = preview(args)
      if (!checked) return reject('invalid')
      if (checked.fields.some(protectedField)) return reject('conflict')
      seen.add(call.id)
      const ticket = { id: call.id, proposal: { ...args }, content: checked.content }
      pending = ticket
      return {
        arguments: { ...args },
        confirmation: {
          content: ticket.content,
          confirmationTarget: options.confirmationTarget && (() =>
            pending === ticket && isCurrent(context) ? options.confirmationTarget?.() : undefined),
        },
        cancel: () => { if (pending === ticket) pending = undefined },
      }
    },
    execute(args, context, call) {
      const ticket = pending
      if (!ticket || ticket.id !== call.id) return reject('unavailable')
      pending = undefined
      if (call.signal?.aborted || !isCurrent(context)) return reject('unavailable')
      const checked = preview(args)
      if (!checked || checked.content !== ticket.content
        || Object.keys(args).length !== Object.keys(ticket.proposal).length
        || checked.fields.some(key => args[key] !== ticket.proposal[key])) return reject('invalid')
      if (checked.fields.some(protectedField)) return reject('conflict')
      options.apply(ticket.proposal)
      return clientToolResult.success<Receipt<keyof T>>({ status: 'prefilled', fields: checked.fields, saved: false },
        { summary: { message: options.applied } })
    },
  }
}
