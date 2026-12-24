import { requireUser } from '@/infrastructure/auth';
import { readReviewPhoto, saveReview } from '@/infrastructure/catalog-review';
import { fail, originGuard } from '@/lib/http';

export async function GET(request: Request) {
  try {
    await requireUser(true);
    const params = new URL(request.url).searchParams;
    const { bytes, mime } = await readReviewPhoto(
      params.get('batch') ?? '',
      params.get('file') ?? '',
    );
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    originGuard(request);
    const admin = await requireUser(true);
    await saveReview(await request.json(), admin.id);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
