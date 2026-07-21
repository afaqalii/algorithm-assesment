import type { EscalationDetail } from './types'

export function formatActionSummary(detail: EscalationDetail): string {
  const payload = detail.payload as { amountCents?: number } | null
  switch (detail.actionType) {
    case 'refund':
      return `Refund $${((payload?.amountCents ?? 0) / 100).toFixed(2)} — order #${detail.order?.id ?? '?'}`
    case 'cancellation':
      return `Cancel order #${detail.order?.id ?? '?'}`
    case 'replacement':
      return `Send replacement — order #${detail.order?.id ?? '?'}`
    default:
      return `Escalation — ${detail.order ? `order #${detail.order.id}` : 'no order matched'}`
  }
}
