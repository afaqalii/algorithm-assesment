# 01 — Agent Boundary

This is the most heavily evaluated section: "Is the human approval boundary
a genuine system property? Or merely a prompt instruction?" Design and
implement so the honest answer is "genuine system property."

## Questions this doc (and the code) must answer

- Which actions can the agent execute autonomously, and under what
  conditions?
- Which actions always require human approval?
- How is that boundary enforced **in code**, not just described in a
  system prompt?

## Suggested default policy (adjust and document your reasoning)

**Auto-executable by the agent, no human in the loop, IF all guardrails
pass:**

- Cancel an order that has not shipped and belongs to the requesting
  customer.
- Small, unambiguous refunds that pass every guardrail check (e.g. refund
  amount ≤ amount paid, order not already refunded, order belongs to the
  requesting customer) — consider whether "small" should be a policy
  threshold (e.g. under some $ amount or under some % of order value) vs.
  "any refund always escalates." Pick one, document why in
  `ARCHITECTURE.md`.

**Always escalate to a human:**

- Replacement requests ("this arrived damaged") — physical goods movement,
  higher cost, higher ambiguity.
- Any request where the order can't be confidently matched (fuzzy/likely
  hallucinated order ID).
- Any request involving an order that doesn't belong to the requesting
  customer.
- Any refund that fails a guardrail (over-refund, already-refunded order).
- Any cancellation on an order that has already shipped.
- Anything the model itself expresses low confidence about, if you choose
  to have it emit a confidence/ambiguity signal.

## How the boundary must be enforced in code

The LLM should never be the last line of defense. Structure it as:

1. **Tool layer separation.** Give the agent two categories of tools:
   - _Read tools_ (e.g. `get_order`, `get_customer_orders`) — safe, no
     side effects, freely callable.
   - _Action tools_ (e.g. `propose_refund`, `propose_cancellation`) — these
     do **not** perform the action. They write a proposed action + reasoning
     to the database in a `pending` state.
2. **A single execution path.** A separate, non-LLM-controlled service
   function (e.g. `executeGuardedAction(actionId)`) is the _only_ code path
   that can mutate `refunds`/`orders` state. It re-runs every guardrail
   check itself (never trusts that the agent already checked), and is
   called from exactly two places:
   - The auto-approval path, immediately after a proposed action passes
     every guardrail and matches the auto-execute policy.
   - The human-approval endpoint, after a reviewer clicks Approve.
3. **No tool the agent can call directly performs a guarded mutation.**
   This is the concrete answer to "how is this enforced in code": the
   agent's tool schema simply does not expose a tool capable of writing to
   `refunds` or changing order status to cancelled. It can only ever
   _propose_.

## What to explain in ARCHITECTURE.md

- The exact list of auto vs. escalate actions and the policy thresholds.
- The fact that guarded mutations have exactly one code path, and that
  path is unreachable from the LLM's tool set directly.
