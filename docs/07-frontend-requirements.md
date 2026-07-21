# 07 — Frontend Requirements

Visual polish is explicitly not the point. Reviewers evaluate information
architecture, state management, and how fast/safely a human can make a
decision.

## Queue View

Show, per support request:

- Incoming request text + customer.
- Agent decision: executed automatically vs. escalated.
- If escalated, the reason.
- Enough at-a-glance status that a reviewer can triage without opening
  every row.

## Escalation Review (the core screen)

For a selected escalation, show:

- The agent's reasoning (plain language, from `proposed_actions.reasoning`
  / the run's tool-call trail if useful).
- Relevant order information (status, amount paid, shipped date, prior
  refunds).
- The proposed action clearly (e.g. "Refund $42.00" / "Cancel order
  #1043").
- Approve / Reject controls.

Approval is what actually executes the guarded action — the click should
hit an endpoint that performs the conditional update + guarded execution
described in `01-agent-boundary.md` and `04-concurrency.md`, not just flip
a UI flag.

## Honest concurrent state (tested with two browser sessions)

- After either reviewer acts, the losing session must reflect the true
  outcome (e.g. "Already approved by Reviewer B just now") instead of
  staying on a stale, still-clickable Approve button.
- Simplest correct approach: poll the escalation/list endpoints on an
  interval (a few seconds) and re-render from server state; disable the
  buttons optimistically on click but always reconcile with the server's
  response, including a 409/conflict-style response when the conditional
  update didn't match.
- A websocket/SSE push is a nice-to-have, not required — document the
  choice and why in `ARCHITECTURE.md` if you skip it for time.

## Non-goals

- No need for auth/login flows, design system polish, or animations.
  Spend the time budget on correctness of state, not visuals.
