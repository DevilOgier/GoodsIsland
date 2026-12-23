// Coordinates are fractions of the oriented image. The same outline fits the 4× asset.
export type Ellipse = { cx: number; cy: number; rx: number; ry: number };
export const presets = ['circle', 'portrait', 'landscape'] as const;
export type Preset = (typeof presets)[number];
export type Outline = Preset | Ellipse;

export function resolveOutline(shape: Outline, width: number, height: number): Ellipse {
  if (typeof shape === 'object') return shape;
  // Preserve a portrait/landscape source's aspect ratio when it's already oval.
  const aspect =
    shape === 'circle'
      ? 1
      : shape === 'portrait'
        ? Math.min(0.75, width / height)
        : Math.max(4 / 3, width / height);
  const ry = 0.49 * Math.min(height, width / aspect);
  return { cx: 0.5, cy: 0.5, rx: (ry * aspect) / width, ry: ry / height };
}
