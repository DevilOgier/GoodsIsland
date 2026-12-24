'use client';
import { useState, useRef } from 'react';
import { ZoomIn, X } from 'lucide-react';
import {
  reviewPhotoUrl,
  type ReviewItem,
  type ReviewImage,
  type ReviewPair,
} from '@/catalog/review';

export function ReviewPhotos({
  row,
  batch,
  pair,
}: {
  row: ReviewItem;
  batch: string;
  pair?: ReviewPair;
}) {
  const viewer = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(0);
  const [scale, setScale] = useState(1);
  const photos: ReviewImage[] = [];
  if (pair) photos.push(pair.original);
  if (pair?.enhanced) photos.push(pair.enhanced);
  // Avoid using the old synthetic 'large' draft as evidence for text or size.
  for (const kind of ['context', 'candidate', 'photo', 'guide']) {
    const pic = row.photos.find((p) => p.file.startsWith(row.id + '-' + kind + '.'));
    if (!pic || (kind === 'guide' && row.photos.some((p) => p.file.includes('-context.'))))
      continue;
    photos.push({ ...pic, url: reviewPhotoUrl(batch, pic.file) });
  }
  if (!photos.length) return <p>图鉴没有单图，暂时无法核对外观。</p>;
  const picture = photos[active];
  const displayed = (p: ReviewImage) =>
    p === pair?.original ? '原图' : p === pair?.enhanced ? '增强图' : p.label;
  const current = (p: ReviewImage) => pair && p === pair[pair.selection];
  const size = (p: ReviewImage) => (p.width && p.height ? p.width + ' × ' + p.height : '');
  return (
    <>
      <div className="cr-photos">
        {photos.map((p, i) => (
          <button
            type="button"
            key={p.url}
            onClick={() => {
              setActive(i);
              setScale(1);
              viewer.current?.showModal();
            }}
          >
            <img decoding="async" src={p.url} alt={displayed(p)} />
            <span>
              {displayed(p)} <ZoomIn size={14} />
            </span>
            {current(p) && <b>{row.catalogId ? '原库' : '试导库'}在用</b>}
            <small>{size(p)}</small>
          </button>
        ))}
      </div>
      <dialog
        className="cr-viewer"
        ref={viewer}
        aria-label="放大核对"
        onCancel={(e) => e.stopPropagation()}
      >
        <div className="cr-bar">
          <strong>{row.title}</strong>
          <button type="button" aria-label="关闭大图" onClick={() => viewer.current?.close()}>
            <X size={18} />
          </button>
        </div>
        <div className="cr-switch">
          {photos.map((p, i) => (
            <button
              type="button"
              aria-pressed={active === i}
              key={p.url}
              onClick={() => setActive(i)}
            >
              {displayed(p)}
            </button>
          ))}
        </div>
        <div className="cr-pan" key={scale}>
          <div style={{ width: scale * 100 + '%' }}>
            {photos.map((p, i) => (
              <img key={p.url} hidden={i !== active} src={p.url} alt={displayed(p)} />
            ))}
          </div>
        </div>
        <div className="cr-bar">
          <small>
            {size(picture)} {current(picture) ? '· 库中在用' : ''}
          </small>
          <div className="cr-switch">
            {[1, 2, 4].map((n) => (
              <button type="button" key={n} onClick={() => setScale(n)} aria-pressed={scale === n}>
                {n}×
              </button>
            ))}
          </div>
        </div>
        <small>直接放大文件。切换图片可对照相同位置。</small>
      </dialog>
    </>
  );
}
