import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'

import {
  approveEscalationFn,
  getEscalationDetail,
  rejectEscalationFn,
} from '#/server/functions/escalations.js'
import { useReviewStore } from '#/stores/review-store.js'
import type { EscalationDetail } from '#/utils/types'
import { formatActionSummary } from '#/utils'

export const Route = createFileRoute('/escalations/$actionId')({
  component: EscalationReviewPage,
})

const POLL_INTERVAL_MS = 3000

function EscalationReviewPage() {
  const { actionId } = Route.useParams()
  const proposedActionId = Number(actionId)

  const [detail, setDetail] = useState<
    EscalationDetail | { error: string } | null
  >(null)
  const [banner, setBanner] = useState<string | null>(null)
  const [note, setNote] = useState('')

  const reviewerName = useReviewStore((state) => state.reviewerName)
  const setReviewerName = useReviewStore((state) => state.setReviewerName)
  const pendingActionIds = useReviewStore((state) => state.pendingActionIds)
  const markPending = useReviewStore((state) => state.markPending)
  const clearPending = useReviewStore((state) => state.clearPending)

  const refresh = useCallback(async () => {
    const data = await getEscalationDetail({ data: { proposedActionId } })
    setDetail(data)
  }, [proposedActionId])

  useEffect(() => {
    refresh()
    const interval = setInterval(refresh, POLL_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [refresh])

  if (!detail) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-sm text-gray-500">
        Loading…
      </div>
    )
  }
  if ('error' in detail) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-sm text-red-600">
        {detail.error}
      </div>
    )
  }

  const isPending = detail.status === 'pending'
  const isBusy = pendingActionIds.has(proposedActionId)

  async function handleApprove() {
    if (!reviewerName.trim()) {
      setBanner('Enter your name before approving.')
      return
    }
    markPending(proposedActionId)
    setBanner(null)
    try {
      const result = await approveEscalationFn({
        data: { proposedActionId, reviewerName: reviewerName.trim() },
      })
      if (result.status === 'conflict') {
        setBanner(result.message)
      } else if (result.status === 'failed') {
        setBanner(`Guardrail rejected this on execution: ${result.reason}`)
      }
    } finally {
      clearPending(proposedActionId)
      refresh()
    }
  }

  async function handleReject() {
    if (!reviewerName.trim()) {
      setBanner('Enter your name before rejecting.')
      return
    }
    markPending(proposedActionId)
    setBanner(null)
    try {
      const result = await rejectEscalationFn({
        data: {
          proposedActionId,
          reviewerName: reviewerName.trim(),
          note: note.trim() || undefined,
        },
      })
      if (result.status === 'conflict') {
        setBanner(result.message)
      }
    } finally {
      clearPending(proposedActionId)
      refresh()
    }
  }

  return (
    <div className="mx-auto max-w-2xl p-8">
      <Link to="/" className="text-sm text-blue-600 hover:underline">
        ← Back to queue
      </Link>

      <h1 className="mt-2 mb-4 text-2xl font-bold">
        {formatActionSummary(detail)}
      </h1>

      {banner && (
        <div className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          {banner}
        </div>
      )}

      <Section title="Status">
        <StatusLine detail={detail} />
      </Section>

      <Section title="Agent's reasoning">
        <p className="text-sm text-gray-800">{detail.reasoning}</p>
        {detail.guardrailReason && (
          <p className="mt-2 text-sm text-gray-500">
            Guardrail: {detail.guardrailResult} — {detail.guardrailReason}
          </p>
        )}
      </Section>

      {detail.order && (
        <Section title="Order">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-gray-500">Order id</dt>
            <dd>#{detail.order.id}</dd>
            <dt className="text-gray-500">Status</dt>
            <dd>{detail.order.status}</dd>
            <dt className="text-gray-500">Amount paid</dt>
            <dd>${(detail.order.amountPaidCents / 100).toFixed(2)}</dd>
            <dt className="text-gray-500">Already refunded</dt>
            <dd>${(detail.order.amountRefundedCents / 100).toFixed(2)}</dd>
            <dt className="text-gray-500">Shipped</dt>
            <dd>
              {detail.order.shippedAt
                ? new Date(detail.order.shippedAt).toLocaleDateString()
                : 'Not shipped'}
            </dd>
          </dl>
        </Section>
      )}

      {detail.requester && (
        <Section title="Requesting customer">
          <p className="text-sm">
            {detail.requester.name} ({detail.requester.email})
          </p>
        </Section>
      )}

      {detail.toolCalls.length > 0 && (
        <Section title="Tool call trail">
          <ol className="space-y-2 text-xs text-gray-600">
            {detail.toolCalls.map((tc) => (
              <li key={tc.sequenceNo} className="rounded bg-gray-50 p-2">
                <span className="font-mono font-medium">{tc.toolName}</span>
                <pre className="mt-1 overflow-x-auto whitespace-pre-wrap">
                  in: {JSON.stringify(tc.inputJson)}
                  {'\n'}
                  out: {JSON.stringify(tc.outputJson)}
                </pre>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {detail.reviewerDecisions.length > 0 && (
        <Section title="Reviewer decisions">
          <ul className="text-sm text-gray-700">
            {detail.reviewerDecisions.map((decision, i) => (
              <li key={i}>
                {decision.reviewerName} {decision.decision} at{' '}
                {new Date(decision.decidedAt).toLocaleString()}
                {decision.note ? ` — "${decision.note}"` : ''}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {isPending ? (
        <Section title="Your decision">
          <input
            className="mb-3 w-full rounded border border-gray-300 px-3 py-2 text-sm"
            placeholder="Your name"
            value={reviewerName}
            onChange={(e) => setReviewerName(e.target.value)}
          />
          <input
            className="mb-3 w-full rounded border border-gray-300 px-3 py-2 text-sm"
            placeholder="Note (optional, shown only on reject)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex gap-3">
            <button
              onClick={handleApprove}
              disabled={isBusy}
              className="rounded bg-green-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {isBusy ? 'Working…' : 'Approve'}
            </button>
            <button
              onClick={handleReject}
              disabled={isBusy}
              className="rounded bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {isBusy ? 'Working…' : 'Reject'}
            </button>
          </div>
        </Section>
      ) : (
        <p className="text-sm text-gray-500">
          This action is already {detail.status} — no further decision needed.
        </p>
      )}
    </div>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="mb-6 rounded-lg border border-gray-200 p-4">
      <h2 className="mb-2 text-sm font-semibold text-gray-700">{title}</h2>
      {children}
    </section>
  )
}

function StatusLine({ detail }: { detail: EscalationDetail }) {
  const label =
    detail.status === 'pending'
      ? 'Pending review'
      : detail.status.charAt(0).toUpperCase() + detail.status.slice(1)
  return <p className="text-sm">{label}</p>
}
