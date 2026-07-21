# Support Operations Console

An AI agent + human review dashboard for e-commerce support requests
(refunds, cancellations, replacements). See `ARCHITECTURE.md` for design
rationale and `docs/` for the full spec this was built against.

## Local setup

```bash
# 1. Install dependencies
pnpm install

# 2. Point DATABASE_URL at a real Postgres instance (Supabase or any
#    other Postgres works — nothing here is Supabase-specific beyond the
#    connection string). Edit .env.local:
#    DATABASE_URL="postgresql://..."

# 3. Set a Groq API key (used by the agent loop) in .env.local — free
#    tier, get one at https://console.groq.com/keys:
#    GROQ_API_KEY=gsk_...
#    GROQ_MODEL=llama-3.3-70b-versatile   # optional, this is the default

# 4. Run migrations
pnpm db:migrate

# 5. Seed the database (customers/orders covering every guardrail case,
#    including the brief's own "order 1043" example)
pnpm db:seed

# 6. Start the dev server
pnpm dev
```

Open http://localhost:3000 — the queue view includes a "simulate an
incoming support request" form (pick a seeded customer, type a message)
so the agent loop can be exercised without a separate API client.

Note: `tests/concurrency.test.ts` truncates and reseeds its own fixture
data against whatever `DATABASE_URL` you point it at. Re-run `pnpm
db:seed` after running tests if you want the demo customers/orders back.

## Tests

```bash
pnpm test                                   # everything
pnpm vitest run tests/guardrails.test.ts    # pure, no DB needed
pnpm vitest run tests/concurrency.test.ts   # needs a real Postgres (DATABASE_URL)
```

`tests/guardrails.test.ts` covers every guardrail rule in isolation
(over-refund, already-refunded, ship-then-cancel, wrong customer).
`tests/concurrency.test.ts` fires concurrent refund/approval attempts
with `Promise.all` against a real DB and asserts exactly one wins, per
`docs/04-concurrency.md`.

## Deployed URL

> Add the public URL here once deployed.

## Testing concurrency against the deployed instance

> Once deployed, re-point `DATABASE_URL` at the production DB and re-run
> `tests/concurrency.test.ts` — network latency can expose races that
> pass locally by accident.
