# 02 — Tool Design

## Required real agent loop

The LLM must decide which tools to call and in what order — do not
hardcode a fixed sequence like "always get_order then propose_refund."
The agent should be given a system prompt describing its job and the tool
set, then run in a loop: call model → if it returns tool calls, execute
them and feed results back → repeat until it returns a final answer or a
turn/step limit is hit.

## Suggested tool set

Read-only (safe, no side effects):

- `get_order(order_id)` — returns order status, items, amount paid,
  customer id, shipped/cancelled/refunded flags, timestamps.
- `get_customer_orders(customer_id_or_email)` — helps resolve ambiguous
  references ("my order") and helps detect "someone else's order" cases.
- `search_orders(...)` — optional, for fuzzy lookups when the customer
  gives a partial/likely-wrong order ID.

Proposal-only (no direct mutation — see `01-agent-boundary.md`):

- `propose_refund(order_id, amount, reason)`
- `propose_cancellation(order_id, reason)`
- `propose_replacement(order_id, reason)` (always escalates, per policy)
- `escalate(order_id, reason)` — explicit fallback the agent can call when
  it isn't confident, or when a proposal tool itself returns a guardrail
  failure and the agent needs to hand off instead of retrying blindly.

Each proposal tool's _implementation_ runs the guardrail checks
(`03-guardrails.md`) and returns either:

- `{status: "auto_approved", actionId}` — thresholds + guardrails passed,
  the guarded execution path has already run, or
- `{status: "escalated", actionId, reason}` — guardrail failed or policy
  requires human review; a row is created in `pending` state for the
  dashboard.

The tool result tells the model what happened so it can compose an honest
final reply to the customer ("I've processed your refund" vs "I've flagged
this for a specialist to review").

## Why expose data this way

- Read tools return structured, minimal fields (not raw DB rows) so the
  model gets exactly what it needs to reason, and so you control what data
  the model can see/leak.
- Keeping "read" and "propose" as separate tool categories makes the
  security boundary legible to a reviewer skimming the tool schema — it's
  visually obvious the model has no mutation power.
- Every tool call and its raw input/output should be persisted
  (`05-traceability.md`) so reasoning can be reconstructed later even
  though the reviewer only sees the final proposal + reasoning in the UI.

## Model/agent framework choice

Document in `ARCHITECTURE.md` whether you used a raw SDK tool-calling loop
vs. an agent framework (see `09-build-vs-buy.md` for the tradeoff to write
up). Either is fine for this assessment; what matters is that the loop is
real (model-driven), not scripted.
