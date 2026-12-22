import {
  acquireCatalogLease,
  queuedCatalogs,
  catalogChangedAt,
  readCatalogRecord,
  catalogCycle,
  type CatalogResult,
} from '../infrastructure/catalog-export-store';
import {
  enqueueDefaultCatalogs,
  generateCatalog,
  catalogNeedsRefresh,
} from '../domain/catalog-export-service';
let cycle = '',
  lastChange = 0;
console.log('图鉴长图 worker 已启动；每天北京时间 03:00 检查更新');
while (true) {
  const release = await acquireCatalogLease();
  if (release)
    try {
      const next = catalogCycle();
      const changed = await catalogChangedAt();
      if (changed > Date.now() - 6500) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      if (next !== cycle || changed !== lastChange) {
        await enqueueDefaultCatalogs();
        cycle = next;
        lastChange = changed;
      }
      for (const key of await queuedCatalogs()) {
        const state = await readCatalogRecord<CatalogResult>(key, 'result');
        if (catalogNeedsRefresh(state, new Date(), changed)) await generateCatalog(key);
      }
    } catch (error) {
      console.error('catalog-worker:', error instanceof Error ? error.message : error);
    } finally {
      await release();
    }
  await new Promise((resolve) => setTimeout(resolve, 5000));
}
