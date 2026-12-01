/**
 * PURCHASES domain — pure logic, ZERO I/O. Products (study materials, books, test
 * series, the Smart Topics programme), orders and enquiries. Money is integer
 * paise. Outside customers may only buy Smart Topics; students buy anything.
 */

export const PRODUCT_KINDS = ['material', 'book', 'test_series', 'smart_topics'] as const
export type ProductKind = (typeof PRODUCT_KINDS)[number]
export const KIND_LABEL: Record<string, string> = {
  material: 'Study material',
  book: 'Book',
  test_series: 'Test series',
  smart_topics: 'Smart Topics programme',
}

export type BuyerType = 'student' | 'outside'
export type PaymentMethod = 'razorpay' | 'manual'

export interface ProductEntity {
  id: string
  kind: string
  title: string
  description: string | null
  pricePaise: number
  programmeId: string | null
  published: boolean
  createdAt: Date
  updatedAt: Date
}

export interface OrderEntity {
  id: string
  productId: string
  productTitle: string
  productKind: string
  amountPaise: number
  status: string
  buyerType: string
  appUserId: string | null
  buyerName: string
  buyerEmail: string
  buyerPhone: string | null
  paymentMethod: string
  paymentRef: string | null
  razorpayOrderId: string | null
  note: string | null
  paidAt: Date | null
  createdAt: Date
}

export interface EnquiryEntity {
  id: string
  productId: string | null
  name: string
  email: string | null
  phone: string
  message: string | null
  status: string
  appUserId: string | null
  createdAt: Date
}

export class PurchaseValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PurchaseValidationError'
  }
}
export class PurchaseNotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`)
    this.name = 'PurchaseNotFoundError'
  }
}
export class PurchaseConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PurchaseConflictError'
  }
}
export class PurchaseNotConfiguredError extends Error {
  constructor(what: string) {
    super(`${what} is not configured`)
    this.name = 'PurchaseNotConfiguredError'
  }
}

function text(raw: unknown, field: string, max: number, required: boolean): string | null {
  const v = (typeof raw === 'string' ? raw : '').trim().replace(/[ \t]+/g, ' ')
  if (!v) {
    if (required) throw new PurchaseValidationError(`${field} is required`)
    return null
  }
  if (v.length > max) throw new PurchaseValidationError(`${field} must be ${max} characters or fewer`)
  return v
}

export function isProductKind(v: unknown): v is ProductKind {
  return typeof v === 'string' && (PRODUCT_KINDS as readonly string[]).includes(v)
}

/** Rupees (number or "499.50") → paise. Rejects zero/negative/absurd prices. */
export function rupeesToPaise(raw: unknown): number {
  const n = typeof raw === 'string' ? Number(raw.trim()) : typeof raw === 'number' ? raw : NaN
  if (!Number.isFinite(n) || n <= 0) throw new PurchaseValidationError('price must be more than 0')
  if (n > 1_000_000) throw new PurchaseValidationError('price is too high')
  return Math.round(n * 100)
}

export function formatRupees(paise: number): string {
  const rupees = paise / 100
  const whole = paise % 100 === 0
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

export function normalizeNewProduct(input: {
  kind?: unknown
  title?: unknown
  description?: unknown
  price?: unknown
  programmeId?: unknown
}) {
  if (!isProductKind(input.kind)) {
    throw new PurchaseValidationError('choose what kind of product this is')
  }
  const programmeId = text(input.programmeId, 'programme', 100, false)
  return {
    kind: input.kind,
    title: text(input.title, 'title', 200, true)!,
    description: text(input.description, 'description', 2000, false),
    pricePaise: rupeesToPaise(input.price),
    programmeId: input.kind === 'smart_topics' ? programmeId : null,
  }
}

/** The rule: outside customers may buy Smart Topics only. */
export function canBuy(
  buyerType: BuyerType,
  product: Pick<ProductEntity, 'kind' | 'published'>,
): boolean {
  if (!product.published) return false
  return buyerType === 'student' || product.kind === 'smart_topics'
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export function normalizeEmail(raw: unknown): string {
  const v = text(raw, 'email', 200, true)!.toLowerCase()
  if (!EMAIL.test(v)) throw new PurchaseValidationError('email is not valid')
  return v
}
export function normalizePhone(raw: unknown, required: boolean): string | null {
  const v = text(raw, 'phone', 20, required)
  if (!v) return null
  const digits = v.replace(/[\s\-+()]/g, '')
  if (!/^\d{10,13}$/.test(digits)) throw new PurchaseValidationError('phone number is not valid')
  return digits
}

export function normalizeBuyer(input: { name?: unknown; email?: unknown; phone?: unknown }) {
  return {
    name: text(input.name, 'name', 120, true)!,
    email: normalizeEmail(input.email),
    phone: normalizePhone(input.phone, false),
  }
}

export function normalizeEnquiry(input: {
  name?: unknown
  email?: unknown
  phone?: unknown
  message?: unknown
  productId?: unknown
}) {
  const email = text(input.email, 'email', 200, false)
  return {
    name: text(input.name, 'name', 120, true)!,
    email: email ? normalizeEmail(email) : null,
    phone: normalizePhone(input.phone, true)!,
    message: text(input.message, 'message', 2000, false),
    productId: text(input.productId, 'product', 100, false),
  }
}

/** A UPI/UTR reference the buyer typed after paying (manual path). */
export function normalizePaymentRef(raw: unknown): string {
  const v = text(raw, 'payment reference', 60, true)!
  if (!/^[A-Za-z0-9\-_/.]{6,60}$/.test(v)) {
    throw new PurchaseValidationError('payment reference looks wrong (use the UPI transaction id)')
  }
  return v
}

export interface RevenueSummary {
  receivedPaise: number
  paidOrders: number
  pendingPaise: number
  pendingOrders: number
  byKind: { kind: string; receivedPaise: number; orders: number }[]
}

/** Revenue = paid orders only. Pending money is shown apart, never counted as received. */
export function summarizeRevenue(
  orders: Pick<OrderEntity, 'status' | 'amountPaise' | 'productKind'>[],
): RevenueSummary {
  const s: RevenueSummary = {
    receivedPaise: 0,
    paidOrders: 0,
    pendingPaise: 0,
    pendingOrders: 0,
    byKind: [],
  }
  const kinds = new Map<string, { receivedPaise: number; orders: number }>()
  for (const o of orders) {
    if (o.status === 'paid') {
      s.receivedPaise += o.amountPaise
      s.paidOrders += 1
      const k = kinds.get(o.productKind) ?? { receivedPaise: 0, orders: 0 }
      k.receivedPaise += o.amountPaise
      k.orders += 1
      kinds.set(o.productKind, k)
    } else if (o.status === 'pending') {
      s.pendingPaise += o.amountPaise
      s.pendingOrders += 1
    }
  }
  s.byKind = [...kinds.entries()].map(([kind, v]) => ({ kind, ...v }))
  return s
}
