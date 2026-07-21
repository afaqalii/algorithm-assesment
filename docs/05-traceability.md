# 05 — Traceability

Persist enough that a reviewer can reconstruct every action **by
inspecting the database alone**, without needing the UI.

## Minimum data to persist

- **Customer request** — raw text, timestamp, identified customer, and
  which order(s) it plausibly refers to.
- **Agent run** — one row per agent invocation: which request it's
  handling, start/end time, final outcome (auto-executed / escalated /
  failed), and the model's final natural-language response to the
  customer.
- **Tool calls** — one row per tool call within a run: tool name, input
  args (JSON), output/result (JSON), timestamp, sequence number within
  the run. This is what lets you answer "why did it decide that" after
  the fact.
- **Final outcome** — the resulting `refunds` / `orders` state change (if
  any), linked back to the agent run and, if escalated, to the reviewer
  decision (who, when, approve/reject, any note).

## Suggested shape (adjust freely, keep it normalized enough to query)

- `customers`, `orders` — seed data.
- `support_requests` — raw request + resolved customer/order references.
- `agent_runs` — one per request handled.
- `tool_calls` — FK to `agent_runs`, ordered.
- `proposed_actions` (or fold into `escalations`) — type (refund/cancel/
  replacement), payload, guardrail result, status (auto_approved /
  pending / approved / rejected / executed / failed), reasoning text from
  the model.
- `refunds` — the actual ledger of money movement, FK back to the
  proposed action / order.
- `reviewer_decisions` — who approved/rejected what, when, optional note.

## Why this matters for the debrief

You'll be asked to explain what the agent did on a specific request —
the answer should always be "let me query `tool_calls` for that
`agent_run`," not "I'm not sure, that's not logged."
