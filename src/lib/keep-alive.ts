/**
 * A JSON answer that takes minutes (an AI reading a paper) leaves its connection silent, and browsers,
 * phones and proxies cut silent connections: the person sees "Failed to fetch" while the server works on.
 * This answers at once with a space every few seconds (JSON ignores leading spaces), then the real answer.
 *
 * The HTTP status is sent first, so it is always 200; the real one travels in the body. Read it with
 * `readKeptAlive`. Check permissions and parse the body BEFORE calling this, so those keep their own status.
 */
const BEAT_MS = 10_000

type Envelope = { status: number; body: unknown }

/** `work` runs to its end even if the person leaves. `onError` turns what it throws into a response (jsonError). */
export function keepAliveJson(work: () => Promise<Response>, onError: (err: unknown) => Response, beatMs = BEAT_MS): Response {
  const encoder = new TextEncoder()
  let timer: ReturnType<typeof setInterval> | undefined
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true
      const send = (text: string) => {
        if (!open) return
        try {
          controller.enqueue(encoder.encode(text))
        } catch {
          open = false // the person left
          clearInterval(timer)
        }
      }
      send(' ')
      timer = setInterval(() => send(' '), beatMs)
      // Not awaited inside start(): the beats must flow while the work runs.
      void (async () => {
        const res = await work().catch(onError)
        const envelope: Envelope = { status: res.status, body: await res.json().catch(() => ({})) }
        clearInterval(timer)
        send(JSON.stringify(envelope))
        if (open) controller.close()
      })().catch((err) => {
        clearInterval(timer)
        console.error('[keep-alive] could not finish the answer', err)
        if (open) controller.error(err)
      })
    },
    cancel() {
      clearInterval(timer)
    },
  })
  // no-transform: a proxy that compresses would hold the spaces back.
  return new Response(stream, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' } })
}

/** The connection was lost before the answer came. The server may still be finishing the work. */
export class ConnectionLostError extends Error {
  constructor() {
    super('The connection was lost. Check the internet, then refresh this page: the server may still have finished.')
    this.name = 'ConnectionLostError'
  }
}

/** Browser side: POST to a kept-alive route. What went wrong is thrown as an Error whose message is for the person. */
export async function postKept<T>(url: string, body?: unknown, notSetUp = 'Uploads or AI reading are not set up yet.'): Promise<T> {
  const res = await readKeptAlive<T>(fetch(url, { method: 'POST', headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined }))
  if (!res.ok) throw new Error(res.status === 503 ? notSetUp : (res.body.error ?? 'That did not work. Try again.'))
  return res.body
}

/** Browser side: the real status and body, whether the route kept the connection alive or answered plainly. */
export async function readKeptAlive<T>(request: Promise<Response>): Promise<{ ok: boolean; status: number; body: T & { error?: string } }> {
  let res: Response
  try {
    res = await request
  } catch {
    throw new ConnectionLostError()
  }
  if (!res.ok) return { ok: false, status: res.status, body: await res.json().catch(() => ({})) }
  let envelope: Envelope
  try {
    envelope = (await res.json()) as Envelope
  } catch {
    throw new ConnectionLostError()
  }
  return { ok: envelope.status < 400, status: envelope.status, body: envelope.body as T & { error?: string } }
}
