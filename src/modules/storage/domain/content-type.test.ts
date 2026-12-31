import { describe, expect, it } from 'vitest'
import { contentTypeOf, isAllowedContentType } from './content-type'

describe('the type of a picked file', () => {
  it('goes by the name, as browsers often send a wrong type or none', () => {
    expect(contentTypeOf({ name: 'questions.csv', type: 'application/vnd.ms-excel' })).toBe('text/csv')
    expect(contentTypeOf({ name: 'IMG_0012.HEIC', type: '' })).toBe('image/heic')
    expect(contentTypeOf({ name: 'Paper.DOCX', type: 'application/octet-stream' })).toContain('wordprocessingml')
    expect(contentTypeOf({ name: 'SCAN.PDF', type: '' })).toBe('application/pdf')
  })
  it('keeps the sent type when the name says nothing', () => {
    expect(contentTypeOf({ name: 'photo', type: 'image/PNG; q=1' })).toBe('image/png')
    expect(contentTypeOf({ name: 'x.constructor', type: '' })).toBe('')
  })
  it('is one the app accepts, for every photo and paper type offered', () => {
    for (const name of ['a.pdf', 'a.jpg', 'a.jpeg', 'a.png', 'a.webp', 'a.heic', 'a.heif', 'a.avif', 'a.gif', 'a.tif', 'a.tiff', 'a.bmp', 'a.docx', 'a.xlsx', 'a.csv', 'a.txt']) expect(isAllowedContentType(contentTypeOf({ name, type: '' })), name).toBe(true)
  })
})
