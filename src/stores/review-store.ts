/**
 * Small client-only UI state (docs/07-frontend-requirements.md): who the
 * reviewer identifies as (no auth in scope), and which proposed-action ids
 * currently have an in-flight Approve/Reject request so the buttons can be
 * disabled optimistically while polling reconciles with server state.
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ReviewStore {
  reviewerName: string
  setReviewerName: (name: string) => void
  pendingActionIds: Set<number>
  markPending: (actionId: number) => void
  clearPending: (actionId: number) => void
}

export const useReviewStore = create<ReviewStore>()(
  persist(
    (set) => ({
      reviewerName: '',
      setReviewerName: (name) => set({ reviewerName: name }),
      pendingActionIds: new Set(),
      markPending: (actionId) =>
        set((state) => ({
          pendingActionIds: new Set(state.pendingActionIds).add(actionId),
        })),
      clearPending: (actionId) =>
        set((state) => {
          const next = new Set(state.pendingActionIds)
          next.delete(actionId)
          return { pendingActionIds: next }
        }),
    }),
    {
      name: 'support-ops-reviewer',
      partialize: (state) => ({ reviewerName: state.reviewerName }),
    },
  ),
)
