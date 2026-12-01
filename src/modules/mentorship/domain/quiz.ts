/**
 * The daily quiz: when a student presses Save, FIVE random questions from the day's bank appear. Pure.
 */

export const QUIZ_SIZE = 5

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
