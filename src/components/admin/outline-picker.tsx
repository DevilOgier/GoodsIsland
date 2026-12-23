'use client';
import { useState } from 'react';
import { presets, resolveOutline, type Outline, type Ellipse } from '@/catalog/outline';

import { fitBadgePixels } from '@/catalog/fit-badge';

function detectBadge(img: HTMLImageElement) {
  const max = Math.max(img.naturalWidth, img.naturalHeight);
  if (max < 48 || Math.min(img.naturalWidth, img.naturalHeight) < max * 0.9) return;
  // Only the analysis uses a small canvas. Pixels submitted for upload remain untouched.
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 220 / max);
  const w = (canvas.width = Math.round(img.naturalWidth * scale));
  const h = (canvas.height = Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, w, h);
  return fitBadgePixels(ctx.getImageData(0, 0, w, h).data, w, h, 4);
}

const names = { circle: '圆形', portrait: '竖椭圆', landscape: '横椭圆' };

export function OutlinePreview({
  src,
  outline,
  alt,
  size,
  onDetect,
}: {
  src?: string;
  outline?: Outline;
  alt: string;
  size: number;
  onDetect?: (e: Ellipse) => void;
}) {
  const [dims, setDims] = useState({ width: 1, height: 1 });
  const e = outline && resolveOutline(outline, dims.width, dims.height);
  return (
    <span
      style={{
        width: size,
        maxWidth: '100%',
        gridTemplateColumns: 'minmax(0, 1fr)',
        height: size,
        display: 'grid',
        placeItems: 'center',
        background: '#edf0e7',
        borderRadius: 8,
      }}
    >
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={({ currentTarget: img }) => {
          setDims({ width: img.naturalWidth, height: img.naturalHeight });
          if (onDetect) {
            const detected = detectBadge(img);
            if (detected) onDetect(detected);
          }
        }}
        style={{
          width: 'auto',
          height: 'auto',
          maxHeight: size,
          maxWidth: '100%',
          clipPath: e
            ? `ellipse(${100 * e.rx}% ${100 * e.ry}% at ${100 * e.cx}% ${100 * e.cy}%)`
            : undefined,
        }}
      />
    </span>
  );
}

export function OutlinePicker({
  outline,
  detected,
  disabled,
  onChange,
}: {
  outline?: Outline;
  detected?: Ellipse;
  disabled?: boolean;
  onChange: (value?: Outline) => void;
}) {
  return (
    <select
      aria-label="图片轮廓"
      disabled={disabled}
      value={typeof outline === 'object' ? 'auto' : (outline ?? '')}
      onChange={(e) =>
        onChange(e.target.value === 'auto' ? detected : presets.find((k) => k === e.target.value))
      }
    >
      <option value="">原样</option>
      {detected && <option value="auto">识别圆边</option>}
      {presets.map((k) => (
        <option key={k} value={k}>
          {names[k]}
        </option>
      ))}
    </select>
  );
}
