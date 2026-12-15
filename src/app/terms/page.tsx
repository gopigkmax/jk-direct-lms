import type { Metadata } from 'next'
import Link from 'next/link'
import { Logo } from '@/components/logo'
import { APP_CONFIG } from '@/app-config'

export const metadata: Metadata = { title: `Terms · ${APP_CONFIG.name}` }

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'Who can use the app',
    body: [
      'JK Direct is for students and staff of JK Direct PSC Coaching, Perumbavoor. You can sign in only if the coaching centre has added your email.',
      'Keep your sign-in to yourself. Please do not share your account with anyone else.',
    ],
  },
  {
    title: 'How to use it',
    body: [
      'Use the app to study. Please do not try to break it, copy its content in bulk, or share notes, questions or exam papers outside the centre.',
      'Do your exams and tasks on your own. If we find cheating, the centre may take action as it does in class.',
    ],
  },
  {
    title: 'What you upload',
    body: [
      'Only upload your own work or things you are allowed to share. Do not upload anything unlawful or harmful.',
      'Your teachers can see what you upload for them.',
    ],
  },
  {
    title: 'Study material',
    body: [
      'Notes, questions and exams belong to JK Direct or the sources it credits. They are for your own study.',
      'Some practice questions and notes are prepared with the help of AI and checked by teachers. We work hard to keep them right, but please tell your teacher if you spot a mistake.',
    ],
  },
  {
    title: 'No guarantees',
    body: [
      'The app is there to help you prepare. We cannot promise any exam result, rank or job.',
      'We try to keep the app running all the time, but it may sometimes be down for fixes. The app is provided as it is.',
    ],
  },
  {
    title: 'Changes and ending access',
    body: [
      'We may update the app and these terms. Using the app after a change means you accept it.',
      'The centre can remove access for someone who breaks these terms or who has left the course.',
    ],
  },
]

/** Public page: linked from the sign-in screen. */
export default function TermsPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
      <Logo withWordmark />
      <h1 className="text-2xl font-semibold">Terms of use</h1>
      <p className="text-muted-foreground">
        By signing in to {APP_CONFIG.name} you agree to these simple terms. Your information is covered in the{' '}
        <Link href="/privacy" className="underline">
          privacy page
        </Link>
        .
      </p>
      {SECTIONS.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{s.title}</h2>
          {s.body.map((line) => (
            <p key={line} className="text-sm leading-relaxed text-muted-foreground">
              {line}
            </p>
          ))}
        </section>
      ))}
    </main>
  )
}
