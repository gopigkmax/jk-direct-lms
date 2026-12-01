import { describe, expect, it } from 'vitest'
import {
  canBuy,
  formatRupees,
  normalizeEnquiry,
  normalizeNewProduct,
  normalizePaymentRef,
  rupeesToPaise,
  summarizeRevenue,
} from './purchase'

describe('purchases domain', () => {
  it('outside customers can only buy published Smart Topics', () => {
    expect(canBuy('outside', { kind: 'smart_topics', published: true })).toBe(true)
    expect(canBuy('outside', { kind: 'material', published: true })).toBe(false)
    expect(canBuy('outside', { kind: 'test_series', published: true })).toBe(false)
    expect(canBuy('student', { kind: 'material', published: true })).toBe(true)
    expect(canBuy('student', { kind: 'material', published: false })).toBe(false)
  })

  it('converts rupees to paise and rejects bad prices', () => {
    expect(rupeesToPaise('499.50')).toBe(49950)
    expect(rupeesToPaise(999)).toBe(99900)
    expect(() => rupeesToPaise(0)).toThrow()
    expect(() => rupeesToPaise('abc')).toThrow()
  })

  it('formats rupees', () => {
    expect(formatRupees(99900)).toBe('₹999')
    expect(formatRupees(49950)).toBe('₹499.50')
  })

  it('only keeps programmeId for smart_topics products', () => {
    const base = { title: 'T', price: 10, programmeId: 'p1' }
    expect(normalizeNewProduct({ ...base, kind: 'smart_topics' }).programmeId).toBe('p1')
    expect(normalizeNewProduct({ ...base, kind: 'material' }).programmeId).toBeNull()
    expect(() => normalizeNewProduct({ ...base, kind: 'nope' })).toThrow()
  })

  it('validates enquiries and payment references', () => {
    expect(normalizeEnquiry({ name: 'A', phone: '+91 98765 43210' }).phone).toBe('919876543210')
    expect(() => normalizeEnquiry({ name: 'A', phone: '12' })).toThrow()
    expect(() => normalizePaymentRef('x')).toThrow()
    expect(normalizePaymentRef('412345678901')).toBe('412345678901')
  })

  it('counts only paid orders as revenue', () => {
    const s = summarizeRevenue([
      { status: 'paid', amountPaise: 1000, productKind: 'material' },
      { status: 'paid', amountPaise: 5000, productKind: 'smart_topics' },
      { status: 'pending', amountPaise: 7000, productKind: 'smart_topics' },
      { status: 'cancelled', amountPaise: 9000, productKind: 'material' },
    ])
    expect(s.receivedPaise).toBe(6000)
    expect(s.paidOrders).toBe(2)
    expect(s.pendingPaise).toBe(7000)
    expect(s.byKind).toHaveLength(2)
  })
})
