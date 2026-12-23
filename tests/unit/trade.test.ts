import { renderCatalogSheet } from '../../src/catalog/export';
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPoster, ratios, posterTemplates, type PosterData } from '../../src/poster/renderer';
import { previewUrl, tradePages, validateTrade, refreshItems } from '../../src/poster/trade';
import { posterPrefill } from '../../src/domain/poster-prefill';
import { batchSchema, publishSchema, sortCandidates } from '../../src/domain/catalog-batch';
import type { Snapshot } from '../../src/components/types';

const data = (n: number, layout: 'cards' | 'sheet'): PosterData => ({
  version: 3,
  title: '收 & 出',
  ratio: '1:1',
  type: 'WANTED',
  template: 'polaroid',
  config: { layout },
  items: Array.from({ length: n }, (_, i) => ({
    productId: String(i),
    name: '角色 · 纪念徽章 · ' + i + ' 闪',
    quantity: i + 1,
    price: i ? '25.50' : '',
    note: '原袋 & <见图>',
    exportAssetId: 'abc',
  })),
});
test('交易图四种风格保留全部编号、数量、转义文本和价格，不会漏掉最后一页', () => {
  for (const t of posterTemplates)
    for (const ratio of Object.keys(ratios))
      for (const count of [1, 2, 4, 5, 8, 12, 13, 33]) {
        const d = { ...data(count, 'cards'), ratio, template: t.id };
        const pages = tradePages(d);
        assert.deepEqual(
          pages.flatMap((p) => p.items),
          d.items,
        );
        if (count === 13)
          assert.deepEqual(
            pages.map((p) => p.items.length),
            [7, 6],
          );
        for (const page of pages) {
          const svg = renderPoster(page);
          assert.doesNotMatch(svg, /NaN|Infinity|<见图>/);
          assert.equal(svg.match(/data-trade-item=/g)?.length, page.items.length);
          assert.equal(svg.match(/&lt;见图&gt;/g)?.length, page.items.length);
          for (const item of page.items) assert.ok(svg.includes('求 ' + item.quantity + '<'));
          if (page.items.length > 1) assert.ok(svg.includes('心理价 ¥25.50'));
        }
      }
});
test('33 款长图保留全部条件，限制画布总像素，连续编号可分张', () => {
  for (const t of posterTemplates) {
    const d = data(33, 'sheet');
    d.template = t.id;
    d.type = 'SALE';
    d.items[32].note = '条件'.repeat(38) + '尾注';
    assert.equal(tradePages(d).length, 1);
    const svg = renderPoster(d);
    assert.match(svg, /尾注/);
    assert.match(svg, /余 33/);
    assert.match(svg, /欢迎询价/);
    const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/)!;
    assert.ok(+h <= 15400 && +w * +h <= 14800000);
  }
  const many = tradePages(data(69, 'sheet'));
  assert.deepEqual(
    many.map((p) => p.offset),
    [0, 23, 46],
  );
});
test('按筛选顺序，仅出在手，可重检余量，私有笔记与成本隔离', () => {
  const live = {
    products: ['a', 'b', 'c'].map((id) => ({
      id,
      name: id,
      thumbnailId: 'thumb',
      originalId: 'orig',
      selectedSource: 'ENHANCED',
      enhancedId: 'enh',
    })),
    inventory: [
      { productId: 'a', currentQuantity: 3 },
      { productId: 'b', currentQuantity: 0 },
    ],
    listings: [
      {
        id: 'l',
        inventory: { productId: 'a' },
        remainingQuantity: 2,
        status: 'ACTIVE',
        unitPrice: '8',
        notes: '私密',
      },
    ],
    wanted: [],
  } as unknown as Snapshot;
  assert.deepEqual(
    posterPrefill(live, 'catalog', 'b,a,b').items.map((i) => i.productId),
    ['b', 'a'],
  );
  assert.equal(posterPrefill(live, 'wanted', '').items.length, 0);
  assert.equal(posterPrefill(live, 'inventory', 'b,a').items.length, 1);
  const row = posterPrefill(live, 'listings', 'l').items[0];
  assert.equal(row.note, '');
  assert.equal(previewUrl(row), '/api/images/thumb');
  assert.equal(row.exportAssetId, 'enh');
  const d = { ...data(1, 'cards'), type: 'SALE' as const, items: [row] };
  validateTrade(d, live);
  live.listings[0].remainingQuantity = 1;
  assert.throws(() => validateTrade(d, live), /挂出余量/);
  assert.equal(refreshItems([row], 'SALE', live)[0].quantity, 1);
  assert.equal(row.quantity, 2);
});
test('复核清单倒序，未填日期在末尾，不接受重复编号或没有原图、缺失日期的发布请求', () => {
  const raw = {
    id: 'a',
    series: '测试',
    appearanceKey: '闪',
    dateBasis: '官网',
    source: '',
    imageSource: '',
    releaseDate: '',
  };
  const rows = [
    raw,
    { ...raw, id: 'b', releaseDate: '2026-03-15' },
    { ...raw, id: 'c', releaseDate: '2026-04-01' },
  ];
  assert.deepEqual(
    rows.sort(sortCandidates).map((r) => r.id),
    ['c', 'b', 'a'],
  );
  assert.equal(batchSchema.safeParse({ character: '初华', rows: [raw, raw] }).success, false);
  assert.equal(publishSchema.safeParse({ ...raw, approved: true }).success, false);
});
test('长图优先保留完整款式与尺寸，日期单独一行', () => {
  const svg = renderCatalogSheet(
    [
      { name: '元祖主视图 · Vol.1 · 56mm', date: '2026-09-25' },
      { name: '很长很长的系列标题 · 正比闪 · 44×70mm' },
    ],
    '图鉴',
    1,
    1,
    true,
  );
  for (const value of ['Vol.1', '56mm', '2026-09-25', '正比闪', '44×70mm'])
    assert.ok(svg.includes('>' + value + '</text>'), value);
});
test('田园长图用一整幅格纹，花枝跟随实际行距，短图保留野餐巾', () => {
  const d = data(33, 'sheet');
  d.template = 'gingham';
  d.items[2].note = '多行说明'.repeat(8);
  for (const palette of ['sage', 'blue', 'pink', 'yellow']) {
    const svg = renderPoster({ ...d, config: { ...d.config, palette } });
    assert.equal(svg.match(/id="cloth"/g)?.length, 1);
    assert.equal(svg.match(/data-picnic="sprig"/g)?.length, 16);
    assert.match(svg, /url\(#linen-light\)/);
    assert.doesNotMatch(svg, /rotate\(-19 1330 960\)|NaN|undefined/);
  }
  const short = renderPoster({ ...data(2, 'cards'), template: 'gingham' });
  assert.doesNotMatch(short, /linen-light/);
  assert.match(short, /rotate\(-19 1330 960\)/);
});
