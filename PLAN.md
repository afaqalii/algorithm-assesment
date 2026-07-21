# Implementation Plan

Work through these phases in order. Pause after each and summarize what
changed + what to verify before moving on. Guardrails and concurrency
(phases 4–5) are the two live-tested requirements — do not defer them to
the end.

## Phase 0 — Scaffolding

- [x] Decide monorepo layout, e.g.:
  ```
  /server   -- TypeScript API + agent loop
  /web      -- TypeScript frontend (React/Next, reviewer's choice)
  /db       -- migrations + seed scripts
  ```
- [x] Pick ORM/migration tool (e.g. Drizzle or Prisma) — record choice in
      ARCHITECTURE.md "Design Decisions."
- [x] Set up Postgres locally (docker-compose is fine) + `.env.example`.
      (Supabase-hosted Postgres via session pooler, not local docker —
      see README.)

## Phase 1 — Data model & seed data

- [x] Implement schema from `docs/06-data-model.md` as migrations.
- [x] Add the concurrency-critical constraints now, not later (partial
      unique index on refunds; status columns for conditional updates).
- [x] Seed script: a handful of customers + orders in varied states
      (placed/shipped/cancelled, fully paid/partially refunded) so every
      guardrail case is reachable from seed data.

## Phase 2 — Guardrails module (standalone, testable)

- [x] Implement `guardrails.ts` per `docs/03-guardrails.md`.
- [x] Unit tests for every rule before wiring it into the agent.

## Phase 3 — Tools + agent loop

- [x] Implement read tools and proposal tools per `docs/02-tool-design.md`.
- [x] Implement the real tool-calling loop (model decides next step).
- [x] Wire proposal tools to call `guardrails.ts` and either auto-execute
      (via the one guarded execution function) or create a pending row.

## Phase 4 — Guarded execution + agent boundary

- [x] Implement the single `executeGuardedAction` path per
      `docs/01-agent-boundary.md`. Confirm no other code path can mutate
      `refunds`/`orders`.
- [x] Integration test: attempt to call the guarded path with an invalid
      payload directly, confirm guardrails still catch it.

## Phase 5 — Concurrency safety

- [x] Implement idempotent refund insert (transaction + unique index /
      `ON CONFLICT`) per `docs/04-concurrency.md`.
- [x] Implement conditional-update approval endpoint (`WHERE status =
    'pending'`).
- [x] Write the two required concurrency tests (concurrent refunds,
      concurrent approvals) — these map directly to graded criteria.

## Phase 6 — Traceability

- [x] Confirm every tool call and agent run is persisted per
      `docs/05-traceability.md`. Spot-check by reconstructing one full
      request end-to-end from the DB only.

## Phase 7 — API layer

- [x] Endpoints: submit support request, list queue, get escalation
      detail, approve/reject escalation.
- [x] Return conflict-safe responses for the double-approval race (see
      concurrency doc).

## Phase 8 — Frontend

- [x] Queue view per `docs/07-frontend-requirements.md`.
- [x] Escalation review screen with Approve/Reject.
- [x] Polling (or better) so two sessions reconcile correctly.

## Phase 9 — Tests pass, docs finalized

- [x] All guardrail + concurrency tests green.
- [x] `ARCHITECTURE.md` filled in for real (not template placeholders).
- [x] `README.md` has accurate local setup steps — verify by following
      them from a clean clone.

## Phase 10 — Deploy

- [ ] Deploy to a public URL (document platform choice + why in
      `ARCHITECTURE.md` build-vs-buy section).
- [ ] Confirm concurrency tests still hold against the deployed instance,
      not just locally (network latency can actually help expose races
      that pass locally by accident).
