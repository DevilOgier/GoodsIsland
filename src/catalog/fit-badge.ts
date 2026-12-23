import type { Ellipse } from './outline';

// Only for near-square product crops. Callers bound the analysis resolution
// and reuse the resulting fractions on the full-resolution image.
export function fitBadgePixels(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  channels: 3 | 4,
  nominalRadius?: number,
): Ellipse {
  const half = Math.min(width, height) / 2;
  const nominal = Math.min(nominalRadius ?? half * 0.96, half);
  const reach = Math.ceil(half * 0.045);
  const rays = Array.from({ length: 96 }, (_, i) => {
    const a = ((i + 0.5) * 2 * Math.PI) / 96;
    return [Math.cos(a), Math.sin(a)];
  });
  const offset = (x: number, y: number) =>
    x < 0 || x >= width || y < 0 || y >= height
      ? -1
      : channels * (Math.floor(y) * width + Math.floor(x));
  let best = { x: width / 2, y: height / 2, r: nominal, score: 0 };
  // Prefer edges shared by many angles over isolated high-contrast lettering.
  for (let dx = -reach; dx <= reach; dx++)
    for (let dy = -reach; dy <= reach; dy++) {
      const x = width / 2 + dx,
        y = height / 2 + dy;
      for (let r = Math.round(nominal * 0.91); r <= half; r++) {
        let score = 0;
        for (const [u, v] of rays) {
          const a = offset(x + u * (r - 1.5), y + v * (r - 1.5));
          const b = offset(x + u * (r + 1.5), y + v * (r + 1.5));
          if (a < 0 || b < 0) continue;
          const diff =
            Math.abs(data[a] - data[b]) +
            Math.abs(data[a + 1] - data[b + 1]) +
            Math.abs(data[a + 2] - data[b + 2]);
          score += Math.min(diff, 145);
        }
        score -= (Math.abs(r - nominal) + Math.hypot(dx, dy)) * 42;
        if (score > best.score) best = { x, y, r, score };
      }
    }
  const radius = Math.min(best.r, best.x, width - best.x, best.y, height - best.y) - 1.25;
  return { cx: best.x / width, cy: best.y / height, rx: radius / width, ry: radius / height };
}
