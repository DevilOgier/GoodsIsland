import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogDescription, sourcePageHost } from '../../src/catalog/source-page';
import { candidateSchema } from '../../src/domain/catalog-batch';

test('商品来源可留空，拒绝带凭据、非 HTTPS、无效地址和图片直链', () => {
  const page = candidateSchema.shape.sourcePage;
  for (const value of ['', null, undefined]) assert.ok(page.safeParse(value).success);
  for (const value of [
    'javascript:alert(1)',
    'https:example.com',
    '//example.org',
    'http://example.com',
    'https://user:pw@example.org/',
    'https://example.org/p.PNG?v=2',
    'https://example.org/f\noo',
    'https://example.org/' + 'a'.repeat(2048),
  ])
    assert.equal(page.safeParse(value).success, false, value);
  const valid = 'https://x.com/example/status/123';
  assert.equal(page.parse(' ' + valid + ' '), valid);
  assert.equal(sourcePageHost(valid), 'x.com');
});

test('详情收起导入产生的两行链接，保留日期说明和普通手写描述', () => {
  const info = '官方预约开始日';
  assert.equal(
    catalogDescription(info + '\nhttps://example.org/a\nhttps://cdn.example.org/b.jpg?v=4'),
    info,
  );
  for (const s of ['参考链接\nhttps://example.org', '上架日\nhttps://example.org\n备注']) {
    assert.equal(catalogDescription(s), s);
  }
});
