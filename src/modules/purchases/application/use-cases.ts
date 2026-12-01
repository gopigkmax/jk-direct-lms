import {
  PurchaseConflictError,
  PurchaseNotConfiguredError,
  PurchaseNotFoundError,
  PurchaseValidationError,
  canBuy,
  normalizeBuyer,
  normalizeEnquiry,
  normalizeNewProduct,
  normalizePaymentRef,
  summarizeRevenue,
  type BuyerType,
  type OrderEntity,
  type ProductEntity,
} from '../domain/purchase'
import type { PaymentGateway, PurchaseRepository } from './ports'

/** What a buyer may see: published products, narrowed to what they may buy. */
export async function listShop(repo: PurchaseRepository, buyerType: BuyerType) {
  const products = await repo.listProducts({ publishedOnly: true })
  return products.filter((p) => canBuy(buyerType, p))
}

export function createProduct(repo: PurchaseRepository, input: Parameters<typeof normalizeNewProduct>[0]) {
  return repo.createProduct(normalizeNewProduct(input))
}

export async function setProductPublished(repo: PurchaseRepository, id: string, published: boolean) {
  if (!(await repo.findProduct(id))) throw new PurchaseNotFoundError('product')
  return repo.setProductPublished(id, published)
}

export interface PlaceOrderInput {
  buyerType: BuyerType
  /** Set for signed-in students; their name/email come from the account. */
  appUserId: string | null
  productId: string
  buyer: { name?: unknown; email?: unknown; phone?: unknown }
  method: 'razorpay' | 'manual'
  paymentRef?: unknown
}

export type PlaceOrderResult =
  | { order: OrderEntity; checkout: { keyId: string; gatewayOrderId: string; amountPaise: number } }
  | { order: OrderEntity; checkout: null }

/**
 * Create a PENDING order. The price is read from the product here — never from
 * the client. Razorpay: returns what the checkout needs; the order turns paid
 * only when the signature verifies. Manual: records the buyer's UPI reference;
 * the admin confirms receipt.
 */
export async function placeOrder(
  repo: PurchaseRepository,
  gateway: PaymentGateway,
  input: PlaceOrderInput,
): Promise<PlaceOrderResult> {
  const product = await repo.findProduct(input.productId)
  if (!product || !canBuy(input.buyerType, product)) throw new PurchaseNotFoundError('product')
  const buyer = normalizeBuyer(input.buyer)
  if (input.method === 'razorpay' && !gateway.configured()) {
    throw new PurchaseNotConfiguredError('online payment')
  }
  const paymentRef = input.method === 'manual' ? normalizePaymentRef(input.paymentRef) : null
  if (input.appUserId && (await repo.hasPaidOrder(product.id, input.appUserId))) {
    throw new PurchaseConflictError('you have already bought this')
  }
  const order = await repo.createOrder({
    productId: product.id,
    productTitle: product.title,
    productKind: product.kind,
    amountPaise: product.pricePaise,
    buyerType: input.buyerType,
    appUserId: input.appUserId,
    buyerName: buyer.name,
    buyerEmail: buyer.email,
    buyerPhone: buyer.phone,
    paymentMethod: input.method,
    paymentRef,
    razorpayOrderId: null,
  })
  if (input.method === 'manual') return { order, checkout: null }
  const g = await gateway.createOrder({ amountPaise: order.amountPaise, receipt: order.id })
  const withGateway = await repo.setGatewayOrderId(order.id, g.gatewayOrderId)
  return {
    order: withGateway,
    checkout: { keyId: g.keyId, gatewayOrderId: g.gatewayOrderId, amountPaise: order.amountPaise },
  }
}

/** Called after Razorpay's checkout: only a valid signature turns the order paid. */
export async function completeOnlinePayment(
  repo: PurchaseRepository,
  gateway: PaymentGateway,
  input: { gatewayOrderId: string; paymentId: string; signature: string },
): Promise<OrderEntity> {
  const order = await repo.findOrderByGatewayId(input.gatewayOrderId)
  if (!order) throw new PurchaseNotFoundError('order')
  if (!gateway.verifySignature(input)) {
    throw new PurchaseValidationError('payment could not be verified')
  }
  if (order.status === 'paid') return order
  return repo.markPaid(order.id, input.paymentId)
}

/** Admin: money confirmed in the account. */
export async function confirmPayment(repo: PurchaseRepository, orderId: string) {
  const order = await repo.findOrder(orderId)
  if (!order) throw new PurchaseNotFoundError('order')
  if (order.status === 'paid') return order
  if (order.status === 'cancelled') throw new PurchaseConflictError('this order was cancelled')
  return repo.markPaid(order.id, order.paymentRef)
}

export async function cancelOrder(repo: PurchaseRepository, orderId: string) {
  const order = await repo.findOrder(orderId)
  if (!order) throw new PurchaseNotFoundError('order')
  if (order.status === 'paid') throw new PurchaseConflictError('a paid order cannot be cancelled')
  return repo.markCancelled(order.id)
}

export async function submitEnquiry(
  repo: PurchaseRepository,
  appUserId: string | null,
  input: Parameters<typeof normalizeEnquiry>[0],
) {
  const data = normalizeEnquiry(input)
  if (data.productId && !(await repo.findProduct(data.productId))) data.productId = null
  return repo.createEnquiry({ ...data, appUserId })
}

export async function setEnquiryStatus(repo: PurchaseRepository, id: string, status: unknown) {
  if (status !== 'new' && status !== 'contacted' && status !== 'closed') {
    throw new PurchaseValidationError('status is not valid')
  }
  return repo.setEnquiryStatus(id, status)
}

/** Admin dashboard: every order, enquiry and product plus the money summary. */
export async function adminOverview(repo: PurchaseRepository) {
  const [orders, enquiries, products] = await Promise.all([
    repo.listOrders(),
    repo.listEnquiries(),
    repo.listProducts({ publishedOnly: false }),
  ])
  return { orders, enquiries, products, revenue: summarizeRevenue(orders) }
}

export type { ProductEntity }
