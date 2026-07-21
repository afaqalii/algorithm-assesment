export const AUTO_REFUND_MAX_CENTS = 10_000 // $100.00

export function isAutoApprovableRefundAmount(amountCents: number): boolean {
  return amountCents <= AUTO_REFUND_MAX_CENTS
}
