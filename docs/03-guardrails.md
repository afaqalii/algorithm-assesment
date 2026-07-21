# 03 — Guardrails

**Guardrails must be enforced outside the prompt, in application code.**
Reviewers will intentionally try unsafe actions and expect the backend to
reject them regardless of what the LLM requests. You will be asked to
point to the exact code responsible for each rule during the debrief —
so keep each check in one obvious, named place.

## Required guardrails (minimum set from the brief)

1. **Cannot refund more than was paid.**
   `refund_amount <= order.amount_paid - order.amount_already_refunded`
2. **Cannot refund an already-refunded order.**
   Reject if the order's refund state is already `refunded` (or if a
   refund row already exists/succeeded for that order — this also
   overlaps with concurrency, see `04-concurrency.md`).
3. **Cannot cancel an order that has already shipped.**
   Reject if `order.status == 'shipped'` (or any later state).

## Additional failure cases called out in the brief — handle explicitly

- **Hallucinated order IDs.** If `get_order` returns not-found, the agent
  must not proceed as if it had order data. The proposal tools should
  require a valid, resolved order row (looked up by the tool layer itself,
  not trusted from the model's free-text argument) before doing anything
  else. If unresolved, escalate with a clear reason, don't guess.
- **Requests involving someone else's order.** The proposal tools should
  verify the order's `customer_id` matches the authenticated/identified
  requester before allowing auto-approval. Mismatch → always escalate
  (never auto-reject silently — a human should see it, it could be a
  legitimate edge case like a gifted order).

## Where guardrails live (implementation guidance)

- Put all guardrail checks in one small, pure, well-named module (e.g.
  `guardrails.ts`) with functions like `canRefund(order, amount)` and
  `canCancel(order)` that return a typed result (`ok` or `reason`), so
  they're easy to point to and easy to unit test in isolation.
- Call this module from **both**:
  - the proposal tool implementation (to decide auto-approve vs escalate),
  - and the single guarded-execution function (to re-check right before
    mutating, since state may have changed between proposal and approval).
- Never rely on the guardrail having "already been checked once" — always
  re-verify at the point of execution. This also covers the
  time-of-check-to-time-of-use gap between an escalation being created and
  a human approving it later.

## Tests to write early, not last

- Unit tests for each guardrail function (over-refund, double-refund,
  ship-then-cancel, wrong customer, unknown order).
- An integration test that tries to bypass a tool and call the guarded
  execution path directly with bad input, confirming it still rejects.
