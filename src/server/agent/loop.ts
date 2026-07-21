/**
 * The real tool-calling agent loop (docs/02-tool-design.md). The model
 * decides which tools to call and in what order — nothing here hardcodes
 * a fixed sequence. The loop stops when the model returns a final text
 * answer or MAX_STEPS is hit.
 *
 * Defense in depth: if a run ever ends without the model having proposed
 * or explicitly escalated anything, this loop calls `escalate` itself
 * before completing the run. "When in doubt, escalate" is therefore a
 * property of the code, not just an instruction in the system prompt.
 */

import Groq from 'groq-sdk'
import type { ChatCompletionMessageParam } from 'groq-sdk/resources/chat/completions'
import { ZodError } from 'zod'

import { getOrder, getCustomerOrders } from '#/server/tools/read-tools.js'
import {
  escalate,
  proposeCancellation,
  proposeRefund,
  proposeReplacement,
} from '#/server/tools/proposal-tools.js'
import type { ProposalResult } from '#/server/tools/proposal-tools.js'
import {
  escalateInputSchema,
  getCustomerOrdersInputSchema,
  getOrderInputSchema,
  proposeCancellationInputSchema,
  proposeRefundInputSchema,
  proposeReplacementInputSchema,
} from './schemas.js'
import { AGENT_TOOLS } from './tools.js'
import {
  completeAgentRun,
  createAgentRun,
  logToolCall,
} from './traceability.js'
import type { $Enums } from '#/generated/prisma/client.js'

const groq = new Groq()
const MODEL = process.env.GROQ_MODEL ?? 'llama-3.3-70b-versatile'
const MAX_STEPS = 8
const MAX_MODEL_RETRIES = 2

async function createChatCompletion(
  messages: Array<ChatCompletionMessageParam>,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await groq.chat.completions.create({
        model: MODEL,
        max_tokens: 1024,
        tools: AGENT_TOOLS,
        messages,
      })
    } catch (error) {
      if (!(error instanceof Groq.APIError) || attempt >= MAX_MODEL_RETRIES) {
        throw error
      }
    }
  }
}

const SYSTEM_PROMPT = `You are a support triage agent for an e-commerce store.

Read the customer's request and use the read-only tools to look up real
order data — never assume an order id is valid or invent order details.
Then propose exactly one action via a propose_* tool, or call escalate if
you are not confident enough to propose anything specific.

An incorrect refund or cancellation is significantly worse than escalating
too often. When in doubt, escalate.

Never tell the customer a refund or cancellation has happened until a
propose_* tool result confirms it (status "auto_approved"). If a tool
result has status "escalated", tell the customer their request has been
flagged for a specialist to review — do not claim it was completed.`

export interface RunAgentParams {
  supportRequestId: number
  customerId: number
  requestText: string
}

export interface RunAgentResult {
  agentRunId: number
  finalResponse: string
}

export async function runAgent(
  params: RunAgentParams,
): Promise<RunAgentResult> {
  const { supportRequestId, customerId, requestText } = params
  const agentRunId = await createAgentRun(supportRequestId)

  const messages: Array<ChatCompletionMessageParam> = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Customer (id: ${customerId}) says: "${requestText}"`,
    },
  ]

  let lastProposal: ProposalResult | null = null
  let finalText = ''
  let loopError: string | null = null

  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const response = await createChatCompletion(messages)

      const message = response.choices[0].message
      messages.push({
        role: 'assistant',
        content: message.content,
        tool_calls: message.tool_calls,
      })

      const toolCalls = message.tool_calls ?? []

      if (toolCalls.length === 0) {
        finalText = message.content ?? ''
        break
      }

      for (const toolCall of toolCalls) {
        const parsedInput = parseArguments(toolCall.function.arguments)
        const { output, proposal } = await dispatchTool(
          toolCall.function.name,
          parsedInput,
          { agentRunId, customerId },
        )
        if (proposal) lastProposal = proposal

        await logToolCall(
          agentRunId,
          step,
          toolCall.function.name,
          parsedInput,
          output,
        )

        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(output),
        })
      }
    }
  } catch (error) {
    console.error('Agent loop failed:', error)
    loopError = extractFailureReason(error)
  }

  if (!lastProposal) {
    lastProposal = await escalate({
      agentRunId,
      orderId: null,
      requesterCustomerId: customerId,
      reason: loopError
        ? `Agent run failed unexpectedly and was escalated for safety: ${loopError}`
        : finalText
          ? 'Agent produced a final response without proposing an action or escalating explicitly.'
          : 'Agent did not resolve the request within the step limit.',
    })
  }

  const outcome = mapProposalToOutcome(lastProposal)
  const responseForCustomer = finalText || fallbackResponse(lastProposal)
  await completeAgentRun(agentRunId, {
    outcome,
    finalResponse: responseForCustomer,
  })

  return { agentRunId, finalResponse: responseForCustomer }
}

function parseArguments(rawArguments: string): unknown {
  try {
    return JSON.parse(rawArguments)
  } catch {
    return {}
  }
}

// Groq wraps a provider error's own message in a stringified JSON body
// (e.g. `400 {"error":{"message":"...","code":"tool_use_failed",...}}`) —
// not something a reviewer should have to parse by eye in the queue.
// Pull out just the human-readable message, ignoring status code, error
// type, and the raw `failed_generation` payload.
function extractFailureReason(error: unknown): string {
  if (!(error instanceof Error)) return 'Unknown agent error.'

  if (error instanceof Groq.APIError) {
    const body = error.error as
      | { error?: { message?: string }; message?: string }
      | null
      | undefined
    const nestedMessage = body?.error?.message ?? body?.message
    if (typeof nestedMessage === 'string') return nestedMessage
  }

  const match = /"message"\s*:\s*"([^"]+)"/.exec(error.message)
  if (match) return match[1]

  return error.message
}

function mapProposalToOutcome(result: ProposalResult): $Enums.AgentRunOutcome {
  if (result.status === 'auto_approved') return 'auto_executed'
  if (result.status === 'escalated') return 'escalated'
  return 'error'
}

function fallbackResponse(result: ProposalResult): string {
  if (result.status === 'auto_approved')
    return 'Your request has been processed automatically.'
  return "I've flagged this request for a specialist to review."
}

interface DispatchContext {
  agentRunId: number
  customerId: number
}

async function dispatchTool(
  name: string,
  rawInput: unknown,
  ctx: DispatchContext,
): Promise<{ output: unknown; proposal: ProposalResult | null }> {
  try {
    switch (name) {
      case 'get_order': {
        const input = getOrderInputSchema.parse(rawInput)
        return { output: await getOrder(input.order_id), proposal: null }
      }
      case 'get_customer_orders': {
        getCustomerOrdersInputSchema.parse(rawInput)
        return {
          output: await getCustomerOrders(ctx.customerId),
          proposal: null,
        }
      }
      case 'propose_refund': {
        const input = proposeRefundInputSchema.parse(rawInput)
        const result = await proposeRefund({
          orderId: input.order_id,
          amountCents: input.amount_cents,
          reason: input.reason,
          requesterCustomerId: ctx.customerId,
          agentRunId: ctx.agentRunId,
        })
        return { output: result, proposal: result }
      }
      case 'propose_cancellation': {
        const input = proposeCancellationInputSchema.parse(rawInput)
        const result = await proposeCancellation({
          orderId: input.order_id,
          reason: input.reason,
          requesterCustomerId: ctx.customerId,
          agentRunId: ctx.agentRunId,
        })
        return { output: result, proposal: result }
      }
      case 'propose_replacement': {
        const input = proposeReplacementInputSchema.parse(rawInput)
        const result = await proposeReplacement({
          orderId: input.order_id,
          reason: input.reason,
          requesterCustomerId: ctx.customerId,
          agentRunId: ctx.agentRunId,
        })
        return { output: result, proposal: result }
      }
      case 'escalate': {
        const input = escalateInputSchema.parse(rawInput)
        const result = await escalate({
          orderId: input.order_id ?? null,
          reason: input.reason,
          requesterCustomerId: ctx.customerId,
          agentRunId: ctx.agentRunId,
        })
        return { output: result, proposal: result }
      }
      default:
        return { output: { error: `Unknown tool: ${name}` }, proposal: null }
    }
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        output: { error: `Invalid input for ${name}: ${error.message}` },
        proposal: null,
      }
    }
    throw error
  }
}
