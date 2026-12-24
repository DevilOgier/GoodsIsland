import { z } from 'zod';

export const reviewGroups = {
  candidate: '候选图待核',
  media: '原图未读到',
  edition: '款式或日期待核',
  missing: '缺可靠线索',
  existing: '原库匹配',
  correction: '规格订正',
} as const;
export const reviewStates = { open: '待核对', hold: '再找找', done: '已核对' } as const;
const text = z.string().max(500);
const url = z
  .url({ protocol: /^https$/ })
  .max(4096)
  .refine((v) => {
    const u = URL.parse(v);
    return !!u && !u.username && !u.password;
  }, '请填写有效的 HTTPS 链接');
const id = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const reviewAsset = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}-(?:guide|large|candidate|photo)\.(?:webp|png|jpg)$/);
export const reviewIndex = z
  .object({
    batch: z.string().regex(/^[a-z0-9-]{1,48}$/),
    character: text,
    rows: z
      .array(
        z.object({
          id,
          title: text,
          series: text,
          type: text,
          size: text,
          locations: z.array(id),
          group: z.enum(Object.keys(reviewGroups) as (keyof typeof reviewGroups)[]),
          reason: text,
          clue: text,
          basis: text,
          extra: text,
          links: z.array(z.object({ label: text, url })).max(24),
          photos: z.array(z.object({ label: text, file: reviewAsset })).max(6),
        }),
      )
      .max(3000),
  })
  .refine(({ rows }) => new Set(rows.map((row) => row.id)).size === rows.length, '核对编号重复');

export const reviewNote = z.object({
  state: z.enum(['open', 'hold', 'done']),
  date: z.iso.date().or(z.literal('')),
  url: url.or(z.literal('')),
  note: z.string().max(1000),
});
export const reviewUpdate = z.object({ batch: reviewIndex.shape.batch, id, value: reviewNote });
export type ReviewNote = z.infer<typeof reviewNote>;
export type ReviewIndex = z.infer<typeof reviewIndex>;
export type ReviewItem = ReviewIndex['rows'][number];
export type ReviewGroup = ReviewItem['group'];
export const emptyNote: ReviewNote = { state: 'open', date: '', url: '', note: '' };
