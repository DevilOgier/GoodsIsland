import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import { batchSchema, sortCandidates } from '../../src/domain/catalog-batch';
import { renderCatalogSheet } from '../../src/catalog/export';
import { renderCatalogPng } from '../../src/domain/catalog-export-service';
import { cutout } from '../../src/catalog/cutout';
import { fitBadge } from './outline';
import plan from './uika-33.json';

const root = process.argv[2];
const output = (s: string) => path.join(root, s);
const found: Array<{
  id: string;
  matched: boolean;
  ocr: string;
  rect: number[];
  sourceRect?: number[];
  matches?: Array<{ score: number; rect: number[] }>;
}> = JSON.parse(await fs.readFile(output('matches.json'), 'utf8'));
const known: Record<string, { series: string; appearanceKey: string }> = JSON.parse(
  await fs.readFile(output('existing.json'), 'utf8').catch((e) => {
    if (e.code !== 'ENOENT') throw e;
    return '{}';
  }),
);
for (const key of ['original', 'enhanced'])
  await fs.mkdir(output('cutouts/' + key), { recursive: true });
const rows = [];
const encode = (b: Buffer, mime = 'png') =>
  'data:image/' + mime + ';base64,' + b.toString('base64');
for (const p of plan) {
  const m = found.find((r) => r.id === p.id);
  if (!m) throw Error('缺少格子 ' + p.id);
  const file = output('original/' + m.id + '.png');
  const original = await fs.readFile(file);
  const meta = await sharp(original).metadata();
  const outline =
    p.shape === 'circle' || (m.matched && p.radius && p.shape !== 'keep')
      ? await fitBadge(original, m.matched ? p.radius : undefined)
      : undefined;
  const rawHd = await fs.readFile(output('enhanced/' + m.id + '.png'));
  const clipped = await cutout(original, outline);
  const clippedHd = await cutout(rawHd, outline);
  await fs.writeFile(output('cutouts/original/' + m.id + '.png'), clipped);
  await fs.writeFile(output('cutouts/enhanced/' + m.id + '.png'), clippedHd);
  const enhanced = await sharp(rawHd)
    .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 95 })
    .toBuffer();
  const preview = encode(
    await sharp(output('guide/' + m.id + '.png'))
      .resize(196, 196, { fit: 'inside' })
      .png()
      .toBuffer(),
  );
  const sheet = encode(await sharp(clippedHd).resize(332, 332, { fit: 'inside' }).png().toBuffer());
  rows.push({
    ...m,
    ...p,
    series: known[m.id]?.series ?? p.series,
    appearanceKey: known[m.id]?.appearanceKey ?? p.appearanceKey,
    existing: !!known[m.id],
    outline,
    sha256: createHash('sha256').update(original).digest('hex'),
    original: m.matched && !known[m.id] ? encode(original) : undefined,
    enhanced: m.matched && !known[m.id] ? encode(enhanced, 'webp') : undefined,
    imageSource: m.matched ? (p.imageUrl ?? '') : '',
    sourcePage: m.matched ? p.sourceUrl : undefined,
    preview,
    sheet,
    pixels: meta.width + ' × ' + meta.height,
    large: Math.max(meta.width!, meta.height!) >= 332,
  });
}
rows.sort(sortCandidates);
const batch = batchSchema.parse({ character: '三角初华', rows });
await fs.writeFile(output('uika-batch.json'), JSON.stringify(batch));
await fs.writeFile(
  output('audit.json'),
  JSON.stringify(
    rows.map(
      ({
        id,
        ocr,
        rect,
        sourceRect,
        matches,
        matched,
        existing,
        sha256,
        outline,
        reviewedMatch,
        pixels,
        large,
        source,
        sourceUrl,
        releaseDate,
        dateBasis,
        guide,
        imageSource,
        cell,
        series,
        appearanceKey,
      }) => ({
        id,
        series,
        appearanceKey,
        guide,
        cell,
        rect,
        sourceRect,
        ocr,
        matches,
        matched,
        existing,
        sha256,
        outline,
        reviewedMatch,
        pixels,
        large,
        source,
        sourceUrl,
        releaseDate,
        dateBasis,
        imageSource,
      }),
    ),
    null,
    2,
  ),
);
const png = await renderCatalogPng(
  renderCatalogSheet(
    rows.map((r) => ({
      name: r.series + ' · ' + r.appearanceKey + (r.existing ? ' · ' + r.mm + 'mm' : ''),
      image: r.sheet,
      date: r.releaseDate,
    })),
    '三角初华金属吧唧图鉴 · 私人校对样张',
    1,
    1,
    true,
  ),
);
await fs.writeFile(output('catalog.png'), png);
const stats = [
  rows.length,
  rows.filter((r) => r.matched).length,
  rows.filter((r) => r.releaseDate).length,
  rows.filter((r) => !r.existing && r.matched && r.releaseDate).length,
  rows.filter((r) => r.large && r.matched).length,
];
console.log(stats);
const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const cards = rows
  .map(
    (
      r,
    ) => `<article data-set="全部 ${r.existing ? '已有' : r.matched && r.releaseDate ? '' : '待复核'} ${r.matched ? '官方' : '待补图'} ${r.releaseDate ? '有日期' : '待补日期'} ${!r.existing && r.matched && r.releaseDate ? '可试导' : ''} ${r.mm !== r.old ? '尺寸变化' : ''}">
<div><b>${r.id}${r.existing ? ' · 已有，跳过' : ''}</b><time>${r.releaseDate || '待补日期'}</time></div><h2>${esc(r.series)} · ${esc(r.appearanceKey)}</h2>
<div class="images">${['guide', 'original', 'cutouts/original', 'cutouts/enhanced'].map((k, i) => `<a href="${k}/${r.id}.png"><img loading="lazy" src="${k}/${r.id}.png">${['参考格', r.matched ? '官方裁图' : '参考裁图', r.outline ? '圆形裁剪' : '保留外形', '4× 增强'][i]}</a>`).join('')}</div>
<p>${r.dateBasis} ${r.source ? '<a href="' + esc(r.source) + '">日期证据 ↗</a>' : ''}</p>
<p>${r.matched ? '<a href="' + esc(r.imageSource) + '">原始套图 ↗</a>' : '仅供识别，缺独立素材'} · ${r.pixels} px · ${r.large ? '优先原图' : '建议对照增强'}</p>
${r.old !== r.mm ? '<em>尺寸有变化，旧表 ' + r.old + ' mm，新表 ' + r.mm + ' mm</em>' : ''}
<details><summary>识别记录与次选</summary>${r.guide} · 第 ${r.cell[0]} 行 第 ${r.cell[1]} 格<br>OCR　${esc(r.ocr)}<br>范围　${r.rect.join(' / ')}
${r.sourceUrl ? ' <a href="' + esc(r.sourceUrl) + '">商品线索</a>' : ''}
${r.matches?.length ? '<p>候选相似度 ' + r.matches.map((m) => m.score).join(' / ') + ' · ' + (r.reviewedMatch ? '人工比对通过' : r.matched ? '规则匹配' : '低分排除') + '</p><a href="first/' + r.id + '.png">查看首选</a> · <a href="runner-up/' + r.id + '.png">查看次选</a>' : ''}</details></article>`,
  )
  .join('');
await fs.writeFile(
  output('review.html'),
  `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>三角初华 · 33 款复核</title><style>
body{background:#f5f4ec;color:#33392d;margin:auto;padding:22px;max-width:1350px;font:15px/1.65 system-ui}header{padding:12px}h1{font-size:clamp(23px,4vw,36px);margin:8px 0}small,b{letter-spacing:2px;color:#687954}nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center}button,a{color:#536a42}button{font:inherit;border:0;padding:9px 14px;border-radius:12px;cursor:pointer;background:white}button.on{color:white;background:#566846}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,355px),1fr));gap:16px}article{padding:19px;border-radius:16px;background:#fffefa}time{float:right;color:#86513e}h2{font-size:18px;margin:8px 0 12px}p{margin:7px 0}article p,details,.images{font-size:13px}summary{cursor:pointer}em{color:#af4928}.images{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center}.images img{display:block;width:100%;object-fit:contain;aspect-ratio:1;background:#e8ece2}nav{margin:14px 0}
</style><header><small>GOODS ISLAND　/　PRIVATE PROOF</small><h1>三角初华 · 金属吧唧图鉴</h1>
<p>${stats[0]} 款 · 匹配官方 ${stats[1]} 款 · 核到日期 ${stats[2]} 款 · 可试导 ${stats[3]} 款 · 裁后原图长边达到 332 px 共 ${stats[4]} 款</p>
<p>按可核实的出现或销售时间倒序，缺日期排末尾。同日按旧表编号排列。点击图片看原尺寸。参考格与增强样张仅用于本地审阅，未发布。放大可能改变小字、闪面和轮廓。</p>
<nav><a href="catalog.png">图鉴长图</a>　<a href="posters/compare.png">海报对比</a>　<a href="posters/overview.png">数量总览</a>　<a href="audit.json">证据表</a>　<a download href="uika-batch.json">导入清单</a></nav>
<nav id="tools">${['全部', '可试导', '已有', '待复核', '待补日期', '待补图', '尺寸变化'].map((k) => '<button>' + k + '</button>').join('')}<span></span></nav></header>
<main>${cards}</main><script>for(const b of document.querySelectorAll('button'))b.onclick=()=>{let n=0;for(const item of document.querySelectorAll('article')){item.hidden=!item.dataset.set.split(' ').includes(b.textContent);if(!item.hidden)n++}for(const a of document.querySelectorAll('button'))a.className=a===b?'on':'';document.querySelector('nav span').textContent=n+' 款'};document.querySelector('button').click()</script></html>`,
);
