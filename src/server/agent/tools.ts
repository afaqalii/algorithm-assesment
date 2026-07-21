import type { ChatCompletionTool } from 'groq-sdk/resources/chat/completions'

export const AGENT_TOOLS: Array<ChatCompletionTool> = [
  {
    type: 'function',
    function: {
      name: 'get_order',
      description:
        'Look up a single order by id. Returns {error} if not found — never assume an order exists or guess its details.',
      parameters: {
        type: 'object',
        properties: {
          order_id: {
            type: 'integer',
            description: 'The numeric order id, e.g. 1043.',
          },
        },
        required: ['order_id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_customer_orders',
      description:
        "List the requesting customer's own orders, to resolve vague references like 'my order' when no order id was given.",
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_refund',
      description:
        'Propose a refund for an order. Internally checks guardrails and policy and either auto-executes or creates a pending escalation for a human reviewer. Returns the resulting status — you cannot execute refunds directly.',
      parameters: {
        type: 'object',
        properties: {
          order_id: { type: 'integer' },
          amount_cents: {
            type: 'integer',
            description: 'Refund amount in integer cents.',
          },
          reason: {
            type: 'string',
            description: 'Why this refund is appropriate, for the reviewer.',
          },
        },
        required: ['order_id', 'amount_cents', 'reason'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_cancellation',
      description:
        'Propose cancelling an order. Same guardrail/auto-vs-escalate behavior as propose_refund.',
      parameters: {
        type: 'object',
        properties: {
          order_id: { type: 'integer' },
          reason: { type: 'string' },
        },
        required: ['order_id', 'reason'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_replacement',
      description:
        'Propose a replacement shipment for a damaged/incorrect item. Always escalates to a human — use this rather than trying to resolve it yourself.',
      parameters: {
        type: 'object',
        properties: {
          order_id: { type: 'integer' },
          reason: { type: 'string' },
        },
        required: ['order_id', 'reason'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'escalate',
      description:
        "Hand this request to a human with no specific action proposed. Use when you're not confident enough to propose anything specific — e.g. the order can't be resolved, the request is ambiguous, or it doesn't fit refund/cancellation/replacement.",
      parameters: {
        type: 'object',
        properties: {
          order_id: {
            type: 'integer',
            description:
              'Order id if one is plausibly relevant, otherwise omit.',
          },
          reason: { type: 'string' },
        },
        required: ['reason'],
      },
    },
  },
]
