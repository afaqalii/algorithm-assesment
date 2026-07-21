import { submitSupportRequest } from '#/server/functions/support-requests'
import type { Customer } from '#/utils/types'
import { useState } from 'react'

export function NewRequestForm({
  customers,
  onSubmitted,
}: {
  customers: Array<Customer>
  onSubmitted: () => void
}) {
  const [customerId, setCustomerId] = useState<number | ''>('')
  const [requestText, setRequestText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // submit customer support request
  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (customerId === '' || !requestText.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      await submitSupportRequest({
        data: { customerId, requestText: requestText.trim() },
      })
      setRequestText('')
      onSubmitted()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit request.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-8 rounded-lg border border-gray-200 p-4"
    >
      <h2 className="mb-3 text-sm font-semibold text-gray-700">
        Simulate an incoming support request
      </h2>
      <div className="flex flex-col gap-3 sm:flex-row">
        <select
          className="rounded border border-gray-300 px-3 py-2 text-sm"
          value={customerId}
          onChange={(e) =>
            setCustomerId(e.target.value ? Number(e.target.value) : '')
          }
        >
          <option value="">Select customer…</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.name} ({customer.email})
            </option>
          ))}
        </select>
        <input
          className="flex-1 rounded border border-gray-300 px-3 py-2 text-sm"
          placeholder='e.g. "I want a refund for order 1043."'
          value={requestText}
          onChange={(e) => setRequestText(e.target.value)}
        />
        <button
          type="submit"
          disabled={submitting || customerId === '' || !requestText.trim()}
          className="rounded bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {submitting ? 'Running agent…' : 'Submit'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </form>
  )
}
