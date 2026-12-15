/**
 * The daily quiz: when a student reaches the quick check, TWENTY random questions from the day's bank appear. Pure.
 */

export const QUIZ_SIZE = 20

/** Fisher–Yates, with the random source injectable so it can be tested. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Up to `size` random questions, in a random order. A smaller bank just gives every question. */
export function pickQuiz<T>(bank: readonly T[], size: number = QUIZ_SIZE, random: () => number = Math.random): T[] {
  return shuffle(bank, random).slice(0, size)
}

/** How many questions the quiz will have for a bank of this size. */
export function quizSizeFor(bankSize: number, size: number = QUIZ_SIZE): number {
  return Math.min(Math.max(0, bankSize), size)
}

/**
 * The questions a quiz is drawn from. The quick check is multiple choice: once a day has any MCQs, only those are
 * asked. A day still holding only the old fill-in-the-blank questions keeps using them until it is read again.
 */
export function quizPool<T extends { answer: string | null }>(bank: readonly T[]): T[] {
  const choices = bank.filter((q) => q.answer === null)
  return choices.length > 0 ? choices : [...bank]
}
