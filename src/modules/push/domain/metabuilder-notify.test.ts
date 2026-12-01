import { describe, expect, it } from 'vitest'
import { createHmac } from 'node:crypto'
import {
  MAX_CLOCK_SKEW_SECONDS,
  MetaBuilderNotifyValidationError,
  notificationClickPath,
  parseMetaBuilderNotification,
  signatureFor,
  verifyMetaBuilderSignature,
} from './metabuilder-notify'

const SECRET = 'test-secret'
const NOW = 1_790_000_000
const BODY = JSON.stringify({ title: 'Live · Change request', recipient_email: 'a@b.c' })

function signed(body = BODY, timestamp = String(NOW), secret = SECRET) {
  // Computed independently of `signatureFor`, the way MetaBuilder's Python does it.
  const hex = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')
  return { secret: SECRET, timestamp, signature: `sha256=${hex}`, rawBody: body, nowSeconds: NOW }
}

describe('verifyMetaBuilderSignature', () => {
  it('accepts what MetaBuilder signs', () => {
    expect(verifyMetaBuilderSignature(signed())).toBe(true)
    expect(signatureFor(SECRET, String(NOW), BODY)).toBe(signed().signature)
  })

  it('refuses a changed body, another secret, or a missing header', () => {
    expect(verifyMetaBuilderSignature({ ...signed(), rawBody: BODY + ' ' })).toBe(false)
    expect(verifyMetaBuilderSignature(signed(BODY, String(NOW), 'other'))).toBe(false)
    expect(verifyMetaBuilderSignature({ ...signed(), signature: null })).toBe(false)
    expect(verifyMetaBuilderSignature({ ...signed(), timestamp: null })).toBe(false)
    expect(verifyMetaBuilderSignature({ ...signed(), secret: '' })).toBe(false)
  })

  it('refuses a replay from outside the clock window', () => {
    const old = signed(BODY, String(NOW - MAX_CLOCK_SKEW_SECONDS - 1))
    expect(verifyMetaBuilderSignature(old)).toBe(false)
    const edge = signed(BODY, String(NOW - MAX_CLOCK_SKEW_SECONDS))
    expect(verifyMetaBuilderSignature(edge)).toBe(true)
    expect(verifyMetaBuilderSignature({ ...signed(), timestamp: '12abc' })).toBe(false)
  })
})

describe('parseMetaBuilderNotification', () => {
  it('reads the contract', () => {
    const n = parseMetaBuilderNotification({
      version: 1,
      id: 'ticket:ticket.live:262:x:69:host',
      event: 'ticket.live',
      recipient_email: ' Pat@Example.com ',
      title: 'Live · Change request',
      body: '“Gear log import” is now in the app.',
      url: 'https://app.example/?mb_ticket=262',
      tag: 'ticket-262',
      work_request_id: 262,
    })
    expect(n).toMatchObject({
      recipientEmail: 'pat@example.com',
      tag: 'ticket-262',
      workRequestId: 262,
      event: 'ticket.live',
    })
  })

  it('needs someone to send it to and something to say', () => {
    expect(() => parseMetaBuilderNotification({ title: 'x' })).toThrow(MetaBuilderNotifyValidationError)
    expect(() => parseMetaBuilderNotification({ recipient_email: 'a@b.c' })).toThrow(
      MetaBuilderNotifyValidationError,
    )
    expect(() => parseMetaBuilderNotification(null)).toThrow(MetaBuilderNotifyValidationError)
  })
})

describe('notificationClickPath', () => {
  it('opens Home with the chat on the request, not the root that redirects', () => {
    const base = parseMetaBuilderNotification({ recipient_email: 'a@b.c', title: 't', work_request_id: 7 })
    expect(notificationClickPath(base, '/home')).toBe('/home?mb_ticket=7')
    expect(notificationClickPath({ ...base, workRequestId: null }, '/home')).toBe('/home')
  })
})
