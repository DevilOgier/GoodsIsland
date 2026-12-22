'use client';
import { useRouter } from 'next/navigation';
export function SelectionLink({
  source,
  ids,
}: {
  source: 'wanted' | 'listings' | 'catalog' | 'inventory';
  ids: string[];
}) {
  const router = useRouter();
  const sale = source === 'listings' || source === 'inventory';
  return (
    <button
      type="button"
      disabled={!ids.length}
      className="primary gallery-poster-link"
      onClick={() => {
        // Use a per-tab reference for large selections rather than putting thousands of IDs into the URL.
        const key = 'selection-' + Date.now();
        try {
          sessionStorage.setItem(key, ids.join(','));
          router.push('/posters?source=' + source + '&selection=' + key);
        } catch {
          router.push('/posters?source=' + source + '&id=' + ids.join(','));
        }
      }}
    >
      制作{sale ? '出' : '收'}物图 · {ids.length} 款
    </button>
  );
}
