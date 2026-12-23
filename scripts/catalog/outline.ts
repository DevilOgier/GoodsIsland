import sharp from 'sharp';
import { fitBadgePixels } from '../../src/catalog/fit-badge';

// The square already encloses a known round badge. Refine the perimeter on the
// original, never on the enlarged image (or arbitrary product photos).
export async function fitBadge(source: Buffer, nominalRadius?: number) {
  const image = sharp(source);
  const { width: fullWidth } = await image.metadata();
  const {
    data,
    info: { width, height },
  } = await image
    .resize(440, 440, { fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return fitBadgePixels(
    data,
    width,
    height,
    3,
    nominalRadius ? (nominalRadius * width) / fullWidth : undefined,
  );
}
