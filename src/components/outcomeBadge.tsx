import type { QueueRow } from '#/utils/types'

function Badge({
  tone,
  children,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral'
  children: React.ReactNode
}) {
  const toneClasses = {
    success: 'bg-green-100 text-green-800',
    warning: 'bg-amber-100 text-amber-800',
    danger: 'bg-red-100 text-red-800',
    neutral: 'bg-gray-100 text-gray-700',
  }[tone]
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${toneClasses}`}
    >
      {children}
    </span>
  )
}
export function outcomeBadge(row: QueueRow) {
  if (!row.agentRun) {
    return <Badge tone="neutral">running…</Badge>
  }
  if (row.agentRun.status === 'running') {
    return <Badge tone="neutral">running…</Badge>
  }
  switch (row.agentRun.outcome) {
    case 'auto_executed':
      return <Badge tone="success">Auto-executed</Badge>
    case 'escalated':
      return row.decision?.status === 'pending' ? (
        <Badge tone="warning">Escalated · pending review</Badge>
      ) : (
        <Badge tone="neutral">Escalated · {row.decision?.status}</Badge>
      )
    case 'error':
      return <Badge tone="danger">Error</Badge>
    default:
      return <Badge tone="neutral">{row.agentRun.outcome ?? 'unknown'}</Badge>
  }
}
