import { requireUser } from '@/infrastructure/auth';
import { catalogInbox } from '@/infrastructure/catalog-inbox';
import { fail } from '@/lib/http';

export async function GET(request: Request) {
  try {
    await requireUser(true);
    const data = await catalogInbox(new URL(request.url).searchParams.get('key'));
    return Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return fail(error);
  }
}
