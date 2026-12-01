import { describe, expect, it } from 'vitest'
import { RECHECK_AFTER_MS, SOURCES, draftsFromTriage, draftsWithoutAi, isDue, parseRss, triagePrompt, type NewsSourceDef } from './gather'
import { CATEGORIES } from './updates'

// Shapes copied from the real feeds: Kerala PSC escapes its HTML once inside
// <description>; The Hindu wraps everything in CDATA.
const PSC_XML = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>Kerala Public Service Commission</title>
<item>
  <title>LABORATORY TECHNICIAN GR-II - Health Services </title>
  <link>http://www.keralapsc.gov.in/laboratory-technician#top</link>
  <description>&lt;span&gt;Shortlist published&lt;/span&gt; &amp;amp; more</description>
  <pubDate>Mon, 20 Aug 2018 12:38:43 +0000</pubDate>
</item>
<item><title></title><link>http://www.keralapsc.gov.in/empty</link></item>
<item><title>No link here</title></item>
<item><title>Bad link</title><link>javascript:alert(1)</link></item>
<item><title>Duplicate</title><link>http://www.keralapsc.gov.in/laboratory-technician</link></item>
</channel></rss>`

const HINDU_XML = `<rss><channel><title>The Hindu</title>
<item><title><![CDATA[ISRO’s PSLV-C62 places EOS-N1 in orbit]]></title><description><![CDATA[The launch from <b>Sriharikota</b> was the first of the year]]></description><link><![CDATA[https://www.thehindu.com/sci-tech/science/pslv/article1.ece]]></link><pubDate><![CDATA[Fri, 27 Nov 2026 16:20:16 +0530]]></pubDate></item>
<item><title><![CDATA[Film review: a middling thriller]]></title><link><![CDATA[https://www.thehindu.com/entertainment/article2.ece]]></link><pubDate>not a date</pubDate></item>
</channel></rss>`

// No PSC feed is live right now; a stand-in keeps the PSC path tested for when one is added.
const psc: NewsSourceDef = { id: 'psc-test', name: 'Kerala PSC', kind: 'psc', url: 'https://example.com/psc.xml', fallbackCategory: 'General' }
const sci = SOURCES.find((s) => s.id === 'hindu-scitech')!

describe('parseRss', () => {
  it('reads escaped-HTML feeds: decodes, strips tags, drops the #fragment', () => {
    const items = parseRss(PSC_XML)
    expect(items).toHaveLength(1)
    expect(items[0]).toEqual({
      title: 'LABORATORY TECHNICIAN GR-II - Health Services',
      link: 'http://www.keralapsc.gov.in/laboratory-technician',
      description: 'Shortlist published & more',
      publishedAt: new Date('2018-08-20T12:38:43Z'),
    })
  })

  it('reads CDATA feeds and tolerates a bad date', () => {
    const items = parseRss(HINDU_XML)
    expect(items.map((i) => i.title)).toEqual(['ISRO’s PSLV-C62 places EOS-N1 in orbit', 'Film review: a middling thriller'])
    expect(items[0].description).toBe('The launch from Sriharikota was the first of the year')
    expect(items[0].publishedAt?.toISOString()).toBe('2026-11-27T10:50:16.000Z')
    expect(items[1].publishedAt).toBeNull()
  })

  it('skips items with no title, no link or a non-web link, and repeats', () => {
    expect(parseRss(PSC_XML).map((i) => i.link)).toEqual(['http://www.keralapsc.gov.in/laboratory-technician'])
  })

  it('returns nothing for garbage instead of throwing', () => {
    expect(parseRss('<html>not a feed</html>')).toEqual([])
    expect(parseRss('')).toEqual([])
  })
})

describe('isDue', () => {
  const now = new Date('2026-11-27T10:00:00Z')
  it('is due when never checked or checked long enough ago', () => {
    expect(isDue(null, now)).toBe(true)
    expect(isDue(new Date(now.getTime() - RECHECK_AFTER_MS), now)).toBe(true)
    expect(isDue(new Date(now.getTime() - RECHECK_AFTER_MS + 1000), now)).toBe(false)
  })
})

describe('drafts', () => {
  const items = parseRss(HINDU_XML)

  it('keeps only stories the AI kept, by number, once each', () => {
    const drafts = draftsFromTriage(sci, items, {
      stories: [
        { n: 1, keep: true, category: 'Science', title: '  PSLV-C62 puts EOS-N1 into orbit ', summary: 'First launch of 2026 from Sriharikota.' },
        { n: 1, keep: true, category: 'Science', title: 'again', summary: null },
        { n: 2, keep: false, category: 'Kerala', title: 'Film', summary: null },
        { n: 9, keep: true, category: 'Science', title: 'Not in the list', summary: null },
      ],
    })
    expect(drafts).toEqual([
      { kind: 'affairs', category: 'Science', title: 'PSLV-C62 puts EOS-N1 into orbit', summary: 'First launch of 2026 from Sriharikota.', link: items[0].link, source: 'The Hindu · Sci-Tech' },
    ])
  })

  it('falls back to the source category when the AI names an unknown one, and clips long text', () => {
    const [d] = draftsFromTriage(sci, items, { stories: [{ n: 1, keep: true, category: 'Space', title: 'x'.repeat(300), summary: '' }] })
    expect(d.category).toBe('Science')
    expect(d.title).toHaveLength(200)
    expect(d.title.endsWith('…')).toBe(true)
    expect(d.summary).toBeNull()
  })

  it('without AI, offers every story under the source category with no summary', () => {
    const drafts = draftsWithoutAi(psc, parseRss(PSC_XML))
    expect(drafts).toEqual([{ kind: 'psc', category: 'General', title: 'LABORATORY TECHNICIAN GR-II - Health Services', summary: null, link: 'http://www.keralapsc.gov.in/laboratory-technician', source: 'Kerala PSC' }])
  })
})

describe('SOURCES', () => {
  it('have unique ids and a fallback category that exists for their kind', () => {
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length)
    for (const s of SOURCES) expect(CATEGORIES[s.kind]).toContain(s.fallbackCategory)
  })
})

describe('triagePrompt', () => {
  it('numbers the stories and names the allowed categories', () => {
    const { system, user } = triagePrompt('psc', 'Kerala PSC', parseRss(PSC_XML))
    expect(system).toContain(CATEGORIES.psc.join(', '))
    expect(system).toContain('Malayalam')
    expect(user).toContain('1. LABORATORY TECHNICIAN GR-II - Health Services\n   Shortlist published & more')
  })
})
