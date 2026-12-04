import { describe, expect, it } from 'vitest'
import { isContainerName, keyStillUsable, linkWindow, parseConnectionString, pickStorageProvider } from './provider'

describe('pickStorageProvider', () => {
  it('prefers Azure when it is set, even with S3 set too', () => {
    expect(pickStorageProvider({ azureAccount: 'jkfiles', s3Complete: true, production: true })).toBe('azure')
  })
  it('uses S3 when only S3 is set', () => {
    expect(pickStorageProvider({ azureAccount: undefined, s3Complete: true, production: true })).toBe('s3')
  })
  it('keeps files on disk on a developer machine, and refuses in production', () => {
    expect(pickStorageProvider({ azureAccount: undefined, s3Complete: false, production: false })).toBe('local')
    expect(pickStorageProvider({ azureAccount: undefined, s3Complete: false, production: true })).toBe('none')
  })
  it('treats an empty account name as unset', () => {
    expect(pickStorageProvider({ azureAccount: '', s3Complete: false, production: true })).toBe('none')
  })
})

describe('isContainerName', () => {
  it('accepts Azure container names', () => {
    expect(isContainerName('uploads')).toBe(true)
    expect(isContainerName('jk-direct-files')).toBe(true)
  })
  it('rejects names Azure refuses', () => {
    expect(isContainerName('Uploads')).toBe(false)
    expect(isContainerName('ab')).toBe(false)
    expect(isContainerName('-uploads')).toBe(false)
    expect(isContainerName('up--loads')).toBe(false)
    expect(isContainerName('uploads-')).toBe(false)
  })
})

describe('link windows and signing keys', () => {
  const now = new Date('2026-12-02T12:00:00Z')
  it('starts a link a little before now and ends it after the asked time', () => {
    const w = linkWindow(now, 300)
    expect(w.startsOn.toISOString()).toBe('2026-12-02T11:55:00.000Z')
    expect(w.expiresOn.toISOString()).toBe('2026-12-02T12:05:00.000Z')
  })
  it('re-uses a signing key only while it outlives the link with room to spare', () => {
    expect(keyStillUsable(new Date('2026-12-02T14:00:00Z'), now, 900)).toBe(true)
    expect(keyStillUsable(new Date('2026-12-02T12:20:00Z'), now, 900)).toBe(false)
    expect(keyStillUsable(new Date('2026-12-02T11:00:00Z'), now, 300)).toBe(false)
  })
})

describe('parseConnectionString', () => {
  it('reads the account name and key from a Portal connection string', () => {
    const cs = 'DefaultEndpointsProtocol=https;AccountName=jkdirectfiles;AccountKey=abc+/def==;EndpointSuffix=core.windows.net'
    expect(parseConnectionString(cs)).toEqual({ accountName: 'jkdirectfiles', accountKey: 'abc+/def==' })
  })
  it('is null when unset or when the name or key is missing', () => {
    expect(parseConnectionString(undefined)).toBeNull()
    expect(parseConnectionString('')).toBeNull()
    expect(parseConnectionString('AccountName=jkdirectfiles')).toBeNull()
    expect(parseConnectionString('not a connection string')).toBeNull()
  })
})
