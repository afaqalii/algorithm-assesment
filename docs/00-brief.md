# 00 — The Brief (condensed)

Full original text is in `ASSESSMENT_ORIGINAL.md` at the repo root if you
need to quote it verbatim. This file is the working summary.

## Goal

Build a Support Operations Console for an e-commerce store:

- An AI agent backend
- A human-facing support dashboard

## Example requests the agent must handle

- "I want a refund for order 1043."
- "Cancel my order, it hasn't shipped."
- "This arrived damaged, send a replacement."

## Agent responsibilities

1. Read the customer's request.
2. Retrieve relevant order information (via tools).
3. Decide the appropriate action.
4. Either execute automatically, or escalate to a human reviewer.

## Core product principle

> An incorrect refund or cancellation is significantly worse than
> escalating too many requests.

The human reviewer is the center of the product. The UI must make it easy
to see what the AI decided, why, and to safely approve/reject.

## Deliverables

1. `ARCHITECTURE.md` (1–3 pages) — see `08-evaluation-criteria.md` for the
   exact sections required.
2. A deployed, working full-stack app + a locally runnable version with a
   clear `README.md`.

## Minimum functional scope

- Refund requests
- Order cancellations
- Escalation workflow

## What gets verified live in the debrief

- **Concurrency handling** — reviewers fire concurrent requests and inspect
  the `refunds` table.
- **Guardrails enforcement** — reviewers will try to trigger unsafe actions
  and expect the backend (not the prompt) to refuse. You'll be asked to
  point to the exact code responsible.
