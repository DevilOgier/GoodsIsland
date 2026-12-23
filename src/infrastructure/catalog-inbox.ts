import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { batchSchema } from '../domain/catalog-batch';
import { DomainError } from '../domain/errors';

const indexSchema = z
  .array(
    z.object({
      key: z.string().regex(/^[a-z0-9-]{1,72}$/),
      label: z.string().min(1).max(120),
      count: z.number().int().min(1).max(200),
    }),
  )
  .max(500);

export async function catalogInbox(key: string | null) {
  const dir = resolve(process.env.STORAGE_LOCAL_DIR ?? '.local/assets', 'catalog-inbox');
  async function read(name: string) {
    return JSON.parse(
      await readFile(/* turbopackIgnore: true */ resolve(dir, name + '.json'), 'utf8'),
    );
  }
  let batches: z.infer<typeof indexSchema>;
  try {
    batches = indexSchema.parse(await read('index'));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    batches = [];
  }
  if (key === null) return { batches };
  const entry = batches.find((batch) => batch.key === key);
  if (!entry) throw new DomainError('未找到该批次', 404);
  const batch = batchSchema.parse(await read(entry.key));
  if (batch.rows.length !== entry.count) throw new DomainError('批次已更新，请刷新清单', 409);
  return batch;
}
