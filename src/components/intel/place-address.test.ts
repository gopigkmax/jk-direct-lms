import { describe, expect, it } from 'vitest'
import { placeAddress } from './agent-notes'

describe('where a place lives', () => {
  it('a page: its path, never the drawer or note that happened to be open', () => {
    expect(placeAddress('/influencers?creator=c_patymakeup&mb_note=12')).toBe('/influencers')
    expect(placeAddress('/competitors')).toBe('/competitors')
  })
  it("a record: a pattern with the record's id, whether in the query or the path", () => {
    expect(placeAddress('/influencers?creator=c_janamr_farma&mb_note=3', 'c_janamr_farma')).toBe('/influencers?creator={id}')
    expect(placeAddress('/records/rec%2042/edit', 'rec 42')).toBe('/records/{id}/edit')
    expect(placeAddress('/influencers?video=v_a-001&tab=ads', 'v_a-001')).toBe('/influencers?video={id}&tab=ads')
  })
})
