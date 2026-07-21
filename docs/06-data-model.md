# 06 — Data Model (starting sketch)

This is a starting point, not gospel — refine while implementing and keep
`ARCHITECTURE.md` in sync with the final schema. Use migrations (not
hand-edited SQL against prod) with whatever ORM you pick
(`09-build-vs-buy.md`).

```
customers
  id (pk)
  name
  email

orders
  id (pk)
  customer_id (fk -> customers)
  status            -- placed | shipped | delivered | cancelled
  amount_paid       -- integer cents
  amount_refunded   -- integer cents, denormalized running total OR derive from refunds
  created_at, shipped_at (nullable)

support_requests
  id (pk)
  customer_id (fk -> customers, nullable if unresolved)
  raw_text
  created_at

agent_runs
  id (pk)
  support_request_id (fk)
  status             -- running | completed | failed
  final_response     -- text shown/sent to customer
  outcome            -- auto_executed | escalated | rejected | error
  started_at, completed_at

tool_calls
  id (pk)
  agent_run_id (fk)
  sequence_no
  tool_name
  input_json
  output_json
  created_at

proposed_actions
  id (pk)
  agent_run_id (fk)
  order_id (fk)
  action_type        -- refund | cancellation | replacement
  payload_json        -- e.g. {amount: 1999, reason: "..."}
  guardrail_result    -- pass | fail
  guardrail_reason    -- nullable
  status              -- auto_approved | pending | approved | rejected | executed | failed
  reasoning           -- model's stated reasoning, shown to reviewer
  created_at

refunds
  id (pk)
  order_id (fk)
  proposed_action_id (fk, nullable if you ever allow manual refunds)
  amount
  status              -- succeeded | failed
  idempotency_key      -- unique, see 04-concurrency.md
  created_at
  -- constraint: partial unique index on (order_id) WHERE status = 'succeeded'

reviewer_decisions
  id (pk)
  proposed_action_id (fk)
  reviewer_id / reviewer_name
  decision            -- approved | rejected
  note                -- nullable
  decided_at
```

## Key constraints to actually implement (not just document)

- Unique/partial-unique index preventing two `succeeded` refunds per
  order.
- `proposed_actions.status` transition guarded by conditional update
  (`WHERE status = 'pending'`) to prevent double-approval — see
  `04-concurrency.md`.
- Foreign keys with sensible `ON DELETE` behavior (probably `RESTRICT` or
  no deletes at all — this is an audit trail).
