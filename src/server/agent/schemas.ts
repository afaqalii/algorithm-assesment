import { z } from 'zod'

export const getOrderInputSchema = z.object({
  order_id: z.number().int(),
})

export const getCustomerOrdersInputSchema = z.object({})

export const proposeRefundInputSchema = z.object({
  order_id: z.number().int(),
  amount_cents: z.number().int().positive(),
  reason: z.string().min(1),
})

export const proposeCancellationInputSchema = z.object({
  order_id: z.number().int(),
  reason: z.string().min(1),
})

export const proposeReplacementInputSchema = z.object({
  order_id: z.number().int(),
  reason: z.string().min(1),
})

export const escalateInputSchema = z.object({
  order_id: z.number().int().nullable().optional(),
  reason: z.string().min(1),
})
