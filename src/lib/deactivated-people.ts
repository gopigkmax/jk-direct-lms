import { prisma } from '@/lib/db'

/**
 * Ids of people an admin has deactivated (test accounts, people who left).
 * Marks, leaderboards and class-wide stats leave them out; their own rows stay
 * in the database, so reactivating someone brings everything back.
 */
export async function deactivatedPersonIds(): Promise<string[]> {
  const rows = await prisma.appUser.findMany({ where: { status: 'deactivated' }, select: { id: true } })
  return rows.map((r) => r.id)
}
