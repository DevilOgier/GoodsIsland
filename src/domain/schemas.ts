import { z } from 'zod';
import { sourcePageHost } from '../catalog/source-page';
export const amount = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, '请输入有效金额，最多两位小数');
export const quantity = z.coerce.number().int().min(1).max(100000);
export const uuid = z.uuid();
export const purchaseSchema = z.object({
  productId: uuid,
  quantity,
  unitPrice: amount,
  domesticShipping: amount.default('0'),
  internationalShipping: amount.default('0'),
  otherFee: amount.default('0'),
  purchaseChannel: z.string().min(1).max(40),
  purchaseDate: z.iso.date(),
  arrivalStatus: z.enum(['PENDING', 'SHIPPED', 'ARRIVED']).default('PENDING'),
  groupBuyItemId: uuid.optional(),
  groupId: uuid.optional(),
  newGroup: z
    .object({
      name: z.string().trim().min(1).max(100),
      groupOwner: z.string().trim().min(1).max(100),
      notes: z.string().max(2000).default(''),
    })
    .optional(),
  wantedId: uuid.optional(),
  updateWanted: z.boolean().default(false),
  notes: z.string().max(2000).default(''),
});
export const purchaseUpdateSchema = purchaseSchema
  .pick({
    productId: true,
    quantity: true,
    unitPrice: true,
    domesticShipping: true,
    internationalShipping: true,
    otherFee: true,
    purchaseChannel: true,
    purchaseDate: true,
    arrivalStatus: true,
    notes: true,
  })
  .extend({ id: uuid });
export const saleSchema = z.object({
  productId: uuid,
  quantity,
  unitPrice: amount,
  listingId: uuid.optional(),
  saleChannel: z.string().min(1).max(40),
  saleDate: z.iso.date(),
  notes: z.string().max(2000).default(''),
});
export const feeSchema = z.object({
  purchaseId: uuid,
  domesticShipping: amount.default('0'),
  internationalShipping: amount.default('0'),
  otherFee: amount.default('0'),
  reason: z.string().min(1, '请填写补费原因').max(500),
});
const nullableCalendarDate = z
  .preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z.union([z.iso.date(), z.null()]),
  )
  .transform((value) => (value ? new Date(value + 'T00:00:00.000Z') : null));

export const sourcePageSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (url) => !url || !!sourcePageHost(url),
    '请填写 HTTPS 商品页面或公告链接，不能使用图片直链',
  )
  .nullable()
  .optional();

export const productSchema = z.object({
  seriesId: uuid,
  productType: z.string().min(1).max(100),
  releaseDate: nullableCalendarDate,
  sourcePage: sourcePageSchema.transform((url) => (url === '' ? null : url)),
  appearanceKey: z.string().min(1).max(100).default('default'),
  description: z.string().max(2000).default(''),
  tagIds: z.array(uuid).max(20).default([]),
});
