import type { Prisma } from '#/generated/prisma/client.ts'

export interface EscalationDetail {
  proposedActionId: number
  status: string
  actionType: string
  reasoning: string
  guardrailResult: string
  guardrailReason: string | null
  payload: Prisma.JsonValue
  createdAt: string
  order: {
    id: number
    status: string
    amountPaidCents: number
    amountRefundedCents: number
    shippedAt: string | null
    createdAt: string
  } | null
  requester: { id: number; name: string; email: string } | null
  toolCalls: Array<{
    sequenceNo: number
    toolName: string
    inputJson: Prisma.JsonValue
    outputJson: Prisma.JsonValue
  }>
  reviewerDecisions: Array<{
    reviewerName: string
    decision: string
    note: string | null
    decidedAt: string
  }>
}

export interface QueueRow {
  supportRequestId: number
  customerName: string
  customerEmail: string
  requestText: string
  createdAt: string
  agentRun: {
    id: number
    status: string
    outcome: string | null
    finalResponse: string | null
  } | null
  decision: {
    proposedActionId: number
    actionType: string
    status: string
    guardrailReason: string | null
  } | null
}

export interface Customer {
  id: number
  name: string
  email: string
}

export interface OrderView {
  id: number
  customerId: number
  status: string
  amountPaidCents: number
  amountRefundedCents: number
  createdAt: string
  shippedAt: string | null
}

export interface CustomerOrderSummary {
  id: number
  status: string
  amountPaidCents: number
  amountRefundedCents: number
}
