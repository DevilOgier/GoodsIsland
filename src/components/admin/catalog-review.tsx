'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ImageOff,
  Search,
  X,
} from 'lucide-react';
import {
  emptyNote,
  reviewStates,
  reviewGroups,
  type ReviewItem,
  type ReviewNote,
  type ReviewIndex,
} from '@/catalog/review';
import './catalog-review.css';

type Progress = Record<string, ReviewNote>;
const limit = 24;
const photoUrl = (batch: string, file: string) =>
  '/api/catalog-review?batch=' + batch + '&file=' + file;
function ReviewDetails({
  batch,
  row,
  note,
  onClose,
  onSave,
}: {
  batch: string;
  row: ReviewItem;
  note: ReviewNote;
  onClose: () => void;
  onSave: (next: ReviewNote) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(note);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function dismiss() {
    if (
      !saving &&
      (JSON.stringify(note) === JSON.stringify(value) || confirm('放弃还没保存的核对内容？'))
    )
      onClose();
  }
  async function save() {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const next = { ...value, url: value.url.trim() };
      const response = await fetch('/api/catalog-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batch, id: row.id, value: next }),
      });
      if (!response.ok) throw Error((await response.json()).error || '保存失败');
      onSave(next);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }
  return (
    <dialog
      className="cr-detail"
      ref={ref}
      aria-labelledby="cr-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="cr-bar">
          <h2 id="cr-title">{row.title}</h2>
          <button type="button" disabled={saving} aria-label="关闭" onClick={dismiss}>
            <X size={18} />
          </button>
        </div>
        <div className="cr-body">
          <p>
            {row.type} · {row.series} {row.size && ' · ' + row.size}　{row.locations.join(' / ')}
          </p>
          {row.photos.length > 0 ? (
            <div className="cr-photos">
              {row.photos.map((p) => (
                <a
                  key={p.file}
                  href={photoUrl(batch, p.file)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img src={photoUrl(batch, p.file)} decoding="async" alt={p.label} />
                  {p.label} ↗
                </a>
              ))}
            </div>
          ) : (
            <p>原格暂无商品图，请参考下方来源。</p>
          )}
          <div className="cr-issue">
            <strong>{reviewGroups[row.group]}</strong>
            <p>{row.reason}</p>
            {row.extra && <p>{row.extra}</p>}
            {row.clue && (
              <p>
                日期线索　{row.clue}　{row.basis}
              </p>
            )}
          </div>
          {!!row.links.length && (
            <div className="cr-links">
              {row.links.map((link) => (
                <a key={link.url} href={link.url} rel="noreferrer noopener" target="_blank">
                  {link.label} · {new URL(link.url).hostname} <ArrowUpRight size={15} />
                </a>
              ))}
            </div>
          )}
          <fieldset disabled={saving}>
            <legend>我的核对记录</legend>
            <label>
              核对状态
              <select
                value={value.state}
                onChange={(e) =>
                  setValue({ ...value, state: e.target.value as ReviewNote['state'] })
                }
              >
                {Object.entries(reviewStates).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              确认日期（选填）
              <input
                type="date"
                value={value.date}
                onChange={(e) => setValue({ ...value, date: e.target.value })}
              />
            </label>
            <label>
              补充链接（选填）
              <input
                type="url"
                pattern="https://.+"
                placeholder="https://"
                maxLength={4096}
                value={value.url}
                onChange={(e) => setValue({ ...value, url: e.target.value })}
              />
            </label>
            <label>
              核对备注（选填）
              <textarea
                rows={3}
                maxLength={1000}
                placeholder="例如，近景与远景需要分成两款"
                value={value.note}
                onChange={(e) => setValue({ ...value, note: e.target.value })}
              />
            </label>
          </fieldset>
        </div>
        <div className="cr-bar">
          <small role="alert">{error || '只保存核对记录，不改动正式图鉴。'}</small>
          <button className="cr-primary" disabled={saving}>
            {saving ? '正在保存…' : '保存核对'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function CatalogReview({
  index,
  initial,
}: {
  index: ReviewIndex;
  initial: Progress;
}) {
  const { rows, batch, character } = index;
  const [progress, setProgress] = useState(initial);
  const [active, setActive] = useState<ReviewItem>();
  const [group, setGroup] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState('');
  const start = useRef<HTMLDivElement>(null);
  const current = (row: ReviewItem) => progress[row.id] ?? emptyNote;
  const types = Array.from(new Set(rows.map((r) => r.type)));
  const done = rows.filter((row) => current(row).state === 'done').length;
  const search = query.trim().toLowerCase();
  const filtered = rows.filter(
    (r) =>
      (!group || r.group === group) &&
      (!type || r.type === type) &&
      (!status || current(r).state === status) &&
      (!search ||
        [
          r.id,
          ...r.locations,
          r.series,
          r.title,
          r.type,
          r.size,
          r.reason,
          r.extra,
          current(r).note,
        ]
          .join(' ')
          .toLowerCase()
          .includes(search)),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / limit));
  const number = Math.min(page, pages);
  function reset() {
    setType('');
    setQuery('');
    setGroup('');
    setStatus('');
    setPage(1);
  }
  function go(n: number) {
    setPage(n);
    start.current?.scrollIntoView({ block: 'start' });
  }
  function download() {
    const result = {
      batch,
      character,
      rows: rows.map((r) => ({
        id: r.id,
        title: r.title,
        type: r.type,
        group: reviewGroups[r.group],
        review: current(r),
      })),
    };
    const a = document.createElement('a');
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }),
    );
    a.href = url;
    a.download = character + '-核对记录.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <main className="cr-page">
      <header className="cr-bar">
        <Link href="/admin">
          <ArrowLeft size={17} />
          图鉴管理
        </Link>
        <button onClick={download}>
          <Download size={15} />
          导出核对记录
        </button>
      </header>
      <section className="cr-intro">
        <div>
          <small>{character}　/　管理员专用</small>
          <h1>图鉴核对清单</h1>
          <p>点开图片对照来源，补充日期、链接或备注。核对记录随管理员账号保存，不会发布商品。</p>
        </div>
        <div>
          <strong>
            {done} <small>/ {rows.length} 款已核对</small>
          </strong>
          <progress max={rows.length} value={done} aria-label="核对进度" />
        </div>
      </section>
      <nav aria-label="按核对原因筛选">
        <button
          aria-pressed={!group}
          onClick={() => {
            setGroup('');
            setPage(1);
          }}
        >
          全部 {rows.length}
        </button>
        {Object.entries(reviewGroups).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={key === group}
            onClick={() => {
              setGroup(key === group ? '' : key);
              setPage(1);
            }}
          >
            {label} {rows.filter((row) => row.group === key).length}
          </button>
        ))}
      </nav>
      <div className="cr-tools" ref={start}>
        <label>
          <Search size={17} />
          <input
            type="search"
            aria-label="搜索核对清单"
            placeholder="搜索名称、系列、编号、备注"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <select
          aria-label="周边类型"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
        >
          <option value="">全部类型</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label="核对状态"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">全部状态</option>
          {Object.entries(reviewStates).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="cr-bar">
        <span>共 {filtered.length} 款</span>
        <span role="status">{message}</span>
        <button onClick={reset}>重置筛选</button>
      </div>
      <div className="cr-grid">
        {filtered.slice((number - 1) * limit, number * limit).map((r) => (
          <button
            className="cr-card"
            key={r.id}
            onClick={() => {
              setMessage('');
              setActive(r);
            }}
          >
            <span className="cr-art">
              {r.photos[0] ? (
                <img
                  src={photoUrl(batch, r.photos[0].file)}
                  loading="lazy"
                  decoding="async"
                  alt={r.title}
                />
              ) : (
                <>
                  <ImageOff size={20} /> 暂无商品图
                </>
              )}
              {current(r).state !== 'open' && (
                <span>
                  {current(r).state === 'done' && <Check size={14} />}
                  {reviewStates[current(r).state]}
                </span>
              )}
            </span>
            <small>
              {r.type} · {r.id}
            </small>
            <strong>{r.title}</strong>
            <span className="cr-badge">{reviewGroups[r.group]}</span>
            <span className="cr-reason">{r.reason}</span>
          </button>
        ))}
      </div>
      {!filtered.length ? (
        <p>没有符合条件的商品，试试重置筛选。</p>
      ) : (
        <footer>
          <button disabled={number === 1} onClick={() => go(number - 1)}>
            <ChevronLeft size={16} />
            上一页
          </button>
          <span>
            {number} / {pages}
          </span>
          <button disabled={number === pages} onClick={() => go(number + 1)}>
            下一页
            <ChevronRight size={16} />
          </button>
        </footer>
      )}
      {active && (
        <ReviewDetails
          batch={batch}
          row={active}
          note={current(active)}
          onClose={() => setActive(undefined)}
          onSave={(v) => {
            setProgress((old) => ({ ...old, [active.id]: v }));
            setActive(undefined);
            setMessage('已保存 ' + active.id);
          }}
        />
      )}
    </main>
  );
}
