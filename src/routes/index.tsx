import { useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'

import {
  listCustomers,
  listQueue,
} from '#/server/functions/support-requests.js'
import type { Customer, QueueRow } from '#/utils/types'
import { NewRequestForm } from '#/components/newRequestForm'
import { outcomeBadge } from '#/components/outcomeBadge'

export const Route = createFileRoute('/')({ component: QueuePage })

const POLL_INTERVAL_MS = 4000

function QueuePage() {
  const [rows, setRows] = useState<Array<QueueRow>>([])
  const [customers, setCustomers] = useState<Array<Customer>>([])
  const [loaded, setLoaded] = useState(false)

  async function refresh() {
    const data = await listQueue()
    setRows(data)
    setLoaded(true)
  }

  useEffect(() => {
    listCustomers().then(setCustomers)
    refresh()
    const interval = setInterval(refresh, POLL_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="mx-auto max-w-4xl p-8">
      <h1 className="mb-1 text-2xl font-bold">Support Operations Console</h1>
      <p className="mb-6 text-sm text-gray-500">
        Every incoming request, what the agent decided, and why.
      </p>

      <NewRequestForm customers={customers} onSubmitted={refresh} />

      {!loaded ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500">No support requests yet.</p>
      ) : (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200">
          {rows.map((row) => (
            <li key={row.supportRequestId} className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{row.customerName}</span>
                    <span className="text-xs text-gray-400">
                      {new Date(row.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm text-gray-700">
                    "{row.requestText}"
                  </p>
                  {row.decision?.guardrailReason && (
                    <p className="mt-1 text-xs text-gray-500">
                      Reason: {row.decision.guardrailReason}
                    </p>
                  )}
                  {row.agentRun?.finalResponse && (
                    <p className="mt-1 text-xs text-gray-400 italic">
                      Reply to customer: "{row.agentRun.finalResponse}"
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {outcomeBadge(row)}
                  {row.decision && (
                    <Link
                      to="/escalations/$actionId"
                      params={{
                        actionId: String(row.decision.proposedActionId),
                      }}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      {row.decision.status === 'pending'
                        ? 'Review →'
                        : 'View →'}
                    </Link>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
