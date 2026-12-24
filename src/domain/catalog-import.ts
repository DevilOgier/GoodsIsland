import type { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { cutout } from '../catalog/cutout';
import { ensure } from './errors';
import { saveAsset } from './image-service';
import { publishSchema } from './catalog-batch';
import { productSchema } from './schemas';

async function decode(value: string) {
  const bytes = Buffer.from(value.split(',')[1], 'base64');
  const { format, width, height, pages } = await sharp(bytes, {
    limitInputPixels: 12000000,
  }).metadata();
  ensure(
    ['jpeg', 'png', 'webp'].includes(format ?? '') && width && height && (!pages || pages === 1),
    '仅允许单张 PNG、JPG 或 WebP',
  );
  return bytes;
}
export async function importProduct(
  tx: Prisma.TransactionClient,
  userId: string,
  raw: unknown,
  nameFor: (id: string, type: string) => Promise<string>,
) {
  const d = publishSchema.parse(raw);
  const source = await decode(d.original);
  const original = await cutout(source, d.outline);
  const checksum = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
  const sourceChecksum = checksum(source);
  const rawHd = d.enhanced ? await decode(d.enhanced) : undefined;
  const enhanced = rawHd && (await cutout(rawHd, d.outline));
  const thumb = await sharp(original)
    .rotate()
    .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
    .webp()
    .toBuffer();
  const { characterId, productType, appearanceKey } = d;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${characterId},0))`;
  const character = await tx.character.findUnique({ where: { id: characterId } });
  ensure(character?.status === 'ACTIVE', '角色不可用');
  const prior = await tx.product.findFirst({
    where: {
      productType,
      series: { characterId },
      OR: [
        { series: { name: d.series }, appearanceKey },
        { original: { checksum: { in: [checksum(original), sourceChecksum] } } },
        { original: { source: { kind: 'SOURCE', checksum: sourceChecksum } } },
      ],
    },
  });
  if (prior) return { id: prior.id, existing: true };
  const series = await tx.series.upsert({
    where: { characterId_name: { characterId, name: d.series } },
    create: { characterId, name: d.series },
    update: {},
  });
  ensure(series.status === 'ACTIVE', '该系列已归档');
  const name = await nameFor(series.id, productType);
  const description = [d.dateBasis, d.source, d.imageSource].filter(Boolean).join('\n');
  const data = productSchema.parse({
    seriesId: series.id,
    productType,
    appearanceKey,
    releaseDate: d.releaseDate,
    sourcePage: d.sourcePage,
    description,
  });
  const sourceAsset = d.outline
    ? await saveAsset(userId, 'SOURCE', source, undefined, false, tx)
    : undefined;
  const orig = await saveAsset(userId, 'ORIGINAL', original, sourceAsset?.id, false, tx);
  const hd = enhanced ? await saveAsset(userId, 'ENHANCED', enhanced, orig.id, false, tx) : null;
  if (hd && enhanced) {
    const preview = await sharp(enhanced)
      .rotate()
      .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
      .webp()
      .toBuffer();
    await saveAsset(userId, 'THUMBNAIL', preview, hd.id, false, tx);
  }
  const small = await saveAsset(userId, 'THUMBNAIL', thumb, orig.id, false, tx);
  const product = await tx.product.create({
    data: {
      name,
      seriesId: series.id,
      productType,
      appearanceKey,
      releaseDate: data.releaseDate,
      sourcePage: data.sourcePage,
      description,
      originalId: orig.id,
      thumbnailId: small.id,
      enhancedId: hd?.id,
    },
  });
  return { id: product.id, existing: false };
}
