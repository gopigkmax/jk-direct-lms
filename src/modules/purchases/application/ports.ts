import type { EnquiryEntity, OrderEntity, ProductEntity } from '../domain/purchase'

/** Port the use-cases depend on; Prisma implements it, tests fake it. */
export interface PurchaseRepository {
  listProducts(opts: { publishedOnly: boolean }): Promise<ProductEntity[]>
  findProduct(id: string): Promise<ProductEntity | null>
  createProduct(data: {
    kind: string
    title: string
    description: string | null
    pricePaise: number
    programmeId: string | null
  }): Promise<ProductEntity>
  setProductPublished(id: string, published: boolean): Promise<ProductEntity>

  createOrder(data: {
    productId: string
    productTitle: string
    productKind: string
    amountPaise: number
    buyerType: string
    appUserId: string | null
    buyerName: string
    buyerEmail: string
    buyerPhone: string | null
    paymentMethod: string
    paymentRef: string | null
    razorpayOrderId: string | null
  }): Promise<OrderEntity>
  findOrder(id: string): Promise<OrderEntity | null>
  findOrderByGatewayId(razorpayOrderId: string): Promise<OrderEntity | null>
  setGatewayOrderId(id: string, razorpayOrderId: string): Promise<OrderEntity>
  hasPaidOrder(productId: string, appUserId: string): Promise<boolean>
  markPaid(id: string, paymentRef: string | null): Promise<OrderEntity>
  markCancelled(id: string): Promise<OrderEntity>
  listOrders(): Promise<OrderEntity[]>
  listOrdersForUser(appUserId: string): Promise<OrderEntity[]>

  createEnquiry(data: {
    productId: string | null
    name: string
    email: string | null
    phone: string
    message: string | null
    appUserId: string | null
  }): Promise<EnquiryEntity>
  listEnquiries(): Promise<(EnquiryEntity & { productTitle: string | null })[]>
  setEnquiryStatus(id: string, status: string): Promise<EnquiryEntity>
}

/** Online payments (Razorpay). Absent credentials = `configured()` false. */
export interface PaymentGateway {
  configured(): boolean
  createOrder(input: {
    amountPaise: number
    receipt: string
  }): Promise<{ gatewayOrderId: string; keyId: string }>
  verifySignature(input: { gatewayOrderId: string; paymentId: string; signature: string }): boolean
}
