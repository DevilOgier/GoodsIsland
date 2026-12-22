import { sourceAsset, previewAsset } from '@/domain/poster-prefill';
import type { Snapshot } from '@/components/types';
import type { PosterItemData, PosterData } from './types';

export const MAX_SELECTION = 200;
export function previewUrl(item: PosterItemData) {
  if (!item.exportAssetId) return undefined;
  return item.previewAssetId && item.previewAssetId !== item.exportAssetId
    ? '/api/images/' + item.previewAssetId
    : '/api/images/' + item.exportAssetId + '?posterSize=256';
}
export function tradePages(data: PosterData) {
  const sheet = data.config?.layout === 'sheet';
  // Keep the decoded canvas under 16 megapixels per page on mobile.
  const capacity = sheet ? 34 : 12;
  const count = Math.max(1, Math.ceil(data.items.length / capacity));
  const pages: PosterData[] = [];
  for (let i = 0; i < count; i++) {
    const first = Math.round((i * data.items.length) / count),
      end = Math.round(((i + 1) * data.items.length) / count);
    pages.push({
      ...data,
      items: data.items.slice(first, end),
      offset: first,
      page: i + 1,
      pageCount: count,
    });
  }
  return pages;
}
export function validateTrade(
  data: PosterData,
  live: Pick<Snapshot, 'products' | 'inventory' | 'listings'>,
  historical = false,
) {
  if (!data.items.length) throw Error('请先选择谷子');
  if (!data.title.trim()) throw Error('请填写标题');
  const products = new Map(live.products.map((p) => [p.id, p]));
  const stock = new Map(live.inventory.map((i) => [i.productId, i.currentQuantity]));
  const listings = new Map(live.listings.map((l) => [l.id, l]));
  for (const i of data.items) {
    const p = products.get(i.productId);
    if (!p || !i.exportAssetId) throw Error(i.name + ' 缺少原图，请补图或移除这一款');
    if (!historical && i.exportAssetId !== sourceAsset(p))
      throw Error(i.name + ' 的图片已更新，请同步最新资料');
    if (data.type === 'SALE' && !historical) {
      if (i.quantity > (stock.get(i.productId) ?? 0))
        throw Error(i.name + ' 的出物数量超过在手库存');
      if (i.listingId) {
        const l = listings.get(i.listingId);
        if (
          !l ||
          l.status !== 'ACTIVE' ||
          l.inventory.productId !== i.productId ||
          i.quantity > l.remainingQuantity
        )
          throw Error(i.name + ' 的挂出余量已变化，请同步最新资料');
      }
    }
  }
}
export function refreshItems(
  items: PosterItemData[],
  type: PosterData['type'],
  live: Pick<Snapshot, 'products' | 'inventory' | 'listings' | 'wanted'>,
) {
  const products = new Map(live.products.map((p) => [p.id, p]));
  const stock = new Map(live.inventory.map((i) => [i.productId, i.currentQuantity]));
  const wanted = new Map(live.wanted.map((w) => [w.productId, w]));
  const listed = new Map(
    live.listings.filter((l) => l.status === 'ACTIVE').map((l) => [l.inventory.productId, l]),
  );
  return items.flatMap((i) => {
    const p = products.get(i.productId);
    if (!p) return [];
    const w = wanted.get(p.id),
      l = listed.get(p.id);
    const qty =
      type === 'SALE'
        ? Math.min(stock.get(p.id) ?? 0, l?.remainingQuantity ?? (i.listingId ? 0 : i.quantity))
        : w
          ? w.wantedQuantity - w.fulfilledQuantity
          : i.quantity;
    if (qty < 1) return [];
    return [
      {
        ...i,
        quantity: qty,
        listingId: type === 'SALE' ? l?.id : undefined,
        exportAssetId: sourceAsset(p),
        previewAssetId: previewAsset(p),
      },
    ];
  });
}
