import { createServerFn } from '@tanstack/react-start'
import { prisma } from '#/db.js'
import {
  approveEscalation,
  rejectEscalation,
} from '#/server/actions/reviewDecision.js'
import type { EscalationDetail } from '#/utils/types'
import { decisionInput, escalationIdInput } from './schema'
import z from 'zod'

export const getEscalationDetail = createServerFn({ method: 'GET' })
  .validator((input: unknown) => escalationIdInput.parse(input))
  .handler(async ({ data }): Promise<EscalationDetail | { error: string }> => {
    const action = await prisma.proposedAction.findUnique({
      where: { id: data.proposedActionId },
      include: {
        order: { include: { customer: true } },
        agentRun: {
          include: {
            toolCalls: { orderBy: { sequenceNo: 'asc' } },
            supportRequest: { include: { customer: true } },
          },
        },
        reviewerDecisions: { orderBy: { decidedAt: 'desc' } },
      },
    })

    if (!action) {
      return {
        error: `No proposed action found with id ${data.proposedActionId}.`,
      }
    }

    const requester = action.order?.customer
      ? {
          id: action.order.customer.id,
          name: action.order.customer.name,
          email: action.order.customer.email,
        }
      : action.agentRun.supportRequest.customer
        ? {
            id: action.agentRun.supportRequest.customer.id,
            name: action.agentRun.supportRequest.customer.name,
            email: action.agentRun.supportRequest.customer.email,
          }
        : null

    return {
      proposedActionId: action.id,
      status: action.status,
      actionType: action.actionType,
      reasoning: action.reasoning,
      guardrailResult: action.guardrailResult,
      guardrailReason: action.guardrailReason,
      payload: action.payloadJson,
      createdAt: action.createdAt.toISOString(),
      order: action.order
        ? {
            id: action.order.id,
            status: action.order.status,
            amountPaidCents: action.order.amountPaid,
            amountRefundedCents: action.order.amountRefunded,
            shippedAt: action.order.shippedAt
              ? action.order.shippedAt.toISOString()
              : null,
            createdAt: action.order.createdAt.toISOString(),
          }
        : null,
      requester,
      toolCalls: action.agentRun.toolCalls.map((toolCall) => ({
        sequenceNo: toolCall.sequenceNo,
        toolName: toolCall.toolName,
        inputJson: toolCall.inputJson,
        outputJson: toolCall.outputJson,
      })),
      reviewerDecisions: action.reviewerDecisions.map((decision) => ({
        reviewerName: decision.reviewerName,
        decision: decision.decision,
        note: decision.note,
        decidedAt: decision.decidedAt.toISOString(),
      })),
    }
  })

const rejectInput = decisionInput.extend({
  note: z.string().optional(),
})

export const approveEscalationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => decisionInput.parse(input))
  .handler(async ({ data }) => {
    return approveEscalation(data.proposedActionId, data.reviewerName)
  })

export const rejectEscalationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => rejectInput.parse(input))
  .handler(async ({ data }) => {
    return rejectEscalation(data.proposedActionId, data.reviewerName, data.note)
  })
