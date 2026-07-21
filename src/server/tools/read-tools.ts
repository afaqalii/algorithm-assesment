import { prisma } from '#/db.js'
import type { CustomerOrderSummary, OrderView } from '#/utils/types'

function toOrderView(order: {
  id: number
  customerId: number
  status: string
  amountPaid: number
  amountRefunded: number
  createdAt: Date
  shippedAt: Date | null
}): OrderView {
  return {
    id: order.id,
    customerId: order.customerId,
    status: order.status,
    amountPaidCents: order.amountPaid,
    amountRefundedCents: order.amountRefunded,
    createdAt: order.createdAt.toISOString(),
    shippedAt: order.shippedAt ? order.shippedAt.toISOString() : null,
  }
}

export async function getOrder(
  orderId: number,
): Promise<OrderView | { error: string }> {
  const order = await prisma.order.findUnique({ where: { id: orderId } })
  if (!order) {
    return { error: `No order found with id ${orderId}.` }
  }
  return toOrderView(order)
}

export async function getCustomerOrders(
  customerId: number,
): Promise<
  { customerId: number; orders: CustomerOrderSummary[] } | { error: string }
> {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
  })
  if (!customer) {
    return { error: `No customer found with id ${customerId}.` }
  }
  const orders = await prisma.order.findMany({
    where: { customerId },
    orderBy: { createdAt: 'desc' },
  })
  return {
    customerId,
    orders: orders.map((order) => ({
      id: order.id,
      status: order.status,
      amountPaidCents: order.amountPaid,
      amountRefundedCents: order.amountRefunded,
    })),
  }
}
