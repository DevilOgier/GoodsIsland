import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { cutout } from '../../src/catalog/cutout';
import { fitBadgePixels } from '../../src/catalog/fit-badge';
import { fitBadge } from '../../scripts/catalog/outline';
import { candidateSchema } from '../../src/domain/catalog-batch';

const fixture = (w = 200, h = 200) =>
  sharp(
    Buffer.from(
      `<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="red"/><circle cx="103" cy="98" r="93" fill="#59717c"/><rect x="36" y="85" width="140" height="20" fill="white"/></svg>`,
    ),
  )
    .png()
    .toBuffer();
async function alpha(bytes: Buffer) {
  const { data, info } = await sharp(bytes)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return (x: number, y: number) => data[4 * (info.width * y + x) + 3];
}

test('圆章在偏心、有红底的套图中沿轮廓裁剪，保持主体并同步到增强图', async () => {
  const src = await fixture();
  const e = await fitBadge(src, 94);
  const rgba = await sharp(src).ensureAlpha().raw().toBuffer();
  assert.deepEqual(fitBadgePixels(rgba, 200, 200, 4, 94), e);
  assert.ok(Math.abs(e.cx * 200 - 103) < 2 && Math.abs(e.cy * 200 - 98) < 2);
  assert.ok(e.rx * 200 > 89 && e.rx * 200 < 93);
  for (const scale of [1, 4]) {
    const input = await sharp(src)
      .resize(200 * scale)
      .png()
      .toBuffer();
    const get = await alpha(await cutout(input, e));
    assert.equal(get(3 * scale, 3 * scale), 0);
    assert.equal(get(103 * scale, 98 * scale), 255);
    assert.equal(get(103 * scale, 186 * scale), 255);
    assert.equal(get(103 * scale, 193 * scale), 0);
  }
});
test('椭圆可横竖切换，默认保留异形原图，透明通道不会被填平', async () => {
  const src = await fixture();
  assert.equal(await cutout(src), src);
  const portrait = await cutout(src, 'portrait'),
    landscape = await cutout(src, 'landscape');
  const v = await alpha(portrait),
    h = await alpha(landscape);
  assert.equal(v(10, 100), 0);
  assert.equal(v(100, 10), 255);
  assert.equal(h(10, 100), 255);
  assert.equal(h(100, 10), 0);
  assert.equal((await alpha(await cutout(portrait, 'circle')))(10, 100), 0);
  const round = await alpha(await cutout(await fixture(300, 200), 'circle'));
  assert.equal(round(40, 100), 0);
  assert.equal(round(60, 100), 255);
  for (const outline of [
    'a',
    { cx: 0, cy: 1, rx: 1, ry: 1 },
    { cx: 0.5, cy: 0.5, rx: -0.4, ry: 0.4 },
  ])
    assert.equal(candidateSchema.shape.outline.safeParse(outline).success, false);
});
