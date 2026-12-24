import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  emptyNote,
  reviewIndex,
  reviewNote,
  reviewProblem,
  trialPair,
} from '../../src/catalog/review';
import {
  readReviewIndex,
  readReviewPhoto,
  readProgress,
  saveReview,
} from '../../src/infrastructure/catalog-review';

test('review notes accept an empty link but reject unsafe protocols, bad dates and credentials', () => {
  assert.ok(reviewNote.safeParse(emptyNote).success);
  for (const url of ['bad-link', 'javascript:alert(0)', 'https://user:password@example.com/']) {
    assert.equal(reviewNote.safeParse({ ...emptyNote, url }).success, false);
  }
  assert.equal(reviewNote.safeParse({ ...emptyNote, date: '2026-02-30' }).success, false);
});

test('private review is scoped to the manifest, batch and administrator', async () => {
  const old = process.env.STORAGE_LOCAL_DIR;
  const root = await mkdtemp(join(tmpdir(), 'guyu-review-'));
  process.env.STORAGE_LOCAL_DIR = root;
  try {
    assert.equal(await readReviewIndex(), null);
    const dir = join(root, 'catalog-inbox', 'review');
    const batch = 'sample-1';
    const file = '1033-01-02-guide.webp';
    const row = {
      id: '1033-01-02',
      group: 'candidate',
      type: '吧唧',
      title: '复核图',
      series: '原画',
      size: '',
      locations: [],
      reason: '规格待确认',
      clue: '',
      basis: '',
      extra: '',
      links: [],
      photos: [{ label: '原格', file }],
    };
    const other = { ...row, id: '1033-01-03', photos: [] };
    const trial = {
      ...row,
      id: '1030-02-02',
      group: 'trial',
      selection: 'original',
      photos: [
        { label: '原图', file: '1030-02-02-original.png' },
        { label: '增强图', file: '1030-02-02-enhanced.webp' },
      ],
      prompt: {
        question: '确认规格',
        options: [
          { label: '56 mm 徽章', source: '原格', size: '56 mm', type: '徽章' },
          { label: '57 mm 徽章挂件', source: '店特', size: '57 mm', type: '徽章挂件' },
        ],
      },
    };
    const input = { batch, character: '角色', rows: [row, other, trial] };
    assert.equal(reviewIndex.safeParse({ ...input, rows: [row, row] }).success, false);
    await mkdir(join(dir, batch), { recursive: true });
    await writeFile(join(dir, 'index.json'), JSON.stringify(input));
    await writeFile(join(dir, batch, file), 'proof');
    await writeFile(join(dir, batch, '1033-01-03-guide.webp'), 'hidden');
    const index = await readReviewIndex();
    assert.ok(index);
    assert.equal((await readReviewPhoto(batch, file)).bytes.toString(), 'proof');
    await assert.rejects(readReviewPhoto(batch, '1033-01-03-guide.webp'));
    await assert.rejects(readReviewPhoto(batch, '../index.json'));
    await assert.rejects(readReviewPhoto('other', file));
    const user = randomUUID();
    const value = { ...emptyNote, note: '普闪需分开', state: 'done' };
    await assert.rejects(saveReview({ batch: 'old', id: row.id, value }, user));
    await assert.rejects(saveReview({ batch, id: '1000-01-02', value }, user));
    await Promise.all([
      saveReview({ batch, id: row.id, value }, user),
      saveReview({ batch, id: other.id, value: emptyNote }, user),
    ]);
    assert.deepEqual(await readProgress(index, user), { [row.id]: value, [other.id]: emptyNote });
    assert.deepEqual(await readProgress(index, randomUUID()), {});
    const pair = trialPair(batch, index.rows[2]);
    assert.ok(pair?.enhanced);
    assert.equal(pair.selection, 'original');
    assert.match(
      reviewProblem(index.rows[2], { ...emptyNote, state: 'done', image: 'original' }, pair),
      /结论/,
    );
    assert.match(
      reviewProblem(index.rows[2], { ...emptyNote, state: 'done', decision: '56 mm 徽章' }, pair),
      /图片/,
    );
    const answer = {
      ...emptyNote,
      note: '注意小字',
      state: 'done',
      image: 'enhanced',
      decision: '57 mm 徽章挂件',
    };
    const update = { batch, id: trial.id, value: answer };
    await assert.rejects(
      saveReview({ ...update, value: { ...answer, decision: '任意尺寸' } }, user),
    );
    await assert.rejects(
      saveReview({ batch, id: row.id, value: { ...value, image: 'enhanced' } }, user),
    );
    await saveReview(update, user);
    const saved = await readProgress(index, user);
    assert.deepEqual(saved[trial.id], answer);
    assert.deepEqual(saved[row.id], value);
    assert.equal(trialPair(batch, index.rows[2])?.selection, 'original');
    await saveReview({ ...update, value: { ...emptyNote, state: 'hold', image: 'replace' } }, user);
    assert.equal((await readProgress(index, user))[trial.id].image, 'replace');
  } finally {
    if (old === undefined) delete process.env.STORAGE_LOCAL_DIR;
    else process.env.STORAGE_LOCAL_DIR = old;
    await rm(root, { recursive: true, force: true });
  }
});
