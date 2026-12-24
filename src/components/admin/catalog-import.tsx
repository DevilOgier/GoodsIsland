'use client';
import { useState } from 'react';
import type { Snapshot } from '../types';
import { batchSchema, sortCandidates, type Candidate } from '@/domain/catalog-batch';
import { sourcePageHost } from '@/catalog/source-page';
import { OutlinePreview, OutlinePicker } from './outline-picker';
import type { Ellipse } from '@/catalog/outline';
import './catalog-import.css';

type Row = Candidate & {
  detected?: Ellipse;
  selected?: boolean;
  done?: boolean;
  error?: string;
  result?: string;
};
export function CatalogImport({ data, reload }: { data: Snapshot; reload: () => Promise<void> }) {
  const ips = new Map(data.ips.map((i) => [i.id, i.name]));
  const [rows, setRows] = useState<Row[]>([]);
  const [character, setCharacter] = useState('');
  const [type, setType] = useState('');
  const [typeToCreate, setTypeToCreate] = useState('');
  const [batches, setBatches] = useState<{ key: string; label: string; count: number }[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('全部');
  const [date, setDate] = useState('');
  const indexed = new Set(
    data.products
      .filter((p) => p.series.characterId === character && p.productType === type)
      .map((p) => JSON.stringify([p.series.name, p.appearanceKey])),
  );
  function existing(r: Row) {
    return indexed.has(JSON.stringify([r.series, r.appearanceKey]));
  }
  function state(r: Row) {
    return (
      r.result ||
      (r.error
        ? '失败'
        : existing(r)
          ? '已有'
          : !r.original
            ? '待补图'
            : !r.releaseDate
              ? '待补日期'
              : '待复核')
    );
  }
  const displayed = [...rows]
    .sort(sortCandidates)
    .filter((r) => filter === '全部' || state(r) === filter);
  function change(id: string, patch: Partial<Row>) {
    setRows((old) => old.map((r) => (r.id === id ? { ...r, ...patch, error: undefined } : r)));
  }
  async function read(file?: File | string) {
    setMessage('');
    setBusy(true);
    try {
      let input;
      if (file instanceof File) {
        if (file.size > 48 * 1024 * 1024) throw Error('文件超过 48 MB，请拆成多个批次');
        input = JSON.parse(await file.text());
      } else {
        const response = await fetch(
          '/api/catalog-inbox' + (file ? '?key=' + encodeURIComponent(file) : ''),
        );
        input = await response.json();
        if (!response.ok) throw Error(input.error);
        if (!file) {
          setBatches(input.batches);
          if (!input.batches.length) setMessage('暂无线上待补批次');
          return;
        }
      }
      const b = batchSchema.safeParse(input);
      if (!b.success) throw Error('清单格式无效，请检查款式、日期和图片');
      if (
        rows.length &&
        !window.confirm('切换清单会替换当前内容，请先保存尚未发布的修改。继续吗？')
      )
        return;
      setFilter('全部');
      setDate('');
      setRows(
        b.data.rows.map((r) => ({
          ...r,
          detected: typeof r.outline === 'object' ? r.outline : undefined,
        })),
      );
      const matches = data.characters.filter(
        (c) => c.name === b.data.character && (!b.data.ip || ips.get(c.ipId) === b.data.ip),
      );
      setCharacter(matches.length === 1 ? matches[0].id : '');
      const typeName = b.data.typeName;
      const known = data.productTypes.find((t) =>
        typeName ? t.name === typeName : t.key === 'BADGE',
      );
      setTypeToCreate(!known && typeName ? typeName : '');
      setType(known?.key ?? (typeName ? 'new' : ''));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function exportReview() {
    const object = {
      typeName: type === 'new' ? typeToCreate : data.productTypes.find((t) => t.key === type)?.name,
      ip: ips.get(data.characters.find((c) => c.id === character)?.ipId ?? ''),
      character: data.characters.find((c) => c.id === character)?.name ?? '待选择',
      rows: rows.map((r) => ({
        ...r,
        detected: undefined,
        selected: undefined,
        error: undefined,
        result: undefined,
        done: undefined,
      })),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(object)], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = '图鉴复核.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const ready = rows.filter(
    (r) => r.selected && r.original && r.releaseDate && !r.done && !existing(r),
  );
  const invalidPage = ready.find(
    (r) => r.sourcePage?.trim() && !sourcePageHost(r.sourcePage.trim()),
  );
  async function publish() {
    if (!ready.length || !type || !character || busy || invalidPage) return;
    setBusy(true);
    let productType = type;
    if (type === 'new') {
      try {
        const response = await fetch('/api/commands', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key':
              'catalog-type-' + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
          },
          body: JSON.stringify({ operation: 'catalog.type', data: { name: typeToCreate } }),
        });
        const created = await response.json();
        if (!response.ok) throw Error(created.error);
        productType = created.key;
        setType(productType);
        setTypeToCreate('');
      } catch (e) {
        setMessage((e as Error).message);
        setBusy(false);
        return;
      }
    }
    let success = 0,
      failed = 0,
      skipped = 0;
    for (const row of ready) {
      setMessage('核对 ' + (success + failed + skipped + 1) + ' / ' + ready.length);
      try {
        const response = await fetch('/api/commands', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
              b.toString(16).padStart(2, '0'),
            ).join(''),
          },
          body: JSON.stringify({
            operation: 'catalog.import',
            data: {
              ...row,
              preview: undefined,
              detected: undefined,
              approved: true,
              characterId: character,
              productType,
            },
          }),
        });
        const body = await response.json();
        if (!response.ok) throw Error(body.error);
        if (body.existing) skipped++;
        else success++;
        change(row.id, { done: true, selected: false, result: body.existing ? '已有' : '已发布' });
      } catch (e) {
        failed++;
        change(row.id, { error: (e as Error).message });
      }
    }
    setMessage(
      '新增 ' +
        success +
        ' 款，已有 ' +
        skipped +
        ' 款，失败 ' +
        failed +
        ' 款。' +
        (failed ? '可重试失败项。' : ''),
    );
    try {
      await reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="batch-import">
      <summary>批量导入图鉴 · 核对与发布</summary>
      <fieldset disabled={busy}>
        <div className="batch-toolbar">
          <button type="button" onClick={() => void read()}>
            线上待补清单
          </button>
          {batches.length > 0 && (
            <select
              aria-label="打开线上批次"
              value=""
              onChange={(e) => {
                if (e.target.value) void read(e.target.value);
              }}
            >
              <option value="">按类型打开批次</option>
              {batches.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label} · {b.count} 款
                </option>
              ))}
            </select>
          )}
        </div>
        <p>
          也可打开本地清单。参考裁图仅供核对，发布前请确认原图使用权限和日期。未发布的修改请保存到本机。
        </p>
        <input
          aria-label="导入识别清单"
          type="file"
          accept=".json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void read(file);
            e.target.value = '';
          }}
        />
        {rows.length > 0 && (
          <>
            <div className="batch-toolbar">
              <button type="button" onClick={exportReview}>
                保存复核进度
              </button>
              <select
                aria-label="角色"
                value={character}
                onChange={(e) => setCharacter(e.target.value)}
              >
                <option value="">选择角色</option>
                {data.characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {ips.get(c.ipId)}
                  </option>
                ))}
              </select>
              <select aria-label="谷子类型" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">选择类型</option>
                <option value="">选择类型</option>
                {typeToCreate && <option value="new">{typeToCreate}（发布时新建）</option>}
                {data.productTypes.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="复核状态"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {['全部', '待复核', '待补图', '待补日期', '已有', '已发布', '失败'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  setRows(
                    rows.map((r) =>
                      displayed.includes(r) && !r.done && !existing(r) && r.original
                        ? { ...r, selected: true }
                        : r,
                    ),
                  )
                }
              >
                勾选当前有图款
              </button>
              <button
                type="button"
                onClick={() => setRows(rows.map((r) => ({ ...r, selected: false })))}
              >
                取消全选
              </button>
              <input
                type="date"
                aria-label="批量日期"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              <button
                disabled={!date}
                onClick={() =>
                  setRows(
                    rows.map((r) =>
                      r.selected && !r.done
                        ? { ...r, releaseDate: date, dateBasis: '人工核准' }
                        : r,
                    ),
                  )
                }
              >
                应用到勾选款
              </button>
            </div>
            <p>
              共 {rows.length} 款，按出现时间从新到旧排列。可补入 PNG、JPG 或
              WebP。轮廓外会变透明，挂链和异形款建议保留原样。
            </p>
            <div className="batch-rows">
              {displayed.map((r) => (
                <div key={r.id}>
                  <label>
                    <input
                      type="checkbox"
                      disabled={r.done || existing(r) || !r.original}
                      checked={!!r.selected}
                      onChange={(e) => change(r.id, { selected: e.target.checked })}
                    />
                    {r.id}
                  </label>

                  <OutlinePreview
                    src={r.original || r.preview}
                    outline={r.original ? r.outline : undefined}
                    alt="款式核对"
                    size={82}
                    onDetect={
                      r.original && !r.detected
                        ? (detected) => change(r.id, { detected })
                        : undefined
                    }
                  />
                  <div>
                    <input
                      aria-label="系列名"
                      disabled={r.done}
                      value={r.series}
                      onChange={(e) => change(r.id, { series: e.target.value })}
                    />
                    <input
                      aria-label="款式及尺寸"
                      disabled={r.done}
                      value={r.appearanceKey}
                      onChange={(e) => change(r.id, { appearanceKey: e.target.value })}
                    />
                    <input
                      aria-label="商品来源链接"
                      placeholder="商品来源链接（选填）"
                      type="url"
                      maxLength={2048}
                      disabled={r.done}
                      value={r.sourcePage ?? ''}
                      onChange={(e) => change(r.id, { sourcePage: e.target.value })}
                    />
                    {r.sourcePage && sourcePageHost(r.sourcePage) && (
                      <a target="_blank" rel="noopener noreferrer" href={r.sourcePage}>
                        查看商品来源 ↗
                      </a>
                    )}
                  </div>
                  <div>
                    <input
                      aria-label="出现日期"
                      disabled={r.done}
                      type="date"
                      value={r.releaseDate}
                      onChange={(e) =>
                        change(r.id, { releaseDate: e.target.value, dateBasis: '人工核准' })
                      }
                    />
                    {r.source ? (
                      <a href={r.source} target="_blank" rel="noreferrer">
                        {r.dateBasis || '来源'} ↗
                      </a>
                    ) : (
                      r.dateBasis
                    )}
                  </div>
                  <div>
                    {r.original && (
                      <OutlinePicker
                        outline={r.outline}
                        detected={r.detected}
                        disabled={r.done}
                        onChange={(outline) => change(r.id, { outline })}
                      />
                    )}
                    <div>
                      {state(r)} {r.error}
                    </div>
                    {!r.done && !r.original && (
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        aria-label="补充原图"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          if (f.size > 2300000) {
                            setMessage('单张图片须小于 2.3 MB');
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () =>
                            change(r.id, {
                              original: String(reader.result),
                              detected: undefined,
                              outline: undefined,
                              enhanced: undefined,
                              imageSource: '',
                            });
                          reader.readAsDataURL(f);
                        }}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
            {invalidPage && (
              <p role="alert">
                {invalidPage.id} 请填写 HTTPS 商品页面或公告链接，不能使用图片直链。
              </p>
            )}
            <button
              className="primary"
              type="button"
              disabled={!ready.length || !type || !character || !!invalidPage}
              onClick={publish}
            >
              已核准，{type === 'new' ? '新建「' + typeToCreate + '」并' : ''}发布 {ready.length} 款
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{message}</p>
    </details>
  );
}
