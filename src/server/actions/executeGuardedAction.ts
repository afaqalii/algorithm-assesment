import { prisma } from '#/db.js'
import { Prisma } from '#/generated/prisma/client.ts'
import {
  canCancel,
  canRefund,
  describeGuardrailFailure,
} from '#/server/guardrails.js'
import type { GuardrailOrder } from '#/server/guardrails.js'

export type ExecuteGuardedActionResult =
  | { status: 'executed'; proposedActionId: number }
  | { status: 'failed'; proposedActionId: number; reason: string }

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  )
}

function toGuardrailOrder(order: {
  id: number
  customerId: number
  status: string
  amountPaid: number
  amountRefunded: number
}): GuardrailOrder {
  return {
    id: order.id,
    customerId: order.customerId,
    status: order.status as GuardrailOrder['status'],
    amountPaid: order.amountPaid,
    amountRefunded: order.amountRefunded,
  }
}

export async function executeGuardedAction(
  proposedActionId: number,
): Promise<ExecuteGuardedActionResult> {
  return prisma.$transaction(async (tx) => {
    const action = await tx.proposedAction.findUnique({
      where: { id: proposedActionId },
    })
    if (!action) {
      return {
        status: 'failed',
        proposedActionId,
        reason: 'Proposed action not found.',
      }
    }
    if (action.status === 'executed') {
      // Already executed (e.g. re-entrant call) — report success, don't redo the mutation.
      return { status: 'executed', proposedActionId }
    }
    if (
      action.status !== 'pending' &&
      action.status !== 'auto_approved' &&
      action.status !== 'approved'
    ) {
      return {
        status: 'failed',
        proposedActionId,
        reason: `Action is ${action.status}, not executable.`,
      }
    }

    const fail = async (
      reason: string,
    ): Promise<ExecuteGuardedActionResult> => {
      await tx.proposedAction.update({
        where: { id: action.id },
        data: { status: 'failed' },
      })
      return { status: 'failed', proposedActionId, reason }
    }

    if (action.orderId == null) {
      return fail('No order is associated with this action.')
    }

    const order = await tx.order.findUnique({ where: { id: action.orderId } })
    if (!order) {
      return fail('Order no longer exists.')
    }

    const payload = action.payloadJson as Record<string, unknown>
    const requesterCustomerId = payload.requesterCustomerId as number

    if (action.actionType === 'refund') {
      const amountCents = payload.amountCents as number
      const check = canRefund(
        toGuardrailOrder(order),
        amountCents,
        requesterCustomerId,
      )
      if (!check.ok) {
        return fail(describeGuardrailFailure(check.reason))
      }

      // a concurrent second refund attempt gets a real Postgres uniqueness violation
      await tx.$executeRaw`SAVEPOINT refund_insert`
      try {
        await tx.refund.create({
          data: {
            orderId: order.id,
            proposedActionId: action.id,
            amount: amountCents,
            status: 'succeeded',
            idempotencyKey: `proposed-action-${action.id}`,
          },
        })
        await tx.$executeRaw`RELEASE SAVEPOINT refund_insert`
      } catch (error) {
        // fails safely
        if (isUniqueConstraintViolation(error)) {
          await tx.$executeRaw`ROLLBACK TO SAVEPOINT refund_insert`
          return fail(
            'A refund for this order is already in progress or has already completed.',
          )
        }
        throw error
      }

      await tx.order.update({
        where: { id: order.id },
        data: { amountRefunded: { increment: amountCents } },
      })
      await tx.proposedAction.update({
        where: { id: action.id },
        data: { status: 'executed' },
      })
      return { status: 'executed', proposedActionId }
    }

    if (action.actionType === 'cancellation') {
      const check = canCancel(toGuardrailOrder(order), requesterCustomerId)
      if (!check.ok) {
        return fail(describeGuardrailFailure(check.reason))
      }

      // change order status to "cancelled"
      const updated = await tx.order.updateMany({
        where: { id: order.id, status: 'placed' },
        data: { status: 'cancelled' },
      })
      if (updated.count === 0) {
        return fail(
          'Order state changed before cancellation could complete (likely already shipped).',
        )
      }
      // mark action as executed
      await tx.proposedAction.update({
        where: { id: action.id },
        data: { status: 'executed' },
      })
      return { status: 'executed', proposedActionId }
    }

    return fail(
      `Action type "${action.actionType}" has no guarded execution path.`,
    )
  })
}
