import { cookies } from 'next/headers';
import { db as prisma } from '@/lib/db';
import { normalizeUsername } from '@/utils/auth';

/**
 * Verifies whether the current request belongs to an authenticated ADMIN user.
 * Reads `ERP_USERNAME` from Next.js cookies and looks up the user in Prisma.
 *
 * @returns {Promise<import('@prisma/client').User | null>} Admin user record or null if unauthorized.
 */
export async function checkAdmin() {
  const cookieStore = await cookies();
  const username = normalizeUsername(cookieStore.get('ERP_USERNAME')?.value);

  if (!username) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { registerNum: username },
  });

  if (!user || user.role !== 'ADMIN') {
    return null;
  }

  return user;
}
