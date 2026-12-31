/**
 * Turns a "load one" method into one query for everyone: calls made in the same moment (a list of students, each
 * asking for their own rows) are gathered and loaded together, instead of one database round trip each.
 * Nothing is remembered between batches, so an answer is never old.
 */
export function batched<Row, Out>(loadMany: (ids: string[]) => Promise<Row[]>, idOf: (row: Row) => string, shape: (rows: Row[]) => Out): (id: string) => Promise<Out> {
  let waiting: Map<string, { resolve: (v: Out) => void; reject: (e: unknown) => void }[]> | null = null

  const flush = async (batch: NonNullable<typeof waiting>) => {
    try {
      const rows = new Map<string, Row[]>()
      for (const row of await loadMany([...batch.keys()])) {
        const id = idOf(row)
        rows.set(id, [...(rows.get(id) ?? []), row])
      }
      // Shaped once per caller, so two callers never share one object.
      for (const [id, callers] of batch) for (const c of callers) c.resolve(shape(rows.get(id) ?? []))
    } catch (err) {
      for (const callers of batch.values()) for (const c of callers) c.reject(err)
    }
  }

  return (id) =>
    new Promise<Out>((resolve, reject) => {
      if (!waiting) {
        const batch = (waiting = new Map())
        setImmediate(() => {
          waiting = null
          void flush(batch)
        })
      }
      waiting.set(id, [...(waiting.get(id) ?? []), { resolve, reject }])
    })
}
