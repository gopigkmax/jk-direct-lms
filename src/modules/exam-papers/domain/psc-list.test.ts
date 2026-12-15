import { describe, expect, it } from 'vitest'
import { examNameOfPost, pairPapers, parsePscList } from './psc-list'

const row = (post: string, details: string, kind: string, q: string[], k: string[]) =>
  `<tr><td>${post}</td><td>${details}</td><td>${kind}</td><td>${q.map((u) => `<a href="${u}">Questions</a>`).join(' , ')}</td><td>${k.map((u) => `<a href="${u}">Download</a>`).join(' , ')}</td><td>13-10-2026</td></tr>`
const table = (...rows: string[]) => `<table><tr><th>Post</th></tr>${rows.join('')}</table>`

const vfa = 'VILLAGE FIELD ASSISTANT (TVM,PTA) - REVENUE DEPT'
const papers = parsePscList(
  table(
    row(vfa, 'Question Paper Code: 85/26 Question Paper Medium : M/T/K Date Of Test :19/09/2026', 'Provisional Answer Key', ['/f/85-26-M%20%28A%29_0.pdf', '/f/85-26-T%20%28A%29.pdf', '/f/85-26-K%20%28Set%20A%29.pdf'], ['/f/prov.pdf']),
    row('JUNIOR LAB ASSISTANT - Medical Education', 'Question Paper Code: 090-26 Question Paper Medium :English Date Of Test:03-Oct-2026', 'Provisional Answer Key', ['/f/090-2026-A.pdf'], ['/f/prov2.pdf']),
  ),
)
const finals = parsePscList(
  table(
    row(vfa, 'Question Paper Code : 85-26 T Date Of Test : 19-Sep-2026', 'Final Answer Key', [], ['/f/final_tamil.pdf']),
    row(vfa, 'Question Paper Code : 85-26 M Date Of Test : 19-Sep-2026', 'Final Answer Key', [], ['/f/final_mal.pdf']),
    row('JUNIOR LAB ASSISTANT ( Medical Education Service )', 'Question Paper Code : 090-26 Date Of Test : 03-Oct-2026', 'Final Answer Key', [], ['/f/Jr.%20Final%20Key.pdf']),
    row('Electricity Worker', 'Question Paper Code : 089/26 Date Of Test : 01-Oct-2026', 'Final Answer Key', [], ['/f/no-paper.pdf']),
  ),
)

describe('the PSC list', () => {
  it('pairs each final key with its question paper, in English and Malayalam only', () => {
    expect(pairPapers(finals, papers)).toEqual([
      { pscCode: '85/26-M', examName: 'Village Field Assistant', year: 2026, title: 'Village Field Assistant 2026 (85/26-M)', questionUrl: '/f/85-26-M%20%28A%29_0.pdf', keyUrl: '/f/final_mal.pdf' },
      { pscCode: '90/26', examName: 'Junior Lab Assistant', year: 2026, title: 'Junior Lab Assistant 2026 (90/26)', questionUrl: '/f/090-2026-A.pdf', keyUrl: '/f/Jr.%20Final%20Key.pdf' },
    ])
  })
  it('names the exam after the post', () => {
    expect(examNameOfPost('SUPERINTENDENT OF SURVEY AND LAND RECORDS- DIRECT RECRUITMENT')).toBe('Superintendent Of Survey And Land Records')
    expect(examNameOfPost('DRAFTSMAN GR.II (Kerala Water Authority)')).toBe('Draftsman Gr.II')
    expect(examNameOfPost('SUB-ENGINEER (Electrical)')).toBe('Sub-engineer')
    expect(examNameOfPost('JUNIOR ASSISTANT/ LD CLERK - Various')).toBe('Junior Assistant')
    expect(examNameOfPost('Assistant - Kerala Administrative Tribunal')).toBe('Assistant')
  })
})
