import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { APP_CONFIG } from '@/app-config'

// The root is only a doorway: signed-in people go straight into the app, everyone
// else to sign-in. (The template's starter/status landing page used to live here.)
export const dynamic = 'force-dynamic'

export default async function Home() {
  const { userId } = await auth()
  redirect(userId ? APP_CONFIG.startUrl : '/sign-in')
}
