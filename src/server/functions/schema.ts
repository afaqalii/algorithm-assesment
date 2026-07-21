import z from 'zod'

export const submitSupportRequestInput = z.object({
  customerId: z.number().int(),
  requestText: z.string().min(1),
})

export const escalationIdInput = z.object({
  proposedActionId: z.number().int(),
})

export const decisionInput = z.object({
  proposedActionId: z.number().int(),
  reviewerName: z.string().min(1),
})
