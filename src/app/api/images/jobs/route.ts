import { requireUser } from '@/infrastructure/auth';
import { db } from '@/infrastructure/db';
import { fail } from '@/lib/http';
export async function GET() {
  try {
    const user = await requireUser(true);
    const rows = await db.imageJob.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, status: true },
    });
    return Response.json(Object.fromEntries(rows.map((j) => [j.id, j.status])), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (e) {
    return fail(e);
  }
}
