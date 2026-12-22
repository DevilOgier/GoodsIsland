import { z } from 'zod';
import { requireUser } from '@/infrastructure/auth';
import { db } from '@/infrastructure/db';
import { ensure } from '@/domain/errors';
import { originGuard, fail } from '@/lib/http';
export async function POST(request: Request) {
  try {
    originGuard(request);
    const user = await requireUser();
    const { ids, userId } = z
      .object({ userId: z.uuid(), ids: z.array(z.uuid()).min(1).max(500) })
      .parse(await request.json());
    ensure(userId === user.id, '账号已切换，请刷新页面', 403);
    const productId = { in: ids };
    const [products, inventory, listings, wanted] = await Promise.all([
      db.product.findMany({
        where: { id: productId },
        select: {
          id: true,
          selectedSource: true,
          originalId: true,
          enhancedId: true,
          thumbnailId: true,
          thumbnail: { select: { sourceId: true } },
        },
      }),
      db.inventory.findMany({
        where: { userId, productId },
        select: { productId: true, currentQuantity: true },
      }),
      db.saleListing.findMany({
        where: { inventory: { userId, productId }, status: 'ACTIVE' },
        select: {
          id: true,
          status: true,
          remainingQuantity: true,
          inventory: { select: { productId: true } },
        },
      }),
      db.wanted.findMany({
        where: { userId, productId },
        orderBy: { createdAt: 'asc' },
        select: { productId: true, wantedQuantity: true, fulfilledQuantity: true },
      }),
    ]);
    return Response.json(
      { products, inventory, listings, wanted },
      { headers: { 'Cache-Control': 'private,no-store' } },
    );
  } catch (e) {
    return fail(e);
  }
}
