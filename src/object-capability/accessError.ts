export type ObjectAccessFailureKind = 'unavailable' | 'timeout' | 'missing' | 'conflict' | 'forbidden' | 'rejected' | 'failed'

/** Interpret public reason codes, without inferring absence from an incomplete discovery or a bare 404. */
export function objectAccessFailure(cause: unknown): { kind: ObjectAccessFailureKind; retryable: boolean } {
  const error = cause as { status?: number; code?: string; response?: { status?: number; data?: { code?: string } } } | undefined
  const status = error?.response?.status ?? error?.status
  const code = error?.response?.data?.code ?? error?.code
  let kind: ObjectAccessFailureKind = 'failed'
  if (status === 401 || status === 403) kind = 'forbidden'
  else if (code === 'operation.device_rejected') kind = 'rejected'
  else if (code === 'error.relation.definition_missing') kind = 'missing'
  else if (code === 'error.relation.definition_conflict' || code === 'error.ontology.binding_conflict') kind = 'conflict'
  else if (status === 504 || ['ECONNABORTED', 'ETIMEDOUT', 'time_out', 'error.ontology.query_timeout'].includes(code || '')) kind = 'timeout'
  else if (status === 503 || ['ERR_NETWORK', 'error.relation.source_unavailable', 'error.ontology.source_unavailable'].includes(code || '')) kind = 'unavailable'
  return { kind, retryable: ['unavailable', 'timeout', 'failed'].includes(kind) }
}
