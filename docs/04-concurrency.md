# 04 — Concurrency Safety

Enforced at the **database level**, not through timing assumptions or
UI-disabled buttons. Reviewers test this directly with concurrent requests
and by inspecting the `refunds` table.

## Scenario 1 — duplicate refunds

Two refund requests for the same order arrive simultaneously (e.g. two
customer messages, or a retry). Expected: exactly one refund row is
created/succeeds; the second fails safely (clear error, no partial state,
no double money movement).

**Implementation approach:**

- Add a DB-level uniqueness constraint that makes a second concurrent
  refund physically impossible to insert as a duplicate — e.g. a partial
  unique index on `refunds (order_id) WHERE status IN ('pending',
'succeeded')`, or an idempotency key column with a unique constraint.
- Wrap the check-then-insert in a transaction using `SELECT ... FOR
UPDATE` on the order row (or `INSERT ... ON CONFLICT DO NOTHING`
  against the unique index) so the guardrail check and the write are
  atomic — no gap between "check if already refunded" and "write the
  refund" where a second request can sneak in.
- The loser of the race should get a clean, typed error (e.g. "refund
  already in progress/completed for this order"), not a crash or a silent
  no-op.

## Scenario 2 — duplicate approval

Two reviewers open the same escalation. Both click Approve. Expected:
the action executes exactly once; the second reviewer sees updated state
(not a stale "Pending" button they can still click); no duplicate
execution.

**Implementation approach:**

- The approval endpoint should perform an atomic conditional update, e.g.
  `UPDATE escalations SET status = 'approved', reviewer_id = $1 WHERE id
= $2 AND status = 'pending' RETURNING *` — only one of the two
  concurrent requests will actually match `status = 'pending'` and get a
  row back; the other gets zero rows back and returns "already handled by
  <reviewer>" instead of re-executing anything.
- The guarded execution function (`01-agent-boundary.md`) should only ever
  be invoked from inside that same successful conditional-update branch,
  so "approved twice" and "executed twice" can't diverge.
- Frontend: after either reviewer's action, both sessions should reflect
  the true current state — poll or use a lightweight realtime mechanism
  (see `07-frontend-requirements.md`) so a reviewer who lost the race sees
  "Already approved by X" rather than a UI that still looks actionable.

## What reviewers will literally do

- Fire concurrent refund requests at the same order and query the
  `refunds` table afterward expecting exactly one row.
- Open the same escalation in two browser sessions, click Approve in both,
  and check that only one execution happened and both UIs end up
  consistent.

## Tests to write early

- An integration test that fires N concurrent refund attempts at the same
  order (e.g. via `Promise.all`) and asserts exactly one succeeded.
- Same pattern for concurrent approval of the same escalation.
