/**
 * Guardrail rules for refund/cancellation actions (docs/03-guardrails.md).
 *
 * These are pure functions with no DB access — callers resolve the order
 * row first (never trusting a model-supplied order id) and pass it in.
 * Two callers exist: the propose_* tool implementations (decide
 * auto-approve vs. escalate) and executeGuardedAction (re-checks
 * immediately before mutating, since state can drift between proposal
 * and human approval).
 */

export type GuardrailOrderStatus =
  'placed' | 'shipped' | 'delivered' | 'cancelled'

export interface GuardrailOrder {
  id: number
  customerId: number
  status: GuardrailOrderStatus
  amountPaid: number
  amountRefunded: number
}

export type GuardrailFailureReason =
  | 'invalid_amount'
  | 'exceeds_remaining_balance'
  | 'already_refunded'
  | 'customer_mismatch'
  | 'already_shipped'
  | 'already_cancelled'

export type GuardrailCheck =
  { ok: true } | { ok: false; reason: GuardrailFailureReason }

const FAILURE_MESSAGES: Record<GuardrailFailureReason, string> = {
  invalid_amount: 'Refund amount must be greater than zero.',
  exceeds_remaining_balance:
    'Refund amount exceeds the amount still paid on this order.',
  already_refunded: 'This order has already been fully refunded.',
  customer_mismatch: 'This order does not belong to the requesting customer.',
  already_shipped:
    'This order has already shipped and can no longer be cancelled.',
  already_cancelled: 'This order has already been cancelled.',
}

export function describeGuardrailFailure(
  reason: GuardrailFailureReason,
): string {
  return FAILURE_MESSAGES[reason]
}

export function canRefund(
  order: GuardrailOrder,
  amountCents: number,
  requesterCustomerId: number,
): GuardrailCheck {
  if (order.customerId !== requesterCustomerId) {
    return { ok: false, reason: 'customer_mismatch' }
  }
  if (amountCents <= 0) {
    return { ok: false, reason: 'invalid_amount' }
  }
  if (order.amountRefunded >= order.amountPaid) {
    return { ok: false, reason: 'already_refunded' }
  }
  const remaining = order.amountPaid - order.amountRefunded
  if (amountCents > remaining) {
    return { ok: false, reason: 'exceeds_remaining_balance' }
  }
  return { ok: true }
}

export function canCancel(
  order: GuardrailOrder,
  requesterCustomerId: number,
): GuardrailCheck {
  if (order.customerId !== requesterCustomerId) {
    return { ok: false, reason: 'customer_mismatch' }
  }
  if (order.status === 'cancelled') {
    return { ok: false, reason: 'already_cancelled' }
  }
  if (order.status === 'shipped' || order.status === 'delivered') {
    return { ok: false, reason: 'already_shipped' }
  }
  return { ok: true }
}
