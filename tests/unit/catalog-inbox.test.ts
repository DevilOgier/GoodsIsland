import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { catalogInbox } from '../../src/infrastructure/catalog-inbox';
import { batchSchema, publishSchema } from '../../src/domain/catalog-batch';

test('only indexed batches are readable and a reference alone cannot be published', async () => {
  const previous = process.env.STORAGE_LOCAL_DIR;
  const root = await mkdtemp(join(tmpdir(), 'catalog-inbox-'));
  process.env.STORAGE_LOCAL_DIR = root;
  try {
    assert.deepEqual(await catalogInbox(null), { batches: [] });
    const dir = join(root, 'catalog-inbox');
    await mkdir(dir);
    const write = (name: string, value: unknown) =>
      writeFile(join(dir, name + '.json'), JSON.stringify(value));
    const row = {
      id: '1',
      series: '系列',
      appearanceKey: '闪',
      releaseDate: '',
      dateBasis: '',
      source: '',
      imageSource: '',
      preview: 'data:image/webp;base64,AABB',
    };
    const batch = { character: '角色', rows: [row] };
    assert.deepEqual(batchSchema.parse(batch), batch);
    assert.equal(
      publishSchema.safeParse({
        ...row,
        characterId: 'a19bc2b1-4b94-4e35-b622-d73076139d34',
        productType: 'BADGE',
        approved: true,
        releaseDate: '2026-01-01',
      }).success,
      false,
    );
    const entry = { key: 'badge-01', label: '徽章', count: 1 };
    const data = { ...batch, typeName: '徽章', ip: '作品' };
    await write('index', [entry]);
    await write(entry.key, data);
    await write('private', data);
    assert.deepEqual(await catalogInbox(null), { batches: [entry] });
    assert.deepEqual(await catalogInbox(entry.key), data);
    for (const key of ['../private', 'private', 'index', ''])
      await assert.rejects(catalogInbox(key), /未找到/);
    await write('index', [{ ...entry, count: 2 }]);
    await assert.rejects(catalogInbox(entry.key), /刷新/);
  } finally {
    if (previous === undefined) delete process.env.STORAGE_LOCAL_DIR;
    else process.env.STORAGE_LOCAL_DIR = previous;
    await rm(root, { recursive: true, force: true });
  }
});
