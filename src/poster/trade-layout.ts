import { image, text, visualLength, wrapText, posterSvg } from './utils';
import { fontRoles } from './fonts';
import type { PosterData, PosterPalette, PosterItemData } from './types';
import { background } from './templates/polaroid';
import { picnicScene, flowers } from './templates/gingham-layout';
import { stamp } from './templates/dossier-layout';
import { arch, ornament } from './templates/invitation-layout';
import { invitationArtwork } from './templates/invitation-art';
import { bow, daisy, twig, scallop, rect, song, rule } from './templates/stationery-primitives';

const W = 1440;
export function tradeFamily(id: string) {
  return id === 'polaroid' || id === 'gingham' ? fontRoles.handwriting : song;
}
const pad = (n: number) => String(n).padStart(2, '0');
const fit = (str: string, w: number, size: number) =>
  Math.min(size, w / Math.max(1, visualLength(str) * 1.09));
export function backdrop(f: string, p: PosterPalette, h: number, rowStarts?: number[]) {
  if (f === 'gingham')
    return picnicScene(W, h, rowStarts)
      .replaceAll('#9ebbbe', p.secondary)
      .replaceAll('#f0f1e5', p.background);
  if (f === 'polaroid')
    return (
      background(W, Math.min(h, 1560), p) +
      (h > 1560
        ? rect(0, 1560, W, h - 1560, 'url(#lab-grid)') +
          rect(0, 1560, W, h - 1560, 'url(#lab-paper-grain)')
        : '')
    );
  if (f === 'invitation')
    return (
      rect(26, 26, W - 52, h - 52, 'none', p.primary) +
      rect(39, 39, W - 78, h - 78, 'none', p.secondary) +
      invitationArtwork(W, Math.min(1360, h), p) +
      ornament(720, 56, 0.77, p.primary) +
      (h > 1360 ? twig(126, h - 62, -40, 1.3) + twig(1320, h - 66, 42, 1.5) : '')
    );
  return (
    rect(28, 35, 1380, h - 53, p.secondary) +
    rect(45, 26, 1352, h - 75, p.surface, '#b6ac95') +
    rect(61, 44, 1318, h - 112, 'url(#ledger)', p.muted) +
    '<path d="M1224 26L1397 173V26Z" fill="#d3c8ae"/><path d="M1224 26L1397 173L1374 46Z" fill="#efe9db"/>' +
    Array.from(
      { length: Math.floor((h - 250) / 78) },
      (_, i) =>
        '<g transform="translate(60 ' +
        (145 + i * 78) +
        ')"><circle r="9" fill="#cbc2ae"/><path d="M-43 0q10-27 44 0" fill="none" stroke="#887f6f" stroke-width="4"/></g>',
    ).join('') +
    stamp(1190, 162, 78) +
    twig(1300, h - 55, 22, 1.1) +
    Array.from({ length: 39 }, (_, i) =>
      rect(108 + i * 4, h - 138, i % 3 === 0 ? 3 : 1, 41, p.muted),
    ).join('')
  );
}

export function tradeName(item: PosterItemData) {
  return item.caption?.trim() || item.name;
}
export function nameLines(name: string, limit: number) {
  if (visualLength(name) <= limit) return [name];
  // Preserve model names and dimensions as units whenever a separator is available.
  const parts = name.split(' · ');
  if (parts.length === 1) return wrapText(name, limit, 500);
  const lines: string[] = [];
  for (const part of parts) {
    const prev = lines.at(-1);
    const combined = prev + ' · ' + part;
    if (prev && visualLength(combined) <= limit) lines[lines.length - 1] = combined;
    else lines.push(...wrapText(part, limit, 500));
  }
  return lines;
}
function layoutLines(value: string, units: number) {
  return value.split(/\r?\n/).flatMap((line) => wrapText(line, units, 500));
}
function buildRow(item: PosterItemData, index: number, data: PosterData) {
  const name = nameLines(tradeName(item), 11);
  const notes = data.config?.showNote === false ? [] : layoutLines(item.note, 12);
  return { item, index, name, notes, height: 568 + name.length * 57 + notes.length * 52 };
}
export function heading(data: PosterData, p: PosterPalette, family: string) {
  const f = data.template;
  const label = data.type === 'WANTED' ? 'WANTED' : 'FOR SALE';
  const msg = data.config?.message?.trim();
  const title = data.title;
  const lines = msg ? layoutLines(msg, 19) : [];
  const top = 330 + lines.length * 52;
  let s = '';
  if (f === 'polaroid') {
    s +=
      '<g transform="rotate(-1 720 145)"><path d="M281 63L1156 42 1184 239 253 250Z" fill="' +
      p.text +
      '" opacity=".09"/><path d="M267 47L1150 39 1170 227 255 242Z" fill="' +
      p.surface +
      '"/>' +
      rect(640, 16, 160, 52, p.primary) +
      '<path d="M398 215 Q706 190 1039 210" stroke="' +
      p.secondary +
      '" stroke-width="9" stroke-linecap="round" fill="none"/></g>' +
      twig(1150, 211, 45, 1.3) +
      daisy(1210, 137, 0.9);
  } else if (f === 'gingham')
    s +=
      scallop(309, 42, 820, 203) +
      bow(720, 52, 1.4, p.primary) +
      flowers(303, 206, 0.78) +
      flowers(1115, 176, 0.7);
  else if (f === 'invitation')
    s += rule(310, 231, 820, p.secondary) + bow(720, 243, 0.94, p.primary);
  else
    s +=
      rule(130, 236, 1180, p.primary) +
      text(131, 120, '№ ' + pad((data.offset ?? 0) + 1), {
        family: song,
        size: 46,
        fill: p.primary,
      });
  s += text(720, 101, label + '    /    ' + pad(data.items.length) + ' ITEMS', {
    family: f === 'polaroid' ? fontRoles.sans : song,
    size: 25,
    letterSpacing: 5,
    anchor: 'middle',
    fill: p.primary,
    weight: 700,
  });
  s += text(720, 191, title, {
    family,
    anchor: 'middle',
    size: fit(title, 752, 81),
    weight: 700,
    fill: p.text,
  });
  if (lines.length)
    s +=
      rect(228, 274, 984, lines.length * 52 + 22, p.surface, p.secondary, 14) +
      lines
        .map((line, i) =>
          text(720, 323 + i * 52, line, {
            size: fit(line, 920, 42),
            family,
            anchor: 'middle',
            fill: p.text,
          }),
        )
        .join('');
  return { top, s };
}

// Both preview and export use the same coordinates. Cards adapt to the longest note in each row.
export function tradeSheet(data: PosterData, p: PosterPalette) {
  const f = data.template,
    hand = f === 'polaroid' || f === 'gingham',
    family = hand ? fontRoles.handwriting : song;
  const wanted = data.type === 'WANTED';
  const { top, s } = heading(data, p, family);
  const rows = data.items.map((item, i) => buildRow(item, i, data));
  const yList: number[] = [];
  let cursor = top;
  for (let i = 0; i < rows.length; i += 2) {
    const h = Math.max(rows[i].height, rows[i + 1]?.height ?? 0);
    yList.push(cursor, cursor);
    rows[i].height = h;
    if (rows[i + 1]) rows[i + 1].height = h;
    cursor += h + 55;
  }
  const h = cursor + 162;
  const scale = Math.min(1, Math.sqrt(14800000 / (W * h)), 15400 / h);
  const width = Math.floor(W * scale),
    height = Math.floor(h * scale);
  const shadow = (x: number, y: number, w: number, h: number) =>
    '<g opacity=".12">' + rect(x, y, w, h, '#604f37', 'none', 12) + '</g>';
  let b =
    backdrop(
      f,
      p,
      h,
      yList.filter((_, i) => i % 2 === 0),
    ) + s;
  for (const row of rows) {
    const { index: i, item, name, notes, height: ch } = row;
    const x = i % 2 ? 742 : i === rows.length - 1 ? 420 : 98;
    const y = yList[i],
      w = 600,
      no = pad(i + 1 + (data.offset ?? 0));
    const tilt =
      f === 'polaroid' ? (i % 2 ? 1.45 : -1.65) : f === 'gingham' ? (i % 2 ? 0.85 : -0.9) : 0;
    b +=
      '<g data-trade-item="' +
      no +
      '" transform="translate(' +
      x +
      ' ' +
      y +
      ') rotate(' +
      tilt +
      ' 300 ' +
      ch / 2 +
      ')">';
    if (f === 'invitation') {
      b +=
        '<path d="' +
        arch(0, 0, w, ch) +
        '" fill="' +
        p.surface +
        '" stroke="' +
        p.primary +
        '" stroke-width="2"/><path d="' +
        arch(11, 10, w - 22, ch - 21) +
        '" fill="none" stroke="' +
        p.secondary +
        '" stroke-width="2"/>' +
        ornament(300, 0, 0.9, p.primary);
    } else {
      b += shadow(6, 9, w, ch);
      if (f === 'gingham')
        b +=
          scallop(0, 0, w, ch) +
          rect(19, 18, w - 38, ch - 36, p.surface, 'none', 12) +
          rect(22, 20, w - 44, ch - 40, 'url(#paper-grain)');
      else b += rect(0, 0, w, ch, p.surface, p.secondary, 5);
      if (f === 'polaroid')
        b +=
          '<g transform="rotate(-5 305 0)" opacity=".76">' +
          rect(205, -21, 190, 45, i % 2 ? p.secondary : p.primary) +
          rect(205, -21, 190, 45, 'url(#tape)') +
          '</g>' +
          twig(544, 360, 21, 0.76) +
          daisy(556, 318, 0.64);
      if (f === 'resume')
        b +=
          rule(30, 82, w - 60, p.muted) +
          text(560, 61, 'COLLECTION  /  FILE', {
            size: 19,
            anchor: 'end',
            family: song,
            fill: p.muted,
            letterSpacing: 2,
          }) +
          rect(211, -12, 165, 27, p.secondary);
    }
    if (f === 'invitation')
      b += text(66, 181, no, { size: 42, family: song, anchor: 'middle', fill: p.primary });
    else
      b +=
        rect(
          25,
          21,
          85,
          55,
          i % 2 && f === 'gingham' ? '#62808b' : p.primary,
          'none',
          f === 'gingham' ? 22 : 4,
        ) +
        text(68, 62, no, {
          size: 35,
          family: hand ? fontRoles.handwriting : song,
          anchor: 'middle',
          fill: '#ffffff',
          weight: 700,
        });
    const iy = f === 'resume' ? 98 : 67;
    b += image(item, 130, iy, 340, 399 - iy, p.background);
    if (f === 'gingham')
      b += bow(530, 336, 0.8, p.primary) + daisy(65, 298, 0.8) + twig(55, 346, -17, 0.7);
    b += name
      .map((v, j) =>
        text(300, 463 + j * 57, v, {
          size: fit(v, 534, 48),
          fill: p.text,
          weight: 700,
          family,
          anchor: 'middle',
        }),
      )
      .join('');
    const ty = 433 + name.length * 57;
    b += rule(38, ty, w - 76, p.secondary);
    const price =
      data.config?.priceStyle === 'PRICE_HIDDEN'
        ? ''
        : item.price
          ? (wanted ? '心理价 ' : '') + '¥' + item.price
          : wanted
            ? '欢迎带价'
            : '欢迎询价';
    const qty = (wanted ? '求 ' : '余 ') + item.quantity;
    if (f === 'polaroid')
      b +=
        '<path d="M32 ' +
        (ty + 80) +
        'q130 16 285 1" fill="none" stroke="' +
        p.secondary +
        '" stroke-width="10" opacity=".7"/>';
    if (f === 'gingham' && price) b += rect(32, ty + 13, 339, 75, '#f5ded1', '#dcad93', 34);
    b += text(f === 'gingham' ? 201 : 42, ty + 72, price, {
      family,
      anchor: f === 'gingham' ? 'middle' : 'start',
      size: fit(price, 311, data.config?.priceStyle === 'PRICE_NORMAL' ? 50 : 63),
      weight: 700,
      fill: p.price,
    });
    b += rect(
      389,
      ty + 15,
      172,
      71,
      f === 'invitation' ? p.background : p.primary,
      p.primary,
      hand ? 27 : 3,
    );
    b += text(475, ty + 68, qty, {
      size: fit(qty, 152, 50),
      weight: 700,
      family,
      anchor: 'middle',
      fill: f === 'invitation' ? p.primary : '#fffefa',
    });
    b +=
      notes
        .map((v, j) =>
          text(300, ty + 143 + j * 52, v, {
            size: fit(v, 522, 43),
            family,
            anchor: 'middle',
            fill: p.text,
          }),
        )
        .join('') + '</g>';
  }
  const footer = (data.pageCount ?? 1) > 1 ? '  ·  ' + data.page + ' / ' + data.pageCount : '';
  b += text(720, h - 97, 'GoodsIsland   /   ' + (wanted ? '收物清单' : '出物清单') + footer, {
    family,
    anchor: 'middle',
    size: 33,
    fill: p.text,
    letterSpacing: 2,
  });
  const defs =
    '<pattern id="tape" width="28" height="22" patternUnits="userSpaceOnUse"><path d="M0 5H28M7 0V22" stroke="white" stroke-width="7" opacity=".36"/></pattern><pattern id="ledger" width="24" height="30" patternUnits="userSpaceOnUse"><path d="M0 0H24" stroke="#c5beb1" opacity=".42"/></pattern>';
  return posterSvg(
    width,
    height,
    p.background,
    defs,
    '<g data-layout-scale="' +
      scale +
      '" transform="translate(' +
      (width - W * scale) / 2 +
      ' ' +
      (height - h * scale) / 2 +
      ') scale(' +
      scale +
      ')">' +
      b +
      '</g>',
    { template: f, palette: p.id },
  );
}
