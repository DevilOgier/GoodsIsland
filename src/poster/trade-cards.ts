import { tradeFamily, tradeName, nameLines, backdrop, heading } from './trade-layout';
import { fontRoles } from './fonts';
import { posterSvg, image, text, visualLength } from './utils';
import { arch, ornament } from './templates/invitation-layout';
import { daisy, rect, bow, twig, rule, scallop } from './templates/stationery-primitives';
import type { PosterData, PosterPalette } from './types';

export function requiresSheet(data: PosterData) {
  return (
    Boolean(data.config?.message?.trim()) ||
    data.items.some(
      (i) => visualLength(i.note) > 12 || i.note.includes('\n') || visualLength(tradeName(i)) > 23,
    )
  );
}

export function tradeCards(data: PosterData, p: PosterPalette, width: number, height: number) {
  const W = 1440,
    H = (height * W) / width,
    f = data.template,
    n = data.items.length,
    inv = f === 'invitation',
    archive = f === 'resume',
    picnic = f === 'gingham',
    scrap = f === 'polaroid';
  const margin = inv ? 152 : archive ? 102 : 95;
  const top = Math.min(322, H * 0.246),
    bottom = Math.min(126, H * 0.091);
  const gap = n <= 4 ? 48 : 29;
  const cols =
    n === 1 ? 1 : n === 2 && H > 2200 ? 1 : n === 3 && H <= 1350 ? 3 : n >= 9 && H < 1280 ? 3 : 2;
  const rows = Math.ceil(n / cols);
  const w = Math.min(
    (W - margin * 2 - (cols - 1) * gap) / cols,
    n === 1 || cols === 1 ? 1020 : 1000,
  );
  const h = (H - top - bottom - (rows - 1) * gap) / rows;
  const family = tradeFamily(f);
  const titleScale = Math.min(1, top / 300);
  let body =
    backdrop(f, p, H) +
    '<g transform="translate(' +
    720 * (1 - titleScale) +
    ' 0) scale(' +
    titleScale +
    ')">' +
    heading(data, p, family).s +
    '</g>';
  const str = (
    x: number,
    y: number,
    t: string,
    size: number,
    max: number,
    color = p.text,
    anchor: 'start' | 'middle' | 'end' = 'middle',
    weight = 500,
  ) =>
    text(x, y, t, {
      family,
      fill: color,
      weight,
      anchor,
      size: Math.min(size, max / Math.max(1, visualLength(t) * 1.12)),
    });
  for (const [i, item] of data.items.entries()) {
    const last = i === n - 1 && i % cols === 0;
    const x = last ? (W - w) / 2 : (W - cols * w - (cols - 1) * gap) / 2 + (i % cols) * (w + gap);
    const y = top + Math.floor(i / cols) * (h + gap);
    const angle = h < 230 ? 0 : (i % 2 ? 1 : -1) * (scrap ? 1.35 : picnic ? 1 : 0);
    const horizontal = w / h > (archive ? 1.46 : 1.68) || h < 325;
    const inset = Math.min(w * 0.06, h * 0.08, 32);
    const qty = (data.type === 'WANTED' ? '求 ' : '余 ') + item.quantity;
    const price =
      data.config?.priceStyle === 'PRICE_HIDDEN'
        ? ''
        : item.price
          ? (data.type === 'WANTED' ? '心理价 ' : '') + '¥' + item.price
          : data.type === 'WANTED'
            ? '欢迎带价'
            : '欢迎询价';
    const note = data.config?.showNote === false ? '' : item.note;
    const num = String(i + 1 + (data.offset ?? 0)).padStart(2, '0');
    const numberSize = Math.min(h * 0.124, w * 0.085, 46);
    const padTop = horizontal ? inset : Math.max(inset, numberSize * 1.47);
    const iw = horizontal ? Math.min(h - 2 * inset, w * 0.397) : w - inset * 2;
    const ih = horizontal ? h - inset * 2 : (h - padTop - inset) * (note ? 0.52 : 0.57);
    const tx = horizontal ? inset * 1.8 + iw : inset;
    const tw = w - inset - tx,
      ty = horizontal ? inset : padTop + ih + inset * 0.24,
      th = h - ty - inset;
    body +=
      '<g data-trade-item="' +
      num +
      '" transform="translate(' +
      x +
      ' ' +
      y +
      ') rotate(' +
      angle +
      ' ' +
      w / 2 +
      ' ' +
      h / 2 +
      ')">';
    if (inv) {
      const outline = horizontal
        ? rect(0, 0, w, h, p.surface, p.secondary, 12)
        : '<path d="' +
          arch(0, 0, w, h) +
          '" fill="' +
          p.surface +
          '" stroke="' +
          p.primary +
          '" stroke-width="2"/><path d="' +
          arch(9, 9, w - 18, h - 18) +
          '" fill="none" stroke="' +
          p.secondary +
          '"/>' +
          ornament(w / 2, -2, 0.61, p.primary);
      body += outline;
    } else {
      body += '<g opacity=".15">' + rect(5, 8, w, h, '#614d3b', 'none', 7) + '</g>';
      if (picnic && h > 230)
        body += scallop(0, 0, w, h) + rect(16, 16, w - 32, h - 32, 'url(#paper-grain)');
      else body += rect(0, 0, w, h, p.surface, p.secondary, picnic ? 18 : 5);
      if (scrap)
        body +=
          '<g transform="rotate(' +
          (i % 2 ? -4 : 4) +
          ' ' +
          w / 2 +
          ' 0)" opacity=".81">' +
          rect(w * 0.345, -inset * 0.62, w * 0.31, inset * 1.27, i % 2 ? p.secondary : p.primary) +
          rect(w * 0.345, -inset * 0.62, w * 0.31, inset * 1.27, 'url(#tape)') +
          '</g>';
      if (archive)
        body +=
          rect(w * 0.35, -8, w * 0.3, 19, '#cbc5ae') + rule(tx, ty + th * 0.169, tw, p.secondary);
    }
    const idX = inv && !horizontal ? w * 0.2 : inset + numberSize * 0.79;
    const idY = inv && !horizontal ? padTop + numberSize * 0.7 : inset + numberSize * 0.4;
    body += image(item, inset, padTop, iw, ih, p.background);
    if (!inv && !archive)
      body += rect(
        idX - numberSize * 0.9,
        idY - numberSize * 0.79,
        numberSize * 1.8,
        numberSize * 1.27,
        p.primary,
        'none',
        picnic ? 16 : 4,
      );
    body += str(
      idX,
      idY + numberSize * 0.15,
      num,
      numberSize * 0.86,
      numberSize * 1.43,
      inv || archive ? p.text : '#fff',
      'middle',
      700,
    );
    if (!horizontal && scrap) body += twig(w - 25, ty - 24, 15, 0.7) + daisy(w - 41, ty - 64, 0.65);
    if (!horizontal && picnic)
      body += bow(w - 58, ty - 50, 0.79, p.primary) + daisy(52, ty - 52, 0.63);
    if (archive)
      body += text(tx, ty + th * 0.118, 'FILE  /  ' + num + '     GOODS ISLAND', {
        size: Math.min(19, th * 0.087),
        family: fontRoles.sans,
        fill: p.primary,
        weight: 700,
        letterSpacing: 1.2,
      });
    const title = tradeName(item);
    const lines = nameLines(
      title,
      Math.max(horizontal ? 9 : 11, Math.ceil(visualLength(title) / 2) + 1),
    );
    const a = archive ? 0.202 : 0.025,
      z = note ? 0.426 : 0.505;
    const titleH = th * (z - a);
    const fs = Math.min(
      titleH / (lines.length * 1.2),
      tw / 6.2,
      53,
      ...lines.map((l) => (tw * 0.95) / Math.max(1, visualLength(l) * 1.12)),
    );
    lines.forEach((line, j) => {
      body += str(
        tx + tw * 0.5,
        ty + th * a + titleH / 2 + fs * (0.33 + (j - (lines.length - 1) / 2) * 1.13),
        line,
        fs,
        tw * 0.98,
        p.text,
        'middle',
        700,
      );
    });
    const ry = ty + th * (note ? 0.47 : 0.577);
    body += rule(tx, ry, tw, p.secondary);
    const rowH = th * (note ? 0.3 : 0.405),
      cy = ry + rowH * 0.52;
    const amount = Math.min(rowH * 0.76, tw * 0.139, 78);
    const qs = Math.min(rowH * 0.52, amount * 0.74);
    if (picnic && price)
      body += rect(
        tx,
        cy - Math.min(rowH, amount * 1.7) * 0.39,
        tw * 0.655,
        Math.min(rowH, amount * 1.7) * 0.78,
        '#f1d5bd',
        '#deb595',
        rowH * 0.32,
      );
    if (scrap && price)
      body +=
        '<path d="M' +
        tx +
        ' ' +
        (cy + amount * 0.44) +
        'q' +
        tw * 0.28 +
        ' -10 ' +
        tw * 0.59 +
        ' 0" fill="none" stroke="' +
        p.secondary +
        '" opacity=".8" stroke-width="' +
        Math.max(2, amount * 0.08) +
        '"/>';
    body += str(
      tx + tw * 0.322,
      cy + amount * 0.295,
      price,
      amount,
      tw * 0.618,
      p.price,
      'middle',
      700,
    );
    body += rect(
      tx + tw * 0.699,
      cy - Math.min(rowH, amount * 1.7) * 0.365,
      tw * 0.3,
      Math.min(rowH, amount * 1.7) * 0.73,
      inv || archive ? p.background : p.primary,
      p.primary,
      archive ? 0 : inv ? 5 : 11,
    );
    body += str(
      tx + tw * 0.85,
      cy + qs * 0.31,
      qty,
      qs,
      tw * 0.252,
      inv || archive ? p.text : '#ffffff',
      'middle',
      700,
    );
    if (note)
      body += str(
        tx + tw / 2,
        ty + th * 0.965,
        note,
        Math.min(fs, 35, th * 0.15),
        tw * 0.98,
        p.text,
      );
    body += '</g>';
  }
  const label = (data.pageCount ?? 1) > 1 ? '  /  ' + data.page + ' of ' + data.pageCount : '';
  body += text(
    W / 2,
    H - bottom * 0.41,
    (data.type === 'WANTED' ? '收物清单' : '出物清单') + '    ·    GoodsIsland' + label,
    { anchor: 'middle', fill: p.text, family, size: Math.min(26, bottom * 0.28) },
  );
  const scale = width / W;
  return posterSvg(
    width,
    height,
    p.background,
    '<pattern id="tape" width="26" height="25" patternUnits="userSpaceOnUse"><path d="M0 5H26M7 0V25" stroke="white" stroke-width="6" opacity=".39"/></pattern><pattern id="ledger" width="25" height="33" patternUnits="userSpaceOnUse"><path d="M0 0H25" stroke="#c5beb1" opacity=".48"/></pattern>',
    '<g data-layout-scale="' + scale + '" transform="scale(' + scale + ')">' + body + '</g>',
    { template: f, palette: p.id },
  );
}
