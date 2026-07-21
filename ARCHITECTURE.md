# Architecture

## Agent Boundary

Autonomous (no human in the loop), only if every guardrail passes:

- **Cancel an unshipped order** belonging to the requesting customer.
- **Refund ≤ $100 (10,000 cents)** that passes every guardrail check.

Always escalates to a human:

- Any refund over $100, even if guardrails pass — see Decision 1.
- Replacement requests (physical goods movement, no guardrail can confirm
  "damage").
- Any order that can't be resolved (`get_order` returns not-found).
- Any order that doesn't belong to the requesting customer.
- Any refund/cancellation that fails a guardrail.
- Any request the model isn't confident enough to attach a specific
  proposal to (it calls `escalate` directly).

**Enforcement in code, not the prompt:**

- `src/server/tools/proposal-tools.ts` — `proposeRefund`, `proposeCancellation`,
  `proposeReplacement`, `escalate`. None of these functions can write to
  `refunds` or change `orders.status`. Each only ever creates a
  `ProposedAction` row.
- `src/server/actions/executeGuardedAction.ts` — the single function that
  mutates `refunds`/`orders`. It is called from exactly two places:
  inside a proposal tool right after a proposal auto-passes policy, and
  from `src/server/actions/reviewDecision.ts::approveEscalation` after a
  reviewer approves. It re-runs every guardrail against a fresh DB read
  before mutating anything — it never trusts that the proposal-time check
  still holds.
- The model's tool schema (`src/server/agent/tools.ts`) has no tool that
  performs a mutation — only `get_*` (read-only) and `propose_*`/`escalate`
  (write a proposal row). This is visually inspectable: grep the tool list
  for anything touching `refunds` or `orders.status` and you will not find
  one.
- Defense in depth: `src/server/agent/loop.ts` tracks whether the model
  ever produced a proposal/escalation during a run. If a run ends without
  one (e.g. the model just replies with text), the loop calls `escalate`
  itself before completing. "When in doubt, escalate" therefore holds even
  if the prompt is ignored or bypassed.

## Tool Design

Two tool categories, enforced by what's simply _absent_ from the tool
list (see `src/server/agent/tools.ts`):

- **Read-only**: `get_order(order_id)`, `get_customer_orders()`. The
  latter takes no customer id argument — it is always resolved against
  the authenticated requester server-side, so there is no argument for
  the model to hallucinate to browse another customer's orders.
- **Proposal-only**: `propose_refund`, `propose_cancellation`,
  `propose_replacement`, `escalate`.

Read tools return small, hand-shaped view types (`OrderView`,
`CustomerOrderSummary` in `src/server/tools/read-tools.ts`), not raw
Prisma rows, so the model only ever sees what it needs.

All tool-call input from the model is parsed with Zod
(`src/server/agent/schemas.ts`) before it reaches any tool implementation.
A malformed call returns a typed `{error}` tool result the model can
recover from, instead of crashing the run.

Hand-rolled tool-calling loop against the Groq SDK directly
(`src/server/agent/loop.ts`, OpenAI-compatible chat-completions tool
calling, `llama-3.3-70b-versatile` by default) rather than an agent
framework — see Build vs Buy.

## Failure Handling

- **Hallucinated order id**: `get_order` and every `propose_*`/`escalate`
  function re-resolve the order from the DB by id — never from the
  model's free-text claims. If not found, the proposal tool itself
  creates a `pending` `ProposedAction` with `orderId: null` and a guardrail
  reason of "no order found," so it escalates with a clear, logged reason
  instead of proceeding as if the order existed.
- **Over-large refund**: `canRefund` in `src/server/guardrails.ts` rejects
  any amount exceeding `amountPaid - amountRefunded`, independent of the
  $100 auto-approval policy threshold (a different, layered check — see
  Decision 1).
- **Someone else's order**: `canRefund`/`canCancel` both check
  `order.customerId === requesterCustomerId` first, before any other
  check, and reject with `customer_mismatch`. Per the brief, this always
  routes to `pending` (human review), never a silent auto-reject — a
  guardrail failure of any kind always produces an escalation, never a
  swallowed error.

## API Layer

TanStack Start server functions (`createServerFn`), not a separate REST
router — this is TanStack Start's own mechanism for server API endpoints
and satisfies "server api routes" from the fixed tech stack. Each is a
plain async function that compiles to an HTTP endpoint and is directly
callable from client components:

- `src/server/functions/support-requests.ts` — `submitSupportRequest`
  (creates a `SupportRequest` row and runs the agent loop synchronously),
  `listCustomers`, `listQueue` (queue view data).
- `src/server/functions/escalations.ts` — `getEscalationDetail`,
  `approveEscalationFn`, `rejectEscalationFn`. These three are the _only_
  client-reachable entry points that can lead to a guarded mutation
  post-proposal, and they do so exclusively by calling
  `approveEscalation`/`rejectEscalation` (`src/server/actions/reviewDecision.ts`)
  — the same conditional-update code path used everywhere else, not a
  parallel implementation.

Conflict responses (docs/04 scenario 2) are returned as a typed
`{status: 'conflict', message}` payload rather than an HTTP 409 — matches
how `proposeRefund`/`proposeCancellation` already report status via a
typed result rather than status codes, so the pattern is consistent
across the whole tool/action layer.

## Frontend

Queue view (`src/routes/index.tsx`) and Escalation Review
(`src/routes/escalations.$actionId.tsx`) per docs/07, plus a small "submit
a request" form on the queue page (not in the original spec, but required
to actually exercise the agent loop from the UI rather than only via
seed/script data).

- **State**: plain `useState` + `setInterval` polling (4s queue / 3s
  escalation detail), not TanStack Query — the app's data needs are a
  handful of read endpoints plus two mutations, and polling-and-refetch is
  simple enough not to need a caching layer. Zustand holds only two bits
  of client-only state that don't belong on the server: the reviewer's
  display name (persisted to `localStorage`) and which proposed-action ids
  currently have an in-flight Approve/Reject request, so buttons disable
  optimistically without waiting on the next poll tick.
- **Concurrency reconciliation**: verified live with two browser tabs open
  on the same `/escalations/$id` — after one tab's Approve click resolves,
  the second tab's next poll (≤3s) replaces its Approve/Reject buttons
  with "already approved by \<name\>" on its own, with no user action
  needed, matching docs/07's requirement.

## Build vs Buy

- **Queue**: none — the agent loop runs synchronously inside the request
  handler. Fine at this scale; a production system would move this to a
  retryable worker (BullMQ/graphile-worker) so a crashed process doesn't
  strand a run mid-loop.
- **Agent framework**: hand-rolled loop against `groq-sdk` directly, not a
  framework. Groq was chosen over a paid provider for a free, fast
  OpenAI-compatible tool-calling API (`llama-3.3-70b-versatile`) — the
  loop itself is provider-agnostic apart from message/tool-schema
  shape, so swapping providers only touches `loop.ts`/`tools.ts`. At 5
  tools and one step-limited loop, a framework would add indirection
  without adding much — and a reviewer can read the entire loop in
  `src/server/agent/loop.ts` in a few minutes, which matters for a live
  debrief.
- **ORM**: Prisma over Drizzle — see Decision 2.
- **Observability**: the `agent_runs`/`tool_calls` tables are the audit
  trail. A production system would add OpenTelemetry tracing and an LLM
  observability tool (Langfuse-style) for prompt/token/latency inspection
  per run.
- **Infra**: single TanStack Start app + Supabase Postgres, deployed as
  one unit. A production system would separate the agent worker from the
  web API and add PgBouncer-style connection pooling under concurrent
  load.

## Design Decisions

### Decision 1 — refund auto-approval threshold: $100, not "any refund escalates"

The brief explicitly asks: pick a $ threshold vs. "any refund always
escalates," and document why. I chose a $100 threshold
(`src/server/policy.ts::AUTO_REFUND_MAX_CENTS`) because most of the
seeded/demoed refund requests (e.g. the brief's own "refund for order
1043" example) are small, unambiguous, and guardrail-clean — routing
100% of them to a human queue would make the "human is the bottleneck"
tradeoff worse without reducing real risk, since the guardrail checks
(over-refund, already-refunded, wrong customer) already catch the
correctness failures regardless of amount. The dollar threshold exists
specifically to bound the _blast radius_ of a case the guardrails can't
fully reason about — e.g. a legitimate-looking but wrong reason
("customer says damaged, wants refund" when it should have been a
replacement) — by capping how much money can move without a human ever
looking at it. Threshold is a single named constant, not scattered
conditionals, so it's trivial to point to and to change.

### Decision 2 — Prisma over Drizzle

Both are "boring, proven" choices for Postgres. Picked Prisma because:
(a) `PLAN.md` already named it as the default suggestion; (b) TanStack
Start's own CLI ships a first-class `prisma` add-on wired to the
Postgres adapter (`@prisma/adapter-pg`), so scaffolding cost was zero;
(c) Prisma's schema DSL keeps the FK/enum-heavy audit schema
(`prisma/schema.prisma`) declarative and readable for a reviewer skimming
it, at the cost of needing one hand-written migration for the one
constraint it can't express — a partial unique index
(`refunds_one_active_per_order`, see Decision 3) — which is a small,
well-contained exception.

### Decision 3 — concurrency safety via DB constraints, not application locks

Two guarantees, both enforced at the Postgres level, not in application
code:

- **Duplicate refunds** (docs/04 scenario 1): a partial unique index,
  `CREATE UNIQUE INDEX refunds_one_active_per_order ON refunds (order_id)
WHERE status IN ('pending', 'succeeded')`, hand-added to the generated
  migration since Prisma's schema DSL can't express partial indexes. This
  is the actual atomicity guarantee — `executeGuardedAction` re-checks
  guardrails against a fresh read first (cheap early rejection for the
  obvious case), but the index is what makes a genuine race physically
  impossible to land as two rows, even if two transactions both read a
  stale `amountRefunded` and both believe the guardrail check passes. The
  loser's `INSERT` throws a unique-constraint error, which
  `executeGuardedAction` catches and turns into a clean `{status:
'failed', reason}` instead of a crash.
- **Duplicate approval** (docs/04 scenario 2): `approveEscalation` in
  `src/server/actions/reviewDecision.ts` does a single conditional update,
  `UPDATE proposed_actions SET status = 'approved' WHERE id = $1 AND
status = 'pending'`. Postgres serializes two concurrent UPDATEs against
  the same row; the second one's `WHERE status = 'pending'` no longer
  matches once the first has committed, so it affects 0 rows and the
  function returns a typed `conflict` result instead of re-running
  `executeGuardedAction`. `executeGuardedAction` is therefore only ever
  invoked from the one branch that actually won the race.

Both are proven with `Promise.all`-based integration tests in
`tests/concurrency.test.ts` against a real Postgres instance (not mocked
timing), per `docs/04-concurrency.md`.

## Bugs found via live testing (not caught by unit tests alone)

Running the full stack against a real Supabase instance and a real model
provider surfaced issues no amount of mocked-timing unit testing would
have caught — worth calling out directly since they're the kind of thing
a debrief would probe:

- **Transaction-abort on the concurrent-refund loser.** The original
  `executeGuardedAction` caught the partial-unique-index violation from a
  losing concurrent `refund.create`, then tried to write
  `proposed_actions.status = 'failed'` in the *same* Postgres transaction.
  Postgres aborts a transaction on the first statement error and refuses
  every subsequent statement (`25P02`) until `ROLLBACK` — so the "clean
  failure" write itself was crashing. Fixed with a `SAVEPOINT` around the
  risky insert, rolling back to it (not the whole transaction) on
  conflict. Only reproduces under genuine concurrent load, which is why
  live concurrency testing against a real DB (not a mocked timing test)
  caught it.
- **Approving a replacement/escalation always "failed."** `approveEscalation`
  unconditionally called `executeGuardedAction` after any approval, but
  replacements and bare escalations have no guarded mutation — by design,
  a replacement ships out-of-band, handled by the reviewer outside this
  console. Every approval of one of these action types therefore hit
  `executeGuardedAction`'s "no guarded execution path" defensive branch
  and flipped straight to `failed`, which reads as an error to a reviewer
  even though nothing was actually wrong. Fixed by having `approveEscalation`
  check `actionType` and treat approval itself as the terminal state for
  non-mutating action types.
- **Groq/Llama tool-calling reliability.** The model occasionally emits a
  malformed function-call attempt as raw text (`<function=...>` inline in
  content) instead of a structured tool call; Groq's API rejects this with
  a 400 `tool_use_failed` error rather than returning it as text. Observed
  often enough in manual testing to be a real characteristic of this
  model/provider combination, not a rare fluke. Two layers of defense: (1)
  `createChatCompletion` in `loop.ts` retries the identical request up to
  2 times on any `Groq.APIError` before giving up; (2) the whole loop body
  is wrapped in try/catch so that if retries are exhausted, the run still
  resolves to a safe `escalate` outcome instead of leaving the `agent_run`
  stuck in `running` forever or throwing past the request handler. "When
  in doubt, escalate" applies to provider infrastructure failures, not
  just ambiguous customer requests.
- **Dev-only devtools instability.** The scaffolded `TanStackDevtools`
  panel (`@tanstack/react-devtools` + `@tanstack/devtools-vite`) injected a
  `data-tsd-source` attribute that differed between SSR and client render,
  causing a hydration-mismatch warning on every page load — and something
  in its console-mirroring recursively re-logged prior forwarded messages,
  growing without bound and eventually freezing the browser tab (log file
  hit 100+MB in under 15 minutes of normal use). Removed the devtools
  panel and Vite plugin entirely; not a graded requirement, and its
  instability was a real risk during a live demo/debrief.
