import { Lock } from 'lucide-react'

/** Shown in place of a page the person's role doesn't include. */
export function NotInYourRole({ what }: { what: string }) {
  return (
    <div className="sticker tape mx-auto mt-10 max-w-md p-8 text-center">
      <Lock className="mx-auto size-7 text-[#14153b]" aria-hidden />
      <h1 className="mt-3 text-xl font-bold tracking-tight">Not in your role</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Your role doesn&apos;t include {what}. Ask the director if you need it.
      </p>
    </div>
  )
}
