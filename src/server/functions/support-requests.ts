import { createServerFn } from '@tanstack/react-start'
import { prisma } from '#/db.js'
import { runAgent } from '#/server/agent/loop.js'
import type { QueueRow } from '#/utils/types'
import { submitSupportRequestInput } from './schema'

// submit request to agent
export const submitSupportRequest = createServerFn({ method: 'POST' })
  // validate user request + create support request record in db
  .validator((input: unknown) => submitSupportRequestInput.parse(input))
  .handler(async ({ data }) => {
    const supportRequest = await prisma.supportRequest.create({
      data: { customerId: data.customerId, rawText: data.requestText },
    })

    const result = await runAgent({
      supportRequestId: supportRequest.id,
      customerId: data.customerId,
      requestText: data.requestText,
    })

    return {
      supportRequestId: supportRequest.id,
      agentRunId: result.agentRunId,
      finalResponse: result.finalResponse,
    }
  })

export const listCustomers = createServerFn({ method: 'GET' }).handler(
  async () => {
    const customers = await prisma.customer.findMany({
      orderBy: { name: 'asc' },
    })
    return customers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      email: customer.email,
    }))
  },
)

export const listQueue = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Array<QueueRow>> => {
    const requests = await prisma.supportRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        customer: true,
        agentRuns: {
          orderBy: { startedAt: 'desc' },
          take: 1,
          include: {
            proposedActions: {
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    })

    return requests.map((request) => {
      const agentRun = request.agentRuns.at(0) ?? null
      const decision = agentRun?.proposedActions.at(0) ?? null
      return {
        supportRequestId: request.id,
        customerName: request.customer?.name ?? 'Unknown customer',
        customerEmail: request.customer?.email ?? '',
        requestText: request.rawText,
        createdAt: request.createdAt.toISOString(),
        agentRun: agentRun
          ? {
              id: agentRun.id,
              status: agentRun.status,
              outcome: agentRun.outcome,
              finalResponse: agentRun.finalResponse,
            }
          : null,
        decision: decision
          ? {
              proposedActionId: decision.id,
              actionType: decision.actionType,
              status: decision.status,
              guardrailReason: decision.guardrailReason,
            }
          : null,
      }
    })
  },
)
