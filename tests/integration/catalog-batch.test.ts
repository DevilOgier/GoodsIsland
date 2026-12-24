import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { db } from '../../src/infrastructure/db';
import { readObject } from '../../src/infrastructure/storage';
import { command } from '../../src/domain/commands';
import { catalogChangedAt } from '../../src/infrastructure/catalog-export-store';
import { createCatalogFixture, deleteCatalogFixture } from './catalog-fixture';
test('图鉴批次按款核准、权限、同款并发去重、拒绝缺图缺日期、保留双图和缩略图来源', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'goods-batch-'));
  const old = {
    STORAGE_DRIVER: process.env.STORAGE_DRIVER,
    STORAGE_LOCAL_DIR: process.env.STORAGE_LOCAL_DIR,
    CATALOG_EXPORT_DIR: process.env.CATALOG_EXPORT_DIR,
  };
  Object.assign(process.env, {
    STORAGE_DRIVER: 'filesystem',
    STORAGE_LOCAL_DIR: tmp,
    CATALOG_EXPORT_DIR: join(tmp, 'jobs'),
  });
  const user = await db.user.create({
    data: {
      name: '批次测试',
      email: randomUUID() + '@example.invalid',
      passwordHash: 'disabled',
      role: 'ADMIN',
    },
  });
  const ctx = await createCatalogFixture(db, '批次');
  try {
    const image = async (size: number) =>
      'data:image/png;base64,' +
      (
        await sharp({ create: { width: size, height: size, channels: 3, background: 'red' } })
          .png()
          .toBuffer()
      ).toString('base64');
    const d = {
      id: 'row01',
      series: ctx.series.name,
      characterId: ctx.character.id,
      productType: 'BADGE',
      appearanceKey: '闪 · 56mm',
      original: await image(20),
      enhanced: await image(80),
      releaseDate: '2026-03-01',
      dateBasis: '发售',
      source: 'https://example.org/',
      sourcePage: 'https://example.org/products/42',
      imageSource: '',
      approved: true,
    };
    const send = (value: unknown) => command(user, 'catalog.import', value, randomUUID());
    await assert.rejects(
      command({ ...user, role: 'USER' }, 'catalog.import', d, randomUUID()),
      /管理员/,
    );
    for (const patch of [
      { original: undefined },
      { releaseDate: '' },
      { approved: false },
      { source: 'javascript:bad' },
      { sourcePage: 'https://example.org/badge.webp?v=42' },
    ])
      await assert.rejects(send({ ...d, ...patch }));
    const [a, b] = (await Promise.all([send(d), send(d)])) as { id: string; existing: boolean }[];
    assert.equal(a.id, b.id);
    assert.notEqual(a.existing, b.existing);
    const p = await db.product.findUniqueOrThrow({
      where: { id: a.id },
      include: { thumbnail: true, enhanced: true },
    });
    assert.equal(p.selectedSource, 'ORIGINAL');
    assert.equal(p.sourcePage, d.sourcePage);
    assert.equal(p.description, '发售\nhttps://example.org/');
    assert.equal(p.thumbnail?.sourceId, p.originalId);
    assert.equal(p.enhanced?.sourceId, p.originalId);
    assert.ok(p.enhancedId);
    assert.equal(p.releaseDate?.toISOString().slice(0, 10), d.releaseDate);
    assert.equal(await db.imageAsset.count({ where: { userId: user.id } }), 4);
    const masked = {
      ...d,
      sourcePage: undefined,
      appearanceKey: '裁剪',
      original: await image(40),
      outline: 'portrait',
    };
    const result = (await send(masked)) as { id: string };
    const cropped = await db.product.findUniqueOrThrow({
      where: { id: result.id },
      include: { original: { include: { source: true } }, enhanced: true, thumbnail: true },
    });
    assert.equal(cropped.original?.source?.kind, 'SOURCE');
    assert.equal(cropped.sourcePage, null);
    assert.equal(cropped.enhanced?.sourceId, cropped.originalId);
    assert.equal(cropped.thumbnail?.sourceId, cropped.originalId);
    for (const asset of [cropped.original, cropped.enhanced, cropped.thumbnail]) {
      assert.ok(asset);
      const data = await sharp(await readObject(asset.objectKey))
        .ensureAlpha()
        .raw()
        .toBuffer();
      assert.equal(data[3], 0);
      assert.equal(data[4 * ((asset.width / 2) * asset.height + asset.width / 2) + 3], 255);
    }
    const again = (await send({ ...masked, outline: 'circle', appearanceKey: '不要重复' })) as {
      id: string;
    };
    assert.equal(again.id, cropped.id);
    assert.ok(await catalogChangedAt());
  } finally {
    await db.product.deleteMany({ where: { seriesId: ctx.series.id } });
    await db.imageAsset.deleteMany({ where: { userId: user.id } });
    await db.mutationRequest.deleteMany({ where: { userId: user.id } });
    await deleteCatalogFixture(db, ctx);
    await db.user.delete({ where: { id: user.id } });
    for (const [key, v] of Object.entries(old)) {
      if (v === undefined) delete process.env[key];
      else process.env[key] = v;
    }
    await rm(tmp, { recursive: true, force: true });
    await db.$disconnect();
  }
});
