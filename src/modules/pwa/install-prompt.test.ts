import { describe, it, expect } from 'vitest'
import { detectPlatform, isIosDevice, isIosSafari } from './install-prompt'

/**
 * A user-agent table, because there is no other honest test of this.
 *
 * iOS Safari cannot be emulated in a test runner or in headless Chrome — the
 * behaviour being detected (no `beforeinstallprompt`, Add to Home Screen only
 * in Safari's own share sheet) is a property of the real browser. So the
 * strings below are real ones, and the test is that the rules read them the way
 * the guide assumes.
 */
const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1',
  iphoneInstagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 334.0.0.34.103',
  // An iPad on iPadOS 13+ lies and sends a desktop Safari UA. Only the touch
  // points give it away — and tablets are common work devices, so this is
  // not an edge case here.
  ipadDesktopMode:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
} as const

describe('isIosDevice', () => {
  it('recognises iPhones', () => {
    expect(isIosDevice(UA.iphoneSafari, 5)).toBe(true)
  })

  it('recognises an iPad pretending to be a Mac, by its touch points', () => {
    expect(isIosDevice(UA.ipadDesktopMode, 5)).toBe(true)
  })

  it('does not mistake a real Mac for one — no Mac reports more than one touch point', () => {
    expect(isIosDevice(UA.ipadDesktopMode, 0)).toBe(false)
    expect(isIosDevice(UA.mac, 0)).toBe(false)
  })

  it('leaves Android alone', () => {
    expect(isIosDevice(UA.androidChrome, 5)).toBe(false)
  })
})

describe('isIosSafari', () => {
  it('is true only for Safari itself', () => {
    expect(isIosSafari(UA.iphoneSafari, 5)).toBe(true)
  })

  it('is false for Chrome on iOS, which cannot add to the home screen', () => {
    expect(isIosSafari(UA.iphoneChrome, 5)).toBe(false)
  })

  it('is false inside an in-app browser we can name', () => {
    expect(isIosSafari(UA.iphoneInstagram, 5)).toBe(false)
  })
})

describe('detectPlatform', () => {
  const at = (userAgent: string, maxTouchPoints: number, hasInstallPrompt = false) =>
    detectPlatform({ userAgent, maxTouchPoints, hasInstallPrompt })

  it('a held prompt wins over everything the user agent could say', () => {
    expect(at(UA.androidChrome, 5, true)).toBe('browser-prompt')
    expect(at(UA.mac, 0, true)).toBe('browser-prompt')
  })

  it('iOS Safari gets the Share → Add to Home Screen story', () => {
    expect(at(UA.iphoneSafari, 5)).toBe('ios-safari')
    expect(at(UA.ipadDesktopMode, 5)).toBe('ios-safari')
  })

  it('another browser on iOS is told to switch to Safari first', () => {
    expect(at(UA.iphoneChrome, 5)).toBe('ios-other-browser')
    expect(at(UA.iphoneInstagram, 5)).toBe('ios-other-browser')
  })

  it('says nothing when there is nothing useful to say', () => {
    // Android with no prompt offered: Chrome has decided not to, and a menu
    // walkthrough it did not ask for is noise.
    expect(at(UA.androidChrome, 5)).toBe('unsupported')
    expect(at(UA.mac, 0)).toBe('unsupported')
  })
})
