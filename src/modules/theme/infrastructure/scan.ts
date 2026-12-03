import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { buildDarkCss, colourClassesIn, oklchToHex } from '../domain/dark-palette.ts'

/** Tailwind's colour names (red-600 …) as hex, read from the installed Tailwind. */
async function tailwindColours(root: string): Promise<Record<string, string>> {
  const theme = await readFile(path.join(root, 'node_modules/tailwindcss/theme.css'), 'utf8')
  const out: Record<string, string> = {}
  for (const m of theme.matchAll(/--color-([a-z]+-\d+):\s*(oklch\([^)]*\))/g)) out[m[1]] = oklchToHex(m[2])
  return out
}

async function sourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map((e) => {
      const p = path.join(dir, e.name)
      // src/generated is Prisma's; src/modules/theme describes colour classes in its comments.
      if (e.isDirectory()) return e.name === 'generated' || p.endsWith(path.join('modules', 'theme')) ? [] : sourceFiles(p)
      return /\.(tsx?|jsx?)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : []
    }),
  )
  return nested.flat()
}

/** The generated dark stylesheet for the project at `root`, from every colour class in src/. */
export async function darkThemeSource(root: string) {
  const [named, files] = await Promise.all([tailwindColours(root), sourceFiles(path.join(root, 'src'))])
  const classes = (await Promise.all(files.map((f) => readFile(f, 'utf8')))).flatMap(colourClassesIn)
  return buildDarkCss(classes, named)
}
