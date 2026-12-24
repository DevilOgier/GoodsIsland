import { readFile, writeFile, mkdir, rename, unlink, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  reviewIndex,
  reviewAsset,
  reviewUpdate,
  reviewNote,
  reviewProblem,
  trialPair,
  type ReviewPair,
  type ReviewIndex,
} from '../catalog/review';
import { ensure } from '../domain/errors';

function root() {
  return resolve(process.env.STORAGE_LOCAL_DIR ?? '.local/assets', 'catalog-inbox', 'review');
}

async function json(path: string) {
  try {
    return JSON.parse(await readFile(/* turbopackIgnore: true */ path, 'utf8'));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

// Images share one private manifest. Check for a replacement without parsing it
// for every thumbnail. Per-account notes are always loaded separately.
let cached: { key: string; index: Promise<ReviewIndex> } | undefined;
export async function readReviewIndex() {
  const path = join(root(), 'index.json');
  const info = await stat(/* turbopackIgnore: true */ path).catch((e) => {
    if (e.code === 'ENOENT') return null;
    throw e;
  });
  if (!info) return null;
  const key = [path, info.ino, info.size, info.mtimeMs].join(':');
  if (cached?.key !== key) {
    const index = json(path).then((data) => reviewIndex.parse(data));
    cached = { key, index };
    index.catch(() => {
      if (cached?.index === index) cached = undefined;
    });
  }
  return cached.index;
}

function progressPath(index: ReviewIndex, userId: string) {
  return join(root(), 'progress', index.batch, z.uuid().parse(userId) + '.json');
}

export async function readProgress(index: ReviewIndex, userId: string) {
  const data = await json(progressPath(index, userId));
  return z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reviewNote).parse(data ?? {});
}

// Only previously matched catalogue records use the live catalogue.
// Trial assets stay in the private inbox and never enter the public gallery.
export async function matchedPairs(ids: string[]): Promise<Record<string, ReviewPair>> {
  if (!ids.length) return {};
  const { db } = await import('./db');
  const select = { id: true, width: true, height: true };
  const items = await db.product.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      selectedSource: true,
      original: { select },
      enhanced: { select: { ...select, sourceId: true } },
    },
  });
  const results: Record<string, ReviewPair> = {};
  for (const p of items) {
    if (!p.original) continue;
    const image = (label: string, asset: NonNullable<typeof p.original>) => ({
      label,
      width: asset.width,
      height: asset.height,
      url: '/api/images/' + asset.id,
    });
    const enhanced =
      p.enhanced && (!p.enhanced.sourceId || p.enhanced.sourceId === p.original.id)
        ? image('增强图', p.enhanced)
        : undefined;
    results[p.id] = {
      selection: enhanced && p.selectedSource === 'ENHANCED' ? 'enhanced' : 'original',
      original: image('原图', p.original),
      enhanced,
    };
  }
  return results;
}

// The filesystem inbox runs on one web instance. Serialize read/modify/rename
// so two tabs saving different items cannot overwrite each other's notes.
let writing = Promise.resolve();
export async function saveReview(input: unknown, userId: string) {
  const update = reviewUpdate.parse(input);
  const run = writing.then(async () => {
    const index = await readReviewIndex();
    ensure(index && index.batch === update.batch, '清单已更新，请刷新后重试', 409);
    const row = index.rows.find((r) => r.id === update.id);
    ensure(row, '没有这个核对项', 404);
    const pair = row.catalogId
      ? (await matchedPairs([row.catalogId]))[row.catalogId]
      : trialPair(index.batch, row);
    const issue = reviewProblem(row, update.value, pair);
    ensure(!issue, issue);
    const progress = await readProgress(index, userId);
    const path = progressPath(index, userId);
    await mkdir(join(root(), 'progress', index.batch), { recursive: true });
    progress[update.id] = update.value;
    const tmp = path + '.' + randomUUID() + '.tmp';
    try {
      await writeFile(tmp, JSON.stringify(progress), { flag: 'wx', mode: 0o600 });
      await rename(tmp, path);
    } catch (e) {
      await unlink(tmp).catch(() => {});
      throw e;
    }
  });
  writing = run.catch(() => {});
  return run;
}

export async function readReviewPhoto(batch: string, name: string) {
  const file = reviewAsset.safeParse(name);
  ensure(file.success && reviewIndex.shape.batch.safeParse(batch).success, '核对图不存在', 404);
  const index = await readReviewIndex();
  ensure(
    index?.batch === batch && index.rows.some((r) => r.photos.some((p) => p.file === file.data)),
    '核对图不存在',
    404,
  );
  const bytes = await readFile(/* turbopackIgnore: true */ join(root(), batch, file.data)).catch(
    (e) => {
      if (e.code === 'ENOENT') return null;
      throw e;
    },
  );
  ensure(bytes, '核对图不存在', 404);
  const mime = name.endsWith('.png')
    ? 'image/png'
    : name.endsWith('.jpg')
      ? 'image/jpeg'
      : 'image/webp';
  return { bytes, mime };
}
