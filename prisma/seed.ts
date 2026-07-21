import { PrismaClient } from '../src/generated/prisma/client.js'

import { PrismaPg } from '@prisma/adapter-pg'

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
})

const prisma = new PrismaClient({ adapter })

async function main() {
  console.log('🌱 Seeding database...')

  // Children first, respecting FK restrict constraints.
  await prisma.reviewerDecision.deleteMany()
  await prisma.refund.deleteMany()
  await prisma.proposedAction.deleteMany()
  await prisma.toolCall.deleteMany()
  await prisma.agentRun.deleteMany()
  await prisma.supportRequest.deleteMany()
  await prisma.order.deleteMany()
  await prisma.customer.deleteMany()

  const alice = await prisma.customer.create({
    data: { name: 'Alice Johnson', email: 'alice@example.com' },
  })
  const bob = await prisma.customer.create({
    data: { name: 'Bob Martinez', email: 'bob@example.com' },
  })
  const carla = await prisma.customer.create({
    data: { name: 'Carla Diaz', email: 'carla@example.com' },
  })

  // Orders cover every guardrail case reachable from seed data:
  // unshipped/shipped, fully paid/partially refunded/fully refunded,
  // small (auto-refund candidate) vs. large (escalates), and a
  // cross-customer pair (2001 belongs to Carla, not Alice) to exercise
  // the "someone else's order" guardrail.
  await prisma.order.createMany({
    data: [
      {
        id: 1001,
        customerId: alice.id,
        status: 'placed',
        amountPaid: 5999,
        amountRefunded: 0,
      },
      {
        id: 1002,
        customerId: alice.id,
        status: 'shipped',
        amountPaid: 5999,
        amountRefunded: 0,
        shippedAt: new Date('2026-07-10'),
      },
      {
        id: 1003,
        customerId: alice.id,
        status: 'placed',
        amountPaid: 12900,
        amountRefunded: 12900,
      },
      {
        id: 1004,
        customerId: alice.id,
        status: 'shipped',
        amountPaid: 20000,
        amountRefunded: 5000,
        shippedAt: new Date('2026-07-05'),
      },
      {
        id: 1043,
        customerId: bob.id,
        status: 'placed',
        amountPaid: 8450,
        amountRefunded: 0,
      },
      {
        id: 1044,
        customerId: bob.id,
        status: 'shipped',
        amountPaid: 45000,
        amountRefunded: 0,
        shippedAt: new Date('2026-07-01'),
      },
      {
        id: 2001,
        customerId: carla.id,
        status: 'placed',
        amountPaid: 7500,
        amountRefunded: 0,
      },
      {
        id: 2002,
        customerId: carla.id,
        status: 'delivered',
        amountPaid: 6000,
        amountRefunded: 0,
        shippedAt: new Date('2026-06-20'),
      },
    ],
  })

  // Bump the sequence past the highest hand-assigned id so future
  // autoincrement inserts (e.g. from the app) don't collide with seed rows.
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('orders', 'id'), (SELECT MAX(id) FROM orders))`,
  )

  console.log('✅ Seeded 3 customers and 8 orders')
}

main()
  .catch((e) => {
    console.error('❌ Error seeding database:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
