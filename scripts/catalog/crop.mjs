import sharp from 'sharp';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
const root = process.argv[2];
const rows = JSON.parse(await readFile(path.join(root, 'scan.json'), 'utf8'));
for (const dir of ['guide', 'original', 'runner-up'])
  await mkdir(path.join(root, dir), { recursive: true });
async function crop(file, [left, top, right, bottom], folder, id) {
  if (!/^UIKA-\d+$/.test(id)) throw Error('Invalid row');
  const dest = path.join(root, folder, id + '.png');
  const bytes = await sharp(file)
    .extract({ left, top, width: right - left, height: bottom - top })
    .png()
    .toBuffer();
  const prior = await readFile(dest).catch((e) => {
    if (e.code !== 'ENOENT') throw e;
  });
  if (!prior?.equals(bytes)) await writeFile(dest, bytes);
}
const contact = [];
for (const [i, row] of rows.entries()) {
  const file = path.join(
    root,
    'official',
    row.pack + (row.imageUrl?.endsWith('.png') ? '.png' : '.jpg'),
  );
  await crop(row.guide, row.rect, 'guide', row.id);
  if (row.matches?.[1]) await crop(file, row.matches[1].rect, 'runner-up', row.id);
  row.matched =
    (row.reviewedMatch === true &&
      !!row.reviewedRect &&
      JSON.stringify(row.matches?.[0]?.rect) === JSON.stringify(row.reviewedRect)) ||
    Boolean(
      row.matches?.length >= 2 &&
        row.matches[0].score > 0.74 &&
        row.matches[0].score - row.matches[1]?.score > 0.09,
    );
  if (row.matches?.[0]) {
    await mkdir(path.join(root, 'first'), { recursive: true });
    await crop(file, row.matches[0].rect, 'first', row.id);
  }
  if (row.matched) {
    // For reviewed, crowded contact sheets exclude adjacent badge edges.
    row.sourceRect = row.reviewedMatch && row.cropRect ? row.cropRect : row.matches[0].rect;
    await crop(file, row.sourceRect, 'original', row.id);
  } else await crop(row.guide, row.rect, 'original', row.id);
  for (const [j, dir] of ['guide', 'original'].entries()) {
    const input = await sharp(path.join(root, dir, row.id + '.png'))
      .resize(106, 106, { fit: 'contain', background: '#fff' })
      .png()
      .toBuffer();
    contact.push({ input, left: (i % 4) * 224 + j * 106, top: Math.floor(i / 4) * 114 });
  }
}
await sharp({
  create: {
    width: 896,
    height: Math.ceil(rows.length / 4) * 114,
    channels: 3,
    background: '#e9e6df',
  },
})
  .composite(contact)
  .png()
  .toFile(path.join(root, 'pairs.png'));
await writeFile(path.join(root, 'matches.json'), JSON.stringify(rows, null, 2));
