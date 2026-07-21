# 09 — Build vs Buy

Discuss honestly in `ARCHITECTURE.md` what you actually built for the
assessment vs. what you'd reach for in a real production system. A few
starting points to reason about (fill in your actual choices as you build):

## Queues

- Assessment: likely fine to run the agent loop synchronously per request
  (simple HTTP handler), given scale.
- Production: would introduce a real queue (e.g. SQS, BullMQ on Redis, or
  a Postgres-backed queue like `pgboss`/`graphile-worker`) so agent runs
  are retryable, don't block request threads, and survive process
  restarts mid-run.

## Agent frameworks

- Assessment: a hand-rolled tool-calling loop against the model provider's
  SDK is usually clearer to reason about and easier to defend line-by-line
  in a debrief than a framework's abstractions.
- Production: would evaluate a framework (e.g. Vercel AI SDK, LangGraph,
  or similar) for retries, streaming, and multi-step orchestration once
  the agent's responsibilities grow — but only if it doesn't obscure the
  guardrail/approval boundary.

## Observability

- Assessment: structured logs + the `tool_calls`/`agent_runs` tables
  double as an audit trail.
- Production: would add tracing (OpenTelemetry) across the agent loop,
  plus a dashboard (e.g. Langfuse/Helicone-style LLM observability) to
  inspect prompts, token usage, and latency per run.

## Logging

- Assessment: console/structured JSON logs are enough.
- Production: centralized log aggregation (e.g. CloudWatch, Datadog) with
  correlation IDs tying a log line back to a specific `agent_run`.

## Infrastructure

- Assessment: single deployable app + managed Postgres is enough to prove
  the concept and satisfy "publicly accessible URL."
- Production: would separate the agent worker from the web API, add
  autoscaling, connection pooling (PgBouncer) for Postgres under
  concurrent load, and proper secrets management.

## Note

Be honest and specific rather than exhaustive — 2-4 sentences per area in
the final doc is plenty. The goal is demonstrating judgment about what's
proportionate for a take-home vs. a real system, not an infrastructure
essay.
