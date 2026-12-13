import { describe, expect, it } from 'vitest'
import { approvedMl, completeMl, fingerprint, translationProblems } from './bilingual'

const en = { text: 'Vaikom Satyagraha began in 1924. Who led it?', options: ['T. K. Madhavan', 'K. Kelappan', '1925', '1924'] }
const ml = { textMl: '1924-ൽ വൈക്കം സത്യാഗ്രഹം ആരംഭിച്ചു. ആരാണ് നയിച്ചത്?', optionsMl: ['ടി. കെ. മാധവൻ', 'കെ. കേളപ്പൻ', '1925', '1924'] }

describe('Malayalam approval', () => {
  it('shows students only an approved, complete version', () => {
    expect(approvedMl({ ...en, ...ml })).toBeNull()
    expect(approvedMl({ ...en, ...ml, mlApprovedFor: fingerprint(en) })?.options).toEqual(ml.optionsMl)
    expect(approvedMl({ ...en, ...ml, optionsMl: ml.optionsMl.slice(1), mlApprovedFor: fingerprint(en) })).toBeNull()
  })

  it('drops the approval when the English changes', () => {
    const approved = { ...en, ...ml, mlApprovedFor: fingerprint(en) }
    expect(approvedMl({ ...approved, text: `${en.text} (edited)` })).toBeNull()
    expect(approvedMl({ ...approved, options: [...en.options].reverse() })).toBeNull()
  })
})

describe('translation check', () => {
  it('passes a translation that keeps every number', () => {
    expect(translationProblems(en, completeMl(en, ml)!)).toEqual([])
  })

  it('flags a changed number and a collapsed option', () => {
    const bad = completeMl(en, { textMl: ml.textMl.replace('1924', '1942'), optionsMl: ['ടി. കെ. മാധവൻ', 'ടി. കെ. മാധവൻ', '1925', '1924'] })!
    expect(translationProblems(en, bad)).toEqual(['numbers differ in the question', 'two Malayalam options are the same'])
  })
})
