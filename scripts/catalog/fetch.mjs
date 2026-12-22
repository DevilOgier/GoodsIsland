// Only the reviewed manifest is a source of remote requests. This CLI is never used by the web server.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const root = process.argv[2];
const out = path.join(root, 'official');
const rows = JSON.parse(await readFile(new URL('uika-33.json', import.meta.url), 'utf8'));
await mkdir(out, { recursive: true });
async function check(bytes) {
  const m = await sharp(bytes, { limitInputPixels: 24000000 }).metadata();
  if (!['jpeg', 'png'].includes(m.format) || !m.width || !m.height)
    throw Error('需要人工检查套图格式');
}
async function download(row) {
  const url = new URL(row.imageUrl);
  if (
    !/^UIKA-\d\d$/.test(row.pack) ||
    !(
      (url.origin === 'https://bushiroad-store.com' &&
        url.pathname.startsWith('/cdn/shop/files/')) ||
      (url.origin === 'https://bang-dream.com' &&
        url.pathname.startsWith('/wordpress/wp-content/uploads/')) ||
      url.href ===
        'https://bushiroad-creative.com/wordpress/wp-content/uploads/2026/03/06134947/14_BanGDream_TR_horotinbadge_AM_sample_ari.jpg' ||
      url.href ===
        'https://prcdn.freetls.fastly.net/release_image/99047/1559/99047-1559-d88e4849d0d7766c824ff2eb329f4112-1280x720.jpg' ||
      url.href === 'https://www.alcohol-inc.jp/dcms_media/image/BanGD_Rbaker_LP0521_GOODS_mini.jpg'
    )
  )
    throw Error('未核准地址');
  const to = path.join(out, row.pack + (url.pathname.endsWith('.png') ? '.png' : '.jpg'));
  try {
    await check(await readFile(to));
    return 'local';
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!res.ok || !/^image\/(jpeg|png)\b/.test(res.headers.get('content-type') ?? '') || !res.body)
    throw Error('HTTP ' + res.status);
  const parts = [];
  let n = 0;
  for await (const part of res.body) {
    n += part.length;
    if (n > 10000000) throw Error('套图过大');
    parts.push(part);
  }
  const bytes = Buffer.concat(parts);
  await check(bytes);
  await writeFile(to, bytes, { flag: 'wx' });
  return 'download';
}
for (const p of new Map(rows.filter((r) => r.pack).map((r) => [r.pack, r])).values()) {
  try {
    console.log(p.pack, await download(p));
  } catch (error) {
    console.warn(p.pack, error.message);
  }
}
