import { prisma } from '#/db.js'
import {
  canCancel,
  canRefund,
  describeGuardrailFailure,
} from '#/server/guardrails.js'
import type { GuardrailOrder } from '#/server/guardrails.js'
import { isAutoApprovableRefundAmount } from '#/server/policy.js'
import { executeGuardedAction } from '#/server/actions/executeGuardedAction.js'

export type ProposalResult =
  | { status: 'auto_approved'; actionId: number }
  | { status: 'escalated'; actionId: number; reason: string }
  | { status: 'failed'; actionId: number; reason: string }

interface ProposeRefundInput {
  orderId: number
  amountCents: number
  reason: string
  requesterCustomerId: number
  agentRunId: number
}

interface ProposeCancellationInput {
  orderId: number
  reason: string
  requesterCustomerId: number
  agentRunId: number
}

interface ProposeReplacementInput {
  orderId: number
  reason: string
  requesterCustomerId: number
  agentRunId: number
}

interface EscalateInput {
  orderId: number | null
  reason: string
  requesterCustomerId: number
  agentRunId: number
}

async function findOrderForGuardrails(
  orderId: number,
): Promise<GuardrailOrder | null> {
  const order = await prisma.order.findUnique({ where: { id: orderId } })
  if (!order) return null
  return {
    id: order.id,
    customerId: order.customerId,
    status: order.status,
    amountPaid: order.amountPaid,
    amountRefunded: order.amountRefunded,
  }
}

async function runExecutionAndReport(
  actionId: number,
): Promise<ProposalResult> {
  const result = await executeGuardedAction(actionId)
  if (result.status === 'executed') {
    return { status: 'auto_approved', actionId }
  }
  return { status: 'failed', actionId, reason: result.reason }
}

export async function proposeRefund(
  input: ProposeRefundInput,
): Promise<ProposalResult> {
  const order = await findOrderForGuardrails(input.orderId)

  if (!order) {
    const action = await prisma.proposedAction.create({
      data: {
        agentRunId: input.agentRunId,
        orderId: null,
        actionType: 'refund',
        payloadJson: {
          amountCents: input.amountCents,
          requesterCustomerId: input.requesterCustomerId,
        },
        guardrailResult: 'fail',
        guardrailReason: `No order found with id ${input.orderId}.`,
        status: 'pending',
        reasoning: input.reason,
      },
    })
    return {
      status: 'escalated',
      actionId: action.id,
      reason: `No order found with id ${input.orderId}.`,
    }
  }

  const check = canRefund(order, input.amountCents, input.requesterCustomerId)
  const withinAutoThreshold =
    check.ok && isAutoApprovableRefundAmount(input.amountCents)

  const action = await prisma.proposedAction.create({
    data: {
      agentRunId: input.agentRunId,
      orderId: order.id,
      actionType: 'refund',
      payloadJson: {
        amountCents: input.amountCents,
        requesterCustomerId: input.requesterCustomerId,
      },
      guardrailResult: check.ok ? 'pass' : 'fail',
      guardrailReason: check.ok ? null : describeGuardrailFailure(check.reason),
      status: withinAutoThreshold ? 'auto_approved' : 'pending',
      reasoning: input.reason,
    },
  })

  if (!check.ok) {
    return {
      status: 'escalated',
      actionId: action.id,
      reason: describeGuardrailFailure(check.reason),
    }
  }
  if (!withinAutoThreshold) {
    return {
      status: 'escalated',
      actionId: action.id,
      reason:
        'Refund exceeds the auto-approval threshold and requires human review.',
    }
  }

  return runExecutionAndReport(action.id)
}

export async function proposeCancellation(
  input: ProposeCancellationInput,
): Promise<ProposalResult> {
  const order = await findOrderForGuardrails(input.orderId)

  if (!order) {
    const action = await prisma.proposedAction.create({
      data: {
        agentRunId: input.agentRunId,
        orderId: null,
        actionType: 'cancellation',
        payloadJson: { requesterCustomerId: input.requesterCustomerId },
        guardrailResult: 'fail',
        guardrailReason: `No order found with id ${input.orderId}.`,
        status: 'pending',
        reasoning: input.reason,
      },
    })
    return {
      status: 'escalated',
      actionId: action.id,
      reason: `No order found with id ${input.orderId}.`,
    }
  }

  const check = canCancel(order, input.requesterCustomerId)

  const action = await prisma.proposedAction.create({
    data: {
      agentRunId: input.agentRunId,
      orderId: order.id,
      actionType: 'cancellation',
      payloadJson: { requesterCustomerId: input.requesterCustomerId },
      guardrailResult: check.ok ? 'pass' : 'fail',
      guardrailReason: check.ok ? null : describeGuardrailFailure(check.reason),
      status: check.ok ? 'auto_approved' : 'pending',
      reasoning: input.reason,
    },
  })

  if (!check.ok) {
    return {
      status: 'escalated',
      actionId: action.id,
      reason: describeGuardrailFailure(check.reason),
    }
  }

  return runExecutionAndReport(action.id)
}

export async function proposeReplacement(
  input: ProposeReplacementInput,
): Promise<ProposalResult> {
  const order = await findOrderForGuardrails(input.orderId)
  const guardrailReason = order
    ? 'Replacements always require human review (physical goods movement).'
    : `No order found with id ${input.orderId}.`

  const action = await prisma.proposedAction.create({
    data: {
      agentRunId: input.agentRunId,
      orderId: order ? order.id : null,
      actionType: 'replacement',
      payloadJson: { requesterCustomerId: input.requesterCustomerId },
      guardrailResult: 'fail',
      guardrailReason,
      status: 'pending',
      reasoning: input.reason,
    },
  })

  return { status: 'escalated', actionId: action.id, reason: guardrailReason }
}

export async function escalate(input: EscalateInput): Promise<ProposalResult> {
  // Resolve the order id server-side rather than trusting it — a
  // hallucinated id would otherwise violate the FK constraint on
  // ProposedAction.orderId and crash the run instead of escalating.
  const order =
    input.orderId == null ? null : await findOrderForGuardrails(input.orderId)

  const action = await prisma.proposedAction.create({
    data: {
      agentRunId: input.agentRunId,
      orderId: order ? order.id : null,
      actionType: 'escalation',
      payloadJson: { requesterCustomerId: input.requesterCustomerId },
      guardrailResult: 'fail',
      guardrailReason: input.reason,
      status: 'pending',
      reasoning: input.reason,
    },
  })

  return { status: 'escalated', actionId: action.id, reason: input.reason }
}
