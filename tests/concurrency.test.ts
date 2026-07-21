/**
 * Live-DB concurrency tests (docs/04-concurrency.md). These hit a real
 * Postgres via DATABASE_URL — they are the direct proof for the two
 * scenarios reviewers test live:
 *   1. Two simultaneous refund attempts on the same order -> exactly one
 *      `refunds` row succeeds.
 *   2. Two simultaneous approvals of the same escalation -> exactly one
 *      execution, the loser gets a clean conflict result.
 */

import { beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '../src/db'
import { executeGuardedAction } from '../src/server/actions/executeGuardedAction'
import { approveEscalation } from '../src/server/actions/reviewDecision'

async function resetDb() {
  await prisma.reviewerDecision.deleteMany()
  await prisma.refund.deleteMany()
  await prisma.proposedAction.deleteMany()
  await prisma.toolCall.deleteMany()
  await prisma.agentRun.deleteMany()
  await prisma.supportRequest.deleteMany()
  await prisma.order.deleteMany()
  await prisma.customer.deleteMany()
}

async function seedAgentRun(customerId: number) {
  const supportRequest = await prisma.supportRequest.create({
    data: { customerId, rawText: 'test request' },
  })
  const agentRun = await prisma.agentRun.create({
    data: { supportRequestId: supportRequest.id, status: 'running' },
  })
  return agentRun.id
}

beforeEach(async () => {
  await resetDb()
})

describe('concurrent refunds on the same order', () => {
  it('lets exactly one of two simultaneous refund proposals succeed', async () => {
    const customer = await prisma.customer.create({
      data: { name: 'Race Test Customer', email: 'race-refund@example.com' },
    })
    const order = await prisma.order.create({
      data: {
        customerId: customer.id,
        status: 'placed',
        amountPaid: 10_000,
        amountRefunded: 0,
      },
    })
    const agentRunId = await seedAgentRun(customer.id)

    const [actionA, actionB] = await Promise.all([
      prisma.proposedAction.create({
        data: {
          agentRunId,
          orderId: order.id,
          actionType: 'refund',
          payloadJson: { amountCents: 6_000, requesterCustomerId: customer.id },
          guardrailResult: 'pass',
          status: 'auto_approved',
          reasoning: 'race test A',
        },
      }),
      prisma.proposedAction.create({
        data: {
          agentRunId,
          orderId: order.id,
          actionType: 'refund',
          payloadJson: { amountCents: 6_000, requesterCustomerId: customer.id },
          guardrailResult: 'pass',
          status: 'auto_approved',
          reasoning: 'race test B',
        },
      }),
    ])

    const [resultA, resultB] = await Promise.all([
      executeGuardedAction(actionA.id),
      executeGuardedAction(actionB.id),
    ])

    const statuses = [resultA.status, resultB.status].sort()
    expect(statuses).toEqual(['executed', 'failed'])

    const refunds = await prisma.refund.findMany({
      where: { orderId: order.id },
    })
    expect(refunds).toHaveLength(1)
    expect(refunds[0].status).toBe('succeeded')

    const finalOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    })
    expect(finalOrder.amountRefunded).toBe(6_000)
  })
})

describe('concurrent approval of the same escalation', () => {
  it('executes exactly once when two reviewers approve simultaneously', async () => {
    const customer = await prisma.customer.create({
      data: { name: 'Race Test Customer 2', email: 'race-approve@example.com' },
    })
    const order = await prisma.order.create({
      data: {
        customerId: customer.id,
        status: 'placed',
        amountPaid: 5_000,
        amountRefunded: 0,
      },
    })
    const agentRunId = await seedAgentRun(customer.id)

    const action = await prisma.proposedAction.create({
      data: {
        agentRunId,
        orderId: order.id,
        actionType: 'cancellation',
        payloadJson: { requesterCustomerId: customer.id },
        guardrailResult: 'pass',
        status: 'pending',
        reasoning: 'race test cancellation',
      },
    })

    const [resultA, resultB] = await Promise.all([
      approveEscalation(action.id, 'Reviewer A'),
      approveEscalation(action.id, 'Reviewer B'),
    ])

    const statuses = [resultA.status, resultB.status].sort()
    expect(statuses).toEqual(['conflict', 'executed'])

    const finalOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    })
    expect(finalOrder.status).toBe('cancelled')

    const decisions = await prisma.reviewerDecision.findMany({
      where: { proposedActionId: action.id },
    })
    expect(decisions).toHaveLength(1)
  })
})
