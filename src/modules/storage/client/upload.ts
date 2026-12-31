import { contentTypeOf } from '../domain/content-type'

export interface SentFile {
  /** Where the file now is in the bucket. */
  key: string
  filename: string
  contentType: string
}

/** For the request after the upload: a dropped connection in words, instead of the browser's "Failed to fetch". */
export const lost = (): never => {
  throw new Error('No answer from the server. Check the internet connection and try again.')
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Browser side of every upload: asks `presignUrl` for a signed link and puts the file in the bucket. The route that
 * records or reads it then gets what this returns. A dropped connection is tried once more; what still fails is an
 * Error whose message is written for the person.
 */
export async function sendFile(presignUrl: string, file: File, /** Sent along when asking for the link. */ extra: Record<string, unknown> = {}): Promise<SentFile> {
  const meta = { filename: file.name, contentType: contentTypeOf(file) }
  const once = async (): Promise<SentFile> => {
    const presign = await fetch(presignUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...extra, ...meta, bytes: file.size }) })
    if (!presign.ok) {
      const body = (await presign.json().catch(() => ({}))) as { error?: string }
      throw new Error(presign.status === 503 ? 'Uploads are not set up yet.' : (body.error ?? 'The upload did not go through. Try again.'))
    }
    const signed = (await presign.json()) as { url: string; key: string; requiredHeaders: Record<string, string> }
    const put = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: file })
    if (!put.ok) throw new Error('The upload did not go through. Try again.')
    return { ...meta, key: signed.key }
  }
  // fetch throws a TypeError when the connection fails; every other error already says what is wrong.
  try {
    return await once()
  } catch (err) {
    if (!(err instanceof TypeError)) throw err
  }
  await wait(1500)
  try {
    return await once()
  } catch (err) {
    throw err instanceof TypeError ? new Error('The upload did not go through. Check the internet connection and try again.') : err
  }
}

/**
 * Several files, one after another. One bad file never stops the others: what did not go is named in the answer
 * (null when everything went).
 */
export async function sendEach(files: File[], one: (file: File) => Promise<void>, onProgress: (done: number) => void): Promise<string | null> {
  const failed: { name: string; why: string }[] = []
  for (const [i, file] of files.entries()) {
    try {
      await one(file)
    } catch (err) {
      failed.push({ name: file.name, why: err instanceof Error ? err.message : 'Upload failed' })
    }
    onProgress(i + 1)
  }
  if (failed.length === 0) return null
  return files.length === 1 ? failed[0].why : `${failed.length} of ${files.length} not uploaded: ${failed.map((f) => f.name).join(', ')}. ${failed[0].why}`
}
