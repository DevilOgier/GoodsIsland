import sharp from 'sharp';
import { ensure } from '../domain/errors';
import { resolveOutline, type Outline } from './outline';

export async function cutout(source: Buffer, shape?: Outline) {
  if (!shape) return source;
  const image = sharp(source, { limitInputPixels: 24000000 });
  const { width, height } = (await image.metadata()).autoOrient;
  const { cx, cy, rx, ry } = resolveOutline(shape, width, height);
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><ellipse cx="${cx * width}" cy="${cy * height}" rx="${rx * width}" ry="${ry * height}" fill="white"/></svg>`,
  );
  // Intersect with existing alpha, including holes and transparent pixels inside the badge.
  const clipped = await image
    .rotate()
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  ensure(clipped.length <= 20 * 1024 * 1024, '裁剪后图片超过 20 MB，请先缩小图片');
  return clipped;
}
