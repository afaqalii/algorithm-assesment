import { prisma } from '#/db.js'
import type { Prisma, $Enums } from '#/generated/prisma/client.js'

export async function createAgentRun(
  supportRequestId: number,
): Promise<number> {
  const run = await prisma.agentRun.create({
    data: { supportRequestId, status: 'running' },
  })
  return run.id
}

export async function logToolCall(
  agentRunId: number,
  sequenceNo: number,
  toolName: string,
  input: unknown,
  output: unknown,
): Promise<void> {
  await prisma.toolCall.create({
    data: {
      agentRunId,
      sequenceNo,
      toolName,
      inputJson: input as Prisma.InputJsonValue,
      outputJson: output as Prisma.InputJsonValue,
    },
  })
}

export async function completeAgentRun(
  agentRunId: number,
  params: { outcome: $Enums.AgentRunOutcome; finalResponse: string },
): Promise<void> {
  await prisma.agentRun.update({
    where: { id: agentRunId },
    data: {
      status: 'completed',
      outcome: params.outcome,
      finalResponse: params.finalResponse,
      completedAt: new Date(),
    },
  })
}

export async function failAgentRun(
  agentRunId: number,
  finalResponse: string,
): Promise<void> {
  await prisma.agentRun.update({
    where: { id: agentRunId },
    data: {
      status: 'failed',
      outcome: 'error',
      finalResponse,
      completedAt: new Date(),
    },
  })
}
