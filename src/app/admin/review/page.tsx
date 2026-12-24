import { redirect } from 'next/navigation';
import Link from 'next/link';
import { currentUser } from '@/infrastructure/auth';
import { matchedPairs, readReviewIndex, readProgress } from '@/infrastructure/catalog-review';
import CatalogReview from '@/components/admin/catalog-review';

export const dynamic = 'force-dynamic';
export const metadata = { title: '图鉴核对清单 · 谷屿', robots: { index: false, follow: false } };

export default async function Page() {
  const user = await currentUser();
  if (!user) redirect('/login?next=/admin/review');
  if (user.role !== 'ADMIN') redirect('/');
  const index = await readReviewIndex();
  if (!index?.rows.length)
    return (
      <main className="page-intro">
        <h1>暂无核对清单</h1>
        <Link href="/admin">返回图鉴管理</Link>
      </main>
    );
  return (
    <CatalogReview
      key={index.batch + user.id}
      index={index}
      matched={await matchedPairs(index.rows.flatMap((r) => (r.catalogId ? [r.catalogId] : [])))}
      initial={await readProgress(index, user.id)}
    />
  );
}
