# 08 — Evaluation Criteria & ARCHITECTURE.md Requirements

## ARCHITECTURE.md — required sections (1–3 pages total, keep it tight)

1. **Agent Boundary** — which actions are autonomous vs. human-approved,
   and how that's enforced in code (not just prompt). Source: `01-agent-boundary.md`.
2. **Tool Design** — how tools are exposed to the agent, how data is
   exposed, and why. Source: `02-tool-design.md`.
3. **Failure Handling** — hallucinated order IDs, over-large refunds,
   someone-else's-order requests. Source: `03-guardrails.md`.
4. **Build vs Buy** — queues, agent frameworks, observability, logging,
   infrastructure: what you built vs. what you'd adopt at scale, and why.
   Source: `09-build-vs-buy.md`.
5. **Design Decisions** — 2–3 significant engineering decisions, each with
   alternatives considered and why they were rejected.

Write this incrementally as you build, not as a retrospective essay.

## What reviewers are scoring

- **Architecture** — is the human-approval boundary a genuine system
  property, or merely a prompt instruction?
- **Concurrency** — pass/fail: double-refund protection, double-approval
  protection. Tested live.
- **Guardrails** — reviewers will intentionally attempt unsafe actions;
  the backend must reject them regardless of what the LLM requests.
- **Frontend** — information presented to humans, ease of making safe
  decisions, correctness of UI state.
- **Engineering judgment** — reasoning, tradeoff analysis, handling of the
  ambiguity the brief deliberately leaves open.
- **Reuse** — preference for proven, battle-tested libraries over
  reinvented infrastructure.

## Debrief prep

Be ready to point to the exact file/function for:

- Each guardrail check.
- The single guarded-execution code path.
- The unique constraint / conditional update backing concurrency safety.
- Where a tool call's input/output gets persisted.
