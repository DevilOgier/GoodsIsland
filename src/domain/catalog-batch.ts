import { z } from 'zod';
const label = z.string().trim().min(1).max(100);
const image = z
  .string()
  .min(12)
  .max(3200000)
  .regex(/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/);
export const candidateSchema = z.object({
  id: label,
  series: label,
  appearanceKey: label,
  releaseDate: z.union([z.iso.date(), z.literal('')]),
  dateBasis: z.string().max(100),
  source: z
    .url({ protocol: /^https$/ })
    .max(1000)
    .or(z.literal('')),
  imageSource: z
    .url({ protocol: /^https$/ })
    .max(800)
    .or(z.literal('')),
  original: image.optional(),
  enhanced: image.optional(),
  preview: image.optional(),
});
export type Candidate = z.infer<typeof candidateSchema>;
export const batchSchema = z
  .object({ character: label, rows: z.array(candidateSchema).min(1).max(200) })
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
