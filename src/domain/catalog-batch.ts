import { z } from 'zod';
import { presets } from '../catalog/outline';
import { sourcePageSchema } from './schemas';
const label = z.string().trim().min(1).max(100);
const image = z
  .string()
  .min(12)
  .max(3200000)
  .regex(/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/);
export const outlineSchema = z.union([
  z.enum(presets),
  z
    .object({
      cx: z.number().min(0).max(1),
      cy: z.number().min(0).max(1),
      rx: z.number().min(0.05).max(0.5),
      ry: z.number().min(0.05).max(0.5),
    })
    .refine(
      ({ cx, cy, rx, ry }) =>
        Math.min(cx, 1 - cx) >= rx - 1e-6 && Math.min(cy, 1 - cy) >= ry - 1e-6,
    ),
]);
export const candidateSchema = z.object({
  id: label,
  series: label,
  appearanceKey: label,
  releaseDate: z.union([z.iso.date(), z.literal('')]),
  dateBasis: z.string().max(100),
  sourcePage: sourcePageSchema,
  source: z
    .url({ protocol: /^https$/ })
    .max(1000)
    .or(z.literal('')),
  imageSource: z
    .url({ protocol: /^https$/ })
    .max(800)
    .or(z.literal('')),
  outline: outlineSchema.optional(),
  original: image.optional(),
  enhanced: image.optional(),
  preview: image.optional(),
});
export type Candidate = z.infer<typeof candidateSchema>;
export const batchSchema = z
  .object({
    character: label,
    ip: label.optional(),
    typeName: label.max(30).optional(),
    rows: z.array(candidateSchema).min(1).max(200),
  })
  .refine((b) => new Set(b.rows.map((r) => r.id)).size === b.rows.length, '清单编号重复');
export const publishSchema = candidateSchema.extend({
  characterId: z.uuid(),
  productType: label,
  releaseDate: z.iso.date(),
  original: image,
  approved: z.literal(true),
});
export function sortCandidates(a: Candidate, b: Candidate) {
  return b.releaseDate.localeCompare(a.releaseDate) || a.id.localeCompare(b.id);
}
export function catalogCaption(p: {
  name: string;
  appearanceKey: string;
  series: { name: string };
}) {
  return !p.appearanceKey || p.appearanceKey === 'default'
    ? p.name
    : p.series.name + ' · ' + p.appearanceKey;
}
