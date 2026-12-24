import { z } from 'zod';

export const reviewGroups = {
  candidate: '候选图待核',
  media: '原图未读到',
  edition: '款式或日期待核',
  missing: '缺可靠线索',
  existing: '原库匹配',
  correction: '规格订正',
  trial: '试导图片',
} as const;
export const imageChoices = {
  original: '用原图',
  enhanced: '用增强图',
  replace: '需要换图',
} as const;
export const reviewStates = { open: '待核对', hold: '再找找', done: '已核对' } as const;
const text = z.string().max(500);
const url = z
  .url({ protocol: /^https$/ })
  .max(4096)
  .refine((v) => {
    try {
      const u = new URL(v);
      return !u.username && !u.password;
    } catch {
      return false;
    }
  }, '请填写有效的 HTTPS 链接');
const id = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const reviewAsset = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}-(?:guide|large|candidate|photo|original|enhanced|context|thumb)\.(?:webp|png|jpg)$/,
  );
const photo = z.object({
  label: text,
  file: reviewAsset,
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});
const option = z.object({
  label: text.min(1),
  source: text.min(1),
  size: text,
  type: text,
});
export const reviewPrompt = z
  .object({
    question: text.min(1),
    options: z.array(option).min(2).max(6),
  })
  .refine((p) => new Set(p.options.map((o) => o.label)).size === p.options.length);
export const reviewSelection = z.enum(['original', 'enhanced']);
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
          photos: z.array(photo).max(8),
          selection: reviewSelection.optional(),
          catalogId: z.uuid().optional(),
          prompt: reviewPrompt.optional(),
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
  image: z.enum(['original', 'enhanced', 'replace']).optional(),
  decision: text.min(1).optional(),
});
export const reviewUpdate = z.object({ batch: reviewIndex.shape.batch, id, value: reviewNote });
export type ReviewNote = z.infer<typeof reviewNote>;
export type ReviewIndex = z.infer<typeof reviewIndex>;
export type ReviewItem = ReviewIndex['rows'][number];
export type ReviewGroup = ReviewItem['group'];
export const emptyNote: ReviewNote = { state: 'open', date: '', url: '', note: '' };

export type ReviewImage = { url: string; label: string; width?: number; height?: number };
export type ReviewPair = {
  selection: 'original' | 'enhanced';
  original: ReviewImage;
  enhanced?: ReviewImage;
};
export function reviewPhotoUrl(batch: string, file: string) {
  return '/api/catalog-review?batch=' + batch + '&file=' + file;
}
export function trialPair(batch: string, row: ReviewItem): ReviewPair | undefined {
  const find = (kind: string) => {
    const p = row.photos.find((p) => p.file.startsWith(row.id + '-' + kind + '.'));
    return p && { ...p, url: reviewPhotoUrl(batch, p.file) };
  };
  const original = find('original');
  if (!row.selection || !original) return;
  return { selection: row.selection, original, enhanced: find('enhanced') };
}
export function reviewProblem(row: ReviewItem, note: ReviewNote, pair?: ReviewPair) {
  if (note.decision && !row.prompt?.options.some((o) => o.label === note.decision))
    return '选项已更新，请重新核对';
  if (note.image && note.image !== 'replace' && !pair?.[note.image])
    return '这款没有对应的图片，请重新选择';
  if (note.state === 'done') {
    if (row.prompt && !note.decision) return '请先选择核对结论，拿不准时可选「再找找」';
    if (pair && !note.image) return '请选择要保留的图片，或标记为需要换图';
  }
  return '';
}
