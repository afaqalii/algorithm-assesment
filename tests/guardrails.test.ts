import { describe, expect, it } from 'vitest'

import { canCancel, canRefund } from '../src/server/guardrails'
import type { GuardrailOrder } from '../src/server/guardrails'

function order(overrides: Partial<GuardrailOrder> = {}): GuardrailOrder {
  return {
    id: 1,
    customerId: 42,
    status: 'placed',
    amountPaid: 10_000,
    amountRefunded: 0,
    ...overrides,
  }
}

describe('canRefund', () => {
  it('allows a refund within the remaining balance', () => {
    expect(canRefund(order(), 5_000, 42)).toEqual({ ok: true })
  })

  it('allows a refund of exactly the remaining balance', () => {
    expect(canRefund(order({ amountRefunded: 4_000 }), 6_000, 42)).toEqual({
      ok: true,
    })
  })

  it('rejects a refund larger than the amount paid', () => {
    expect(canRefund(order(), 10_001, 42)).toEqual({
      ok: false,
      reason: 'exceeds_remaining_balance',
    })
  })

  it('rejects a refund larger than what remains after a prior partial refund', () => {
    const partiallyRefunded = order({ amountRefunded: 7_000 })
    expect(canRefund(partiallyRefunded, 3_001, 42)).toEqual({
      ok: false,
      reason: 'exceeds_remaining_balance',
    })
  })

  it('rejects any refund on an already fully refunded order', () => {
    const fullyRefunded = order({ amountRefunded: 10_000 })
    expect(canRefund(fullyRefunded, 1, 42)).toEqual({
      ok: false,
      reason: 'already_refunded',
    })
  })

  it('rejects a zero or negative refund amount', () => {
    expect(canRefund(order(), 0, 42)).toEqual({
      ok: false,
      reason: 'invalid_amount',
    })
    expect(canRefund(order(), -500, 42)).toEqual({
      ok: false,
      reason: 'invalid_amount',
    })
  })

  it('rejects a refund requested by someone other than the order owner', () => {
    expect(canRefund(order({ customerId: 42 }), 1_000, 99)).toEqual({
      ok: false,
      reason: 'customer_mismatch',
    })
  })

  it('reports customer_mismatch even if the amount would also be invalid', () => {
    // Mismatch is checked first so the reviewer sees the more serious reason.
    expect(canRefund(order({ customerId: 42 }), -1, 99)).toEqual({
      ok: false,
      reason: 'customer_mismatch',
    })
  })
})

describe('canCancel', () => {
  it('allows cancelling an order that has not shipped', () => {
    expect(canCancel(order({ status: 'placed' }), 42)).toEqual({ ok: true })
  })

  it('rejects cancelling a shipped order', () => {
    expect(canCancel(order({ status: 'shipped' }), 42)).toEqual({
      ok: false,
      reason: 'already_shipped',
    })
  })

  it('rejects cancelling a delivered order', () => {
    expect(canCancel(order({ status: 'delivered' }), 42)).toEqual({
      ok: false,
      reason: 'already_shipped',
    })
  })

  it('rejects cancelling an already-cancelled order', () => {
    expect(canCancel(order({ status: 'cancelled' }), 42)).toEqual({
      ok: false,
      reason: 'already_cancelled',
    })
  })

  it('rejects cancelling an order requested by someone other than its owner', () => {
    expect(canCancel(order({ customerId: 42, status: 'placed' }), 99)).toEqual({
      ok: false,
      reason: 'customer_mismatch',
    })
  })
})
