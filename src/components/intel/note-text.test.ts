import { describe, expect, it } from 'vitest'
import { isAppPath, notePreview } from './note-text'

describe('notePreview', () => {
  it('keeps plain text as it is', () => {
    expect(notePreview('Orders rose 71% over seven weeks.')).toBe('Orders rose 71% over seven weeks.')
  })

  it('drops Markdown marks, list markers and table rows', () => {
    const body = '**ROAS rose to 3.3×** from 2.8×.\n\n| Week | ROAS |\n|---|---|\n| 26 Oct | 3.3 |\n\n- Spend fell [to €3,890](/ads?from=2026-10-26)\n1. Keep _the_ budget'
    expect(notePreview(body)).toBe('ROAS rose to 3.3× from 2.8×. Spend fell to €3,890 Keep the budget')
  })

  it('handles an empty body', () => {
    expect(notePreview('')).toBe('')
    expect(notePreview(null)).toBe('')
  })

  it('leaves handles with underscores alone', () => {
    expect(notePreview('On @janamr_farma and @patriciabendito_myfaceyoga')).toBe('On @janamr_farma and @patriciabendito_myfaceyoga')
  })
})

describe('isAppPath', () => {
  it('accepts only paths inside the app', () => {
    expect(isAppPath('/influencers?creator=jana')).toBe(true)
    expect(isAppPath('https://evil.example')).toBe(false)
    expect(isAppPath('//evil.example')).toBe(false)
    expect(isAppPath('javascript:alert(1)')).toBe(false)
    expect(isAppPath(undefined)).toBe(false)
  })
})
