import { prisma } from '#/db.js'
import { executeGuardedAction } from './executeGuardedAction.js'

export type ReviewDecisionResult =
  | { status: 'executed'; proposedActionId: number }
  | { status: 'rejected'; proposedActionId: number }
  | { status: 'failed'; proposedActionId: number; reason: string }
  | { status: 'conflict'; proposedActionId: number; message: string }

async function describeConflict(proposedActionId: number): Promise<string> {
  const current = await prisma.proposedAction.findUnique({
    where: { id: proposedActionId },
    include: { reviewerDecisions: { orderBy: { decidedAt: 'desc' }, take: 1 } },
  })
  if (!current) return 'This action no longer exists.'
  const decidedBy = current.reviewerDecisions[0]?.reviewerName
  if (decidedBy) return `Already ${current.status} by ${decidedBy}.`
  return `This action is already ${current.status} and can no longer be reviewed.`
}

export async function approveEscalation(
  proposedActionId: number,
  reviewerName: string,
): Promise<ReviewDecisionResult> {
  const claimed = await prisma.proposedAction.updateMany({
    where: { id: proposedActionId, status: 'pending' },
    data: { status: 'approved' },
  })

  if (claimed.count === 0) {
    return {
      status: 'conflict',
      proposedActionId,
      message: await describeConflict(proposedActionId),
    }
  }

  await prisma.reviewerDecision.create({
    data: { proposedActionId, reviewerName, decision: 'approved' },
  })

  const action = await prisma.proposedAction.findUniqueOrThrow({
    where: { id: proposedActionId },
  })

  if (action.actionType !== 'refund' && action.actionType !== 'cancellation') {
    return { status: 'executed', proposedActionId }
  }

  const result = await executeGuardedAction(proposedActionId)
  if (result.status === 'executed') {
    return { status: 'executed', proposedActionId }
  }
  return { status: 'failed', proposedActionId, reason: result.reason }
}

export async function rejectEscalation(
  proposedActionId: number,
  reviewerName: string,
  note?: string,
): Promise<ReviewDecisionResult> {
  const claimed = await prisma.proposedAction.updateMany({
    where: { id: proposedActionId, status: 'pending' },
    data: { status: 'rejected' },
  })

  if (claimed.count === 0) {
    return {
      status: 'conflict',
      proposedActionId,
      message: await describeConflict(proposedActionId),
    }
  }

  await prisma.reviewerDecision.create({
    data: { proposedActionId, reviewerName, decision: 'rejected', note },
  })

  return { status: 'rejected', proposedActionId }
}
