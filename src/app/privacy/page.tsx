import type { Metadata } from 'next'
import { Logo } from '@/components/logo'
import { APP_CONFIG } from '@/app-config'

export const metadata: Metadata = { title: `Privacy · ${APP_CONFIG.name}` }

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'What we keep',
    body: [
      'Your name and email address, so we know who you are when you sign in.',
      'Your study work: topics you finish, tasks, exam answers and marks, and files you upload for your teacher.',
      'If you turn on notifications: a code for your phone or browser, so reminders can reach it.',
    ],
  },
  {
    title: 'Signing in with Google',
    body: [
      'When you choose Continue with Google, Google tells us your name, email address and profile picture. We use them only to sign you in and show your name. We do not read your Gmail, contacts, Drive or anything else in your Google account.',
    ],
  },
  {
    title: 'Why we use it',
    body: [
      'To run your classes, notes, tasks and mock exams, to show your teachers how you are doing, and to send you reminders you have switched on.',
      'We do not sell your information and we do not show adverts.',
    ],
  },
  {
    title: 'Who helps us run the app',
    body: [
      'Sign-in is handled by Clerk. The app runs on Railway, the database is on Neon, uploaded files are on Microsoft Azure, and some study features use Azure OpenAI. These services handle your information only to run JK Direct for us.',
    ],
  },
  {
    title: 'Who can see it',
    body: [
      'You, and the JK Direct teachers and administrators who look after your batch. Nobody else.',
    ],
  },
  {
    title: 'Your choices',
    body: [
      'You can turn notifications off at any time from the App & notifications page.',
      'To see, correct or delete your information, ask your JK Direct teacher or coordinator and they will sort it out.',
    ],
  },
]

/** Public page: Google asks for a privacy link before sign-in can be used by everyone. */
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
      <Logo withWordmark />
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <p className="text-muted-foreground">
        {APP_CONFIG.name} is the learning app of JK Direct PSC Coaching, Perumbavoor. This page says what the app
        keeps about you and why.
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
