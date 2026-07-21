# Original Assessment Text (verbatim)

> Kept for exact-wording reference during the debrief. The working,
> navigable version of this spec lives in `docs/` — read that first.

Tech Stack
Language: TypeScript (end-to-end)
Database: PostgreSQL (preferred)
AI: Agentic AI with a tool-calling loop
Not a single completion call
This is a full-stack assessment intended to evaluate both backend engineering and frontend decision-making.
AI Tools
Use whatever AI development tools make you fastest, for example:
Claude Code
Cursor
GitHub Copilot
ChatGPT
etc.
You are responsible for every architectural and implementation decision.
Important: During the debrief you'll be expected to explain and defend your implementation.
Two specific requirements will be verified against your deployed application:
Concurrency handling
Guardrails enforcement

The Brief
Build a Support Operations Console for an e-commerce store.
The application consists of:
An AI agent backend
A human-facing support dashboard

Example Support Requests
The agent should be able to process requests such as:
"I want a refund for order 1043."
"Cancel my order, it hasn't shipped."
"This arrived damaged, send a replacement."

The AI agent should:
Read the customer's request.
Retrieve relevant order information.
Decide the appropriate action.
Either:
Execute the action automatically, or
Escalate it to a human reviewer.

Core Product Principle
The store has one strict rule:
An incorrect refund or cancellation is significantly worse than escalating too many requests.
Because of this:
The human reviewer is the center of the product.
The UI should make it easy for reviewers to understand:
what the AI decided,
why it decided it,
and safely approve or reject actions.

Deliverables

1. Architecture Document
   Create: ARCHITECTURE.md
   Length: 1–3 pages
   Include:
   Agent Boundary — which actions the agent may execute autonomously; which require human approval; how this boundary is enforced in code, not merely via prompts.
   Tool Design — how tools are exposed to the agent; how data is exposed; why the APIs were designed this way.
   Failure Handling — hallucinated order IDs; refund amounts larger than the payment; requests involving someone else's order.
   Build vs Buy — queues, agent frameworks, observability, logging, infrastructure; be honest about what you built versus what you'd adopt at scale.
   Design Decisions — 2–3 significant engineering decisions; for each, alternatives considered and why rejected.

2. Working Full-Stack Application
   Deploy a complete application including:
   A real tool-calling agent loop
   Seeded PostgreSQL database
   Frontend support console
   At minimum, support: refund requests, order cancellations, escalation workflow.

Backend Requirements

1. Real Agent Loop — the LLM must decide which tools to invoke; do not hardcode the sequence of operations.
2. Guardrails — enforced outside the prompt, in application code; must refuse refunding more than was paid, refunding an already-refunded order, cancelling an already-shipped order. You'll be asked to identify the exact code responsible.
3. Concurrency Safety — must prevent duplicate refunds (two simultaneous refund requests -> exactly one succeeds, enforced at the DB level); reviewers will fire concurrent requests and inspect the refunds table.
4. Traceability — persist customer request, agent run, tool calls, final outcome; reviewers should be able to understand everything the agent did by inspecting the database.

Frontend Requirements
Queue View — incoming support requests, agent decision (executed automatically / escalated), reason for escalation.
Escalation Review — agent reasoning, relevant order information, proposed action; reviewer can approve/reject; approval is what actually executes guarded actions.
Honest Concurrent State — two reviewers open the same escalation, both click Approve -> action executes exactly once, second reviewer receives updated state, no duplicate execution; tested with two browser sessions.

UI Expectations
Visual polish is not important. Prioritize clarity, correctness, decision-making speed. Reviewers evaluate information architecture, state management, human workflow.

Deployment
Publicly accessible URL. Runnable locally. Clear setup instructions in README.md. Deployment choice is part of the assessment.

Evaluation Criteria
Architecture — is the human approval boundary a genuine system property, or merely a prompt instruction?
Concurrency — pass/fail: double-refund protection, double-approval protection.
Guardrails — reviewers will intentionally attempt unsafe actions; backend must reject regardless of what the LLM requests.
Frontend — information presented to humans, ease of making safe decisions, correctness of UI state.
Engineering Judgment — architectural reasoning, tradeoff analysis, handling ambiguity.
Reuse — preference for proven, battle-tested libraries; avoid reinventing infrastructure unless necessary.
