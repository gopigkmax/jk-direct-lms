/**
 * Which file store the app uses, decided from what is configured. Pure: the
 * application layer passes in what it read from env.
 *
 *   azure — AZURE_STORAGE_ACCOUNT is set (Blob Storage, Entra ID sign-in)
 *   s3    — the four required S3_* vars are all set
 *   local — nothing set, on a developer machine (files on disk)
 *   none  — nothing set, in production → storage calls answer 503
 *
 * Azure wins when both are set: setting it is the deliberate switch.
 */
export type StorageProvider = 'azure' | 's3' | 'local' | 'none'

/**
 * The account name and key from an Azure Storage connection string
 * ("DefaultEndpointsProtocol=https;AccountName=…;AccountKey=…;EndpointSuffix=…"),
 * as the Portal's Access keys page gives it. Null when unset or a part is missing.
 */
export function parseConnectionString(cs: string | undefined): { accountName: string; accountKey: string } | null {
  if (!cs) return null
  const parts = new Map<string, string>()
  for (const piece of cs.split(';')) {
    const i = piece.indexOf('=')
    if (i > 0) parts.set(piece.slice(0, i).trim().toLowerCase(), piece.slice(i + 1).trim())
  }
  const accountName = parts.get('accountname')
  const accountKey = parts.get('accountkey')
  return accountName && accountKey ? { accountName, accountKey } : null
}

export function pickStorageProvider(c: { azureAccount: string | undefined; s3Complete: boolean; production: boolean }): StorageProvider {
  if (c.azureAccount) return 'azure'
  if (c.s3Complete) return 's3'
  return c.production ? 'none' : 'local'
}

/** A blob container name Azure accepts: 3–63 lowercase letters, digits and single hyphens, not at either end. */
export function isContainerName(name: string): boolean {
  return /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){2,62}$/.test(name)
}

/**
 * The window a short-lived link is valid for: from a few minutes BEFORE now (so a
 * server whose clock runs slightly ahead of Azure's still mints a usable link) to
 * `expiresInSeconds` after now.
 */
export function linkWindow(now: Date, expiresInSeconds: number, skewSeconds = 300): { startsOn: Date; expiresOn: Date } {
  return {
    startsOn: new Date(now.getTime() - skewSeconds * 1000),
    expiresOn: new Date(now.getTime() + expiresInSeconds * 1000),
  }
}

/**
 * Whether a cached signing key (valid until `keyExpiresOn`) can still sign a
 * link that lives `linkSeconds`, with a margin to spare. A link may never outlive
 * the key that signed it.
 */
export function keyStillUsable(keyExpiresOn: Date, now: Date, linkSeconds: number, marginSeconds = 600): boolean {
  return keyExpiresOn.getTime() - now.getTime() > (linkSeconds + marginSeconds) * 1000
}
