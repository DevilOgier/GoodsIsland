import { z } from 'zod';
import { requireUser } from '@/infrastructure/auth';
import { db } from '@/infrastructure/db';
import { ensure } from '@/domain/errors';
import { fail, originGuard } from '@/lib/http';

const templateConfigSchema = z.object({
  palette: z.string().min(1).max(32),
  density: z.enum(['IMAGE_FIRST', 'BALANCED', 'INFO_FIRST']),
  priceStyle: z.enum(['PRICE_PROMINENT', 'PRICE_NORMAL', 'PRICE_HIDDEN']),
  showNote: z.boolean(),
  layout: z.enum(['cards', 'sheet']).optional(),
  message: z.string().max(80).optional(),
});

export async function POST(request: Request) {
  try {
    originGuard(request);
    const user = await requireUser();
    const data = z
      .object({
        userId: z.uuid().optional(),
        title: z.string().trim().min(1).max(24),
        type: z.enum(['SALE', 'WANTED']),
        ratio: z.enum(['1:1', '4:3', '3:4', '16:9', '9:16']),
        template: z.enum([
          'cute',
          'simple',
          'retro',
          'minimal',
          'polaroid',
          'invitation',
          'gingham',
          'resume',
        ]),
        templateVersion: z.number().int().min(1).max(3).default(3),
        templateConfig: templateConfigSchema.optional(),
        items: z
          .array(
            z.object({
              productId: z.uuid(),
              listingId: z.uuid().optional(),
              caption: z.string().max(450).optional(),
              exportAssetId: z.uuid().optional(),
              quantity: z.number().int().min(1).max(100000),
              price: z.string().regex(/^(\d{1,16}(\.\d{1,2})?)?$/),
              note: z.string().max(80),
            }),
          )
          .min(1)
          .max(200),
      })
      .parse(await request.json());

    ensure(!data.userId || data.userId === user.id, '账号已切换，请刷新页面', 403);
    if (data.templateConfig?.layout)
      ensure(
        data.templateVersion === 3 &&
          ['gingham', 'resume', 'polaroid', 'invitation'].includes(data.template),
        '风格不支持长图',
      );
    else ensure(data.items.length <= 12, '旧模板最多 12 款');
    const result = await db.$transaction(async (transaction) => {
      await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id},0))`;
      const template = await transaction.posterTemplate.findUniqueOrThrow({
        where: {
          key_version: { key: data.template, version: data.templateVersion },
        },
      });
      ensure(
        new Set(data.items.map((item) => item.productId)).size === data.items.length,
        '海报不能重复添加同一商品',
      );

      const ids = data.items.map((i) => i.productId);
      const products = new Map(
        (
          await transaction.product.findMany({
            where: { id: { in: ids } },
            include: { series: { include: { character: true } } },
          })
        ).map((p) => [p.id, p]),
      );
      const stock = new Map(
        (data.type === 'SALE'
          ? await transaction.inventory.findMany({
              where: { userId: user.id, productId: { in: ids } },
              include: { listings: true },
            })
          : []
        ).map((i) => [i.productId, i]),
      );
      const items = [];
      for (const [sortOrder, item] of data.items.entries()) {
        const product = products.get(item.productId);
        ensure(product, '图鉴商品不存在');
        const asset =
          product.selectedSource === 'ENHANCED' && product.enhancedId
            ? product.enhancedId
            : product.originalId;
        if (data.templateConfig?.layout)
          ensure(asset && item.exportAssetId === asset, '图片已变更或缺失，请核对后保存');
        if (data.type === 'SALE') {
          const inv = stock.get(item.productId);
          ensure(inv && inv.currentQuantity >= item.quantity, '出物数量超过在手库存');
          if (item.listingId)
            ensure(
              inv.listings.some(
                (l) =>
                  l.id === item.listingId &&
                  l.status === 'ACTIVE' &&
                  l.remainingQuantity >= item.quantity,
              ),
              '挂出余量已变化',
            );
        }
        items.push({
          productId: item.productId,
          quantity: item.quantity,
          note: item.note,
          price: item.price || null,
          sortOrder,
          imageAssetId:
            product.selectedSource === 'ENHANCED' && product.enhancedId
              ? product.enhancedId
              : product.originalId,
          productSnapshot: {
            name: product.name,
            character: product.series.character.name,
            series: product.series.name,
            ...(item.caption ? { caption: item.caption } : {}),
            ...(item.listingId ? { listingId: item.listingId } : {}),
            version: 1,
          },
        });
      }

      return transaction.poster.create({
        data: {
          userId: user.id,
          title: data.title,
          type: data.type,
          ratio: data.ratio,
          templateId: template.id,
          templateConfig: data.templateConfig ?? template.defaultConfig!,
          items: { create: items },
        },
      });
    });
    return Response.json(result);
  } catch (error) {
    return fail(error);
  }
}
