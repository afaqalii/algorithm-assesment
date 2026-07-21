# Support Operations Console — Project Memory

This file is the entry point Claude Code loads automatically. It links out to
the full spec so you never have to re-explain the assessment in chat.

## What this project is

An e-commerce **Support Operations Console**: an AI agent reads customer
support requests, looks up order data, and either executes an action
(refund / cancel) automatically or escalates it to a human. Humans review
escalations in a dashboard and approve/reject. This is a take-home
assessment — read `docs/08-evaluation-criteria.md` to know exactly what gets
graded and defended live.

**The one rule that shapes every decision:** an incorrect refund/cancellation
is worse than escalating too much. When in doubt, escalate.

## Read these before writing code

Import order matters — read top to bottom the first time you touch this repo.

@docs/00-brief.md
@docs/01-agent-boundary.md
@docs/02-tool-design.md
@docs/03-guardrails.md
@docs/04-concurrency.md
@docs/05-traceability.md
@docs/06-data-model.md
@docs/07-frontend-requirements.md
@docs/09-build-vs-buy.md
@PLAN.md

## Non-negotiables (do not drift from these)

1. **Guardrails live in application/DB code, never only in the system prompt.**
   The agent's tool layer must reject illegal actions even if the LLM asks
   for them. This will be tested directly — reviewers will try to get the
   LLM to do something unsafe and expect the backend to refuse.
2. **Human approval is a real system boundary**, not a suggestion to the
   model. Guarded actions (refund, cancel) only ever execute through an
   approval-gated code path, whether the trigger is "auto-approved by
   policy" or "human clicked Approve."
3. **Concurrency safety is enforced at the database level** — unique
   constraints / row locks / idempotency keys, not in-memory checks or
   "the UI disables the button." Two simultaneous refund attempts or two
   reviewers approving the same escalation must resolve to exactly one
   executed action, verifiable by querying the `refunds` table directly.
4. **Real tool-calling agent loop.** The LLM decides which tools to call
   and in what order. Do not hardcode "always call get_order then
   process_refund." If you catch yourself hardcoding a sequence, stop and
   redesign the tool boundary instead.
5. **Everything is traceable.** Every customer request, agent run, tool
   call (with args/results), and final outcome must be persisted and
   queryable — reviewers will inspect the DB, not just the UI.
6. **Prefer boring, proven tech.** Postgres, a standard ORM, a standard
   agent SDK/tool-calling loop, standard React patterns. Don't build
   infrastructure (queues, job runners, agent frameworks) that a
   battle-tested library already solves well, unless you can defend why.

## Tech stack (fixed by the assessment)

- tanstack start
- tanstack router
- zustand
- zod
- server api routes
- supabase postgresql

## Working agreement for the coding agent

- Work in small, verifiable increments. After each phase in `PLAN.md`,
  pause and summarize what changed and what to verify.
- Guardrails and concurrency are the two things that get pass/fail tested
  live. Write them with explicit tests (see `docs/03-guardrails.md` and
  `docs/04-concurrency.md`) before moving on — don't leave them for the end.
- When a decision is ambiguous and not specified in the brief, make a
  reasonable call, note it in `ARCHITECTURE.md` under "Design Decisions,"
  and keep moving. Don't stall on ambiguity — the brief explicitly leaves
  things unspecified as part of the evaluation.
- Keep `ARCHITECTURE.md` up to date as you build, not as a final essay
  written from memory at the end.
