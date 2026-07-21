# Architecture

## Agent Boundary

The agent is **proposal-only**. It never directly mutates business data.

### Autonomous actions

The agent can automatically execute only when **every guardrail passes**:

- Cancel an **unshipped** order that belongs to the authenticated customer.
- Refund **≤ $100 (10,000 cents)**.

### Human review required

The following always require escalation:

- Refunds over **$100**
- Replacement requests
- Order not found
- Order does not belong to the requester
- Any failed guardrail
- Any request the model is not confident about

> **Rule:** When in doubt, escalate.

---

## Enforcing the Boundary

The architecture prevents the model from directly changing business data.

### 1. Proposal tools cannot mutate data

`src/server/tools/proposal-tools.ts`

The available proposal tools are:

- `proposeRefund`
- `proposeCancellation`
- `proposeReplacement`
- `escalate`

These functions **only create a `ProposedAction` record**.

They **cannot**:

- create refunds
- update `orders.status`

---

### 2. Only one function can mutate state

`src/server/actions/executeGuardedAction.ts`

This is the **only** function allowed to modify:

- `refunds`
- `orders.status`

It is called from only two places:

1. after an auto-approved proposal
2. after a human approves an escalation (`reviewDecision.ts`)

Before every mutation it:

- reloads the latest order from the database
- re-runs every guardrail
- only proceeds if all checks still pass

Proposal-time checks are never trusted.

---

### 3. The model has no mutation tools

`src/server/agent/tools.ts`

The model only has access to:

**Read**

- `get_order`
- `get_customer_orders`

**Proposal**

- `propose_refund`
- `propose_cancellation`
- `propose_replacement`
- `escalate`

There is **no tool** that directly:

- creates refunds
- updates orders

---

### 4. Defense in depth

`src/server/agent/loop.ts`

Every run must finish with either:

- a proposal
- an escalation

If the model only responds with text, the loop automatically creates an escalation before finishing.

This guarantees:

> When in doubt, escalate.

---

# Tool Design

## Read tools

- `get_order(orderId)`
- `get_customer_orders()`

`get_customer_orders()` intentionally accepts **no customer ID**.

The authenticated customer is resolved server-side, preventing the model from requesting another customer's orders.

Read tools return small view models (`OrderView`, `CustomerOrderSummary`) instead of raw database rows.

---

## Proposal tools

- `propose_refund`
- `propose_cancellation`
- `propose_replacement`
- `escalate`

Proposal tools never perform business mutations.

---

## Validation

All tool inputs are validated with **Zod** before execution.

Invalid tool calls return typed error responses that the model can recover from instead of crashing the agent loop.

---

## Agent Loop

The project uses a small custom tool-calling loop built directly on the Groq SDK (`llama-3.3-70b-versatile`) rather than an agent framework.

---

# Failure Handling

### Order does not exist

Every proposal re-fetches the order from the database.

If the order cannot be found:

- a pending proposal is created
- `orderId` is stored as `null`
- the guardrail reason is recorded
- the request is escalated

---

### Refund exceeds paid amount

`canRefund()` ensures:

```
refund <= amountPaid - amountRefunded
```

This validation is independent of the $100 auto-approval limit.

---

### Customer mismatch

Both `canRefund()` and `canCancel()` first verify:

```
order.customerId === requesterCustomerId
```

If ownership does not match, the request is escalated for human review.

The system never silently rejects requests.

---

# Build vs Buy

## Agent framework

Current:

- Custom tool-calling loop
- Groq SDK
- OpenAI-compatible API

Production:

- LangChain

Reason:

- Better memory support
- More mature tooling
- Better suited for larger agent workflows

---

## Queue

Current:

- None
- Requests execute synchronously

Production:

- Inngest (or equivalent retryable worker)

Reason:

- Better fault tolerance
- Retries
- Prevents interrupted runs

---

## Infrastructure

Current:

- Single TanStack Start application
- Supabase Postgres

Production:

- Monorepo

Reason:

As the system grows, separating services becomes easier to maintain than deploying everything as one application.

---

## Observability

Current:

- Custom database tables

Production:

- Continue using custom observability tables, supplemented by dedicated monitoring if needed.

---

# Design Decisions

## Preventing double refunds

The application uses **pessimistic concurrency control**.

Only one active refund may exist for an order.

```sql
CREATE UNIQUE INDEX refunds_one_active_per_order
ON refunds (order_id)
WHERE status IN ('pending', 'succeeded');
```

### Why pessimistic locking?

The trade-off is that one employee may briefly wait while another finishes processing the same order.

For this internal workflow, that delay is acceptable.

---

## Alternatives considered

### 1. Row claiming

Example:

- Mark a case as "in review"
- Assign it to an agent

**Rejected because:**

Simply opening a case writes to the database.

Frequent navigation between cases would generate unnecessary writes.

---

### 2. Optimistic locking

Example:

- Store a version number
- Reject stale writes if the version changes

**Rejected because:**

It introduces additional complexity:

- maintaining version numbers
- checking versions on every write
- handling retry flows

For this project, pessimistic locking is simpler and sufficient.
