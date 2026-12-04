/**
 * Writes src/app/dark-theme.css: the dark-mode twin of every colour class used in src/.
 *
 * Run:  npm run gen:dark-theme   (after adding or changing a colour class; a test fails until you do)
 *
 * The rules for what each colour becomes live in src/modules/theme/domain/dark-palette.ts.
 */
import { writeFile } from 'node:fs/promises'
import { darkThemeSource } from '../src/modules/theme/infrastructure/scan.ts'

const { css, unknown } = await darkThemeSource(process.cwd())
await writeFile('src/app/dark-theme.css', css)
console.log(`Wrote src/app/dark-theme.css (${css.split('\n').length} lines).`)
if (unknown.length) console.warn(`No dark rule for these (unknown variant) — add the variant to dark-palette.ts:\n  ${unknown.join('\n  ')}`)
