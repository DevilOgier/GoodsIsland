import type { Product, Snapshot } from '@/components/types';
import type { PosterItemData, PosterType } from '@/poster/types';

export function sourceAsset(product: Product) {
  return (
    (product.selectedSource === 'ENHANCED' && product.enhancedId) || product.originalId || undefined
  );
}

export function previewAsset(product: Product) {
  const selected = sourceAsset(product);
  return (
    (product.thumbnail && product.thumbnail.sourceId !== selected
      ? selected
      : product.thumbnailId) || selected
  );
}

export function makePosterItem(product: Product): PosterItemData {
  const asset = sourceAsset(product);
  const variant =
    product.appearanceKey && product.appearanceKey !== 'default' ? product.appearanceKey : '';
  return {
    productId: product.id,
    name: product.name,
    quantity: 1,
    price: '',
    note: '',
    caption: variant ? product.name + ' · ' + variant : product.name,
    exportAssetId: asset,
    previewAssetId: previewAsset(product),
  };
}

export function posterPrefill(data: Snapshot, source?: string, id?: string) {
  const type: PosterType = source === 'wanted' || source === 'catalog' ? 'WANTED' : 'SALE';
  const products = new Map(data.products.map((p) => [p.id, p]));
  const items: PosterItemData[] = [];
  const assets: Record<string, string> = {};
  const records = new Map<
    string,
    { productId: string; price: string; quantity: number; listingId?: string }
  >();
  if (source === 'wanted') {
    for (const w of data.wanted)
      if (['WANTED', 'PARTIAL'].includes(w.status))
        records.set(w.id, {
          productId: w.productId,
          quantity: w.wantedQuantity - w.fulfilledQuantity,
          price: w.targetPrice ?? '',
        });
  } else if (source === 'listings') {
    for (const l of data.listings)
      if (l.status === 'ACTIVE')
        records.set(l.id, {
          productId: l.inventory.productId,
          quantity: l.remainingQuantity,
          price: l.unitPrice,
          listingId: l.id,
        });
  } else if (source === 'catalog' || source === 'inventory') {
    const held = new Set(
      data.inventory.filter((i) => i.currentQuantity > 0).map((i) => i.productId),
    );
    for (const p of data.products)
      if (source === 'catalog' || held.has(p.id))
        records.set(p.id, { productId: p.id, quantity: 1, price: '' });
  }
  const seen = new Set<string>();
  for (const key of id === undefined ? records.keys() : id.split(',')) {
    const record = records.get(key);
    if (!record || record.quantity <= 0 || seen.has(record.productId)) continue;
    const product = products.get(record.productId);
    if (!product) continue;
    seen.add(record.productId);
    const item = { ...makePosterItem(product), ...record };
    items.push(item);
    if (item.exportAssetId) assets[product.id] = item.exportAssetId;
  }
  return { type, items, assets, title: type === 'WANTED' ? '收一些心动收藏' : '出一些心动收藏' };
}
