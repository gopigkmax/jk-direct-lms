import { prisma } from '@/lib/db'
import type { PurchaseRepository } from '../application/ports'

/** The only place in the purchases module that knows about Prisma. */
export class PrismaPurchaseRepository implements PurchaseRepository {
  listProducts({ publishedOnly }: { publishedOnly: boolean }) {
    return prisma.product.findMany({
      where: publishedOnly ? { published: true } : undefined,
      orderBy: { createdAt: 'desc' },
    })
  }
  findProduct(id: string) {
    return prisma.product.findUnique({ where: { id } })
  }
  createProduct(data: Parameters<PurchaseRepository['createProduct']>[0]) {
    return prisma.product.create({ data })
  }
  setProductPublished(id: string, published: boolean) {
    return prisma.product.update({ where: { id }, data: { published } })
  }

  createOrder(data: Parameters<PurchaseRepository['createOrder']>[0]) {
    return prisma.purchaseOrder.create({ data })
  }
  findOrder(id: string) {
    return prisma.purchaseOrder.findUnique({ where: { id } })
  }
  findOrderByGatewayId(razorpayOrderId: string) {
    return prisma.purchaseOrder.findUnique({ where: { razorpayOrderId } })
  }
  setGatewayOrderId(id: string, razorpayOrderId: string) {
    return prisma.purchaseOrder.update({ where: { id }, data: { razorpayOrderId } })
  }
  async hasPaidOrder(productId: string, appUserId: string) {
    const n = await prisma.purchaseOrder.count({ where: { productId, appUserId, status: 'paid' } })
    return n > 0
  }
  markPaid(id: string, paymentRef: string | null) {
    return prisma.purchaseOrder.update({
      where: { id },
      data: { status: 'paid', paidAt: new Date(), ...(paymentRef ? { paymentRef } : {}) },
    })
  }
  markCancelled(id: string) {
    return prisma.purchaseOrder.update({ where: { id }, data: { status: 'cancelled' } })
  }
  listOrders() {
    return prisma.purchaseOrder.findMany({ orderBy: { createdAt: 'desc' }, take: 500 })
  }
  listOrdersForUser(appUserId: string) {
    return prisma.purchaseOrder.findMany({ where: { appUserId }, orderBy: { createdAt: 'desc' } })
  }

  createEnquiry(data: Parameters<PurchaseRepository['createEnquiry']>[0]) {
    return prisma.enquiry.create({ data })
  }
  async listEnquiries() {
    const rows = await prisma.enquiry.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: { product: { select: { title: true } } },
    })
    return rows.map(({ product, ...e }) => ({ ...e, productTitle: product?.title ?? null }))
  }
  setEnquiryStatus(id: string, status: string) {
    return prisma.enquiry.update({ where: { id }, data: { status } })
  }
}

export const purchaseRepository = new PrismaPurchaseRepository()
