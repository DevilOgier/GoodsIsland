'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  imageChoices,
  reviewProblem,
  reviewPhotoUrl,
  trialPair,
  type ReviewPair,
  type ReviewItem,
  type ReviewNote,
  type ReviewIndex,
} from '@/catalog/review';
import { ReviewPhotos } from './review-photos';
import './catalog-review.css';

type Progress = Record<string, ReviewNote>;
const limit = 24;
function ReviewDetails({
  batch,
  row,
  note,
  onClose,
  onSave,
  pair,
  hasNext,
}: {
  batch: string;
  row: ReviewItem;
  note: ReviewNote;
  onClose: () => void;
  onSave: (next: ReviewNote, advance: boolean) => void;
  pair?: ReviewPair;
  hasNext: boolean;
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
  async function save(advance: boolean) {
    if (saving) return;
    const issue = reviewProblem(row, value, pair);
    if (issue) {
      setError(issue);
      return;
    }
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
      onSave(next, advance);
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
          void save((e.nativeEvent as SubmitEvent).submitter?.getAttribute('name') === 'next');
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
            {row.type} · {row.series} {!row.prompt && row.size && ' · ' + row.size}　
            {row.locations.join(' / ')}
          </p>
          <ReviewPhotos row={row} pair={pair} batch={batch} />
          {pair && (
            <div className="cr-pick">
              <strong>建议采用哪张商品图？</strong>
              {!pair.enhanced && <p>这款只有原图。</p>}
              <div className="cr-switch">
                {(['original', 'enhanced', 'replace'] as const).map((key) =>
                  key === 'enhanced' && !pair.enhanced ? null : (
                    <button
                      type="button"
                      key={key}
                      disabled={saving}
                      aria-pressed={value.image === key}
                      onClick={() => {
                        setError('');
                        setValue({
                          ...value,
                          image: key,
                          state:
                            key === 'replace'
                              ? 'hold'
                              : row.prompt && !value.decision
                                ? 'open'
                                : 'done',
                        });
                      }}
                    >
                      {imageChoices[key]}
                    </button>
                  ),
                )}
              </div>
            </div>
          )}
          {row.prompt && (
            <div className="cr-pick">
              <strong>{row.prompt.question}</strong>
              <div className="cr-switch">
                {row.prompt.options.map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    aria-pressed={value.decision === o.label}
                    disabled={saving}
                    onClick={() => {
                      setError('');
                      setValue({
                        ...value,
                        decision: o.label,
                        state:
                          pair && !value.image
                            ? 'open'
                            : value.image === 'replace'
                              ? 'hold'
                              : 'done',
                      });
                    }}
                  >
                    {o.label}
                    <small>{o.source}</small>
                  </button>
                ))}
                <button
                  type="button"
                  disabled={saving}
                  aria-pressed={value.state === 'hold' && !value.decision}
                  onClick={() => {
                    setError('');
                    setValue({ ...value, decision: undefined, state: 'hold' });
                  }}
                >
                  暂时无法判断<small>留待复查</small>
                </button>
              </div>
            </div>
          )}
          <label className="cr-notes">
            意见或纠错（选填）
            <textarea
              rows={2}
              disabled={saving}
              maxLength={1000}
              placeholder="例如，小字模糊、裁切不全、款式不符"
              value={value.note}
              onChange={(e) => setValue({ ...value, note: e.target.value })}
            />
          </label>
          <div className="cr-issue">
            <strong>
              {row.selection ? '隔离试导 · ' + reviewGroups[row.group] : reviewGroups[row.group]}
            </strong>
            <p>{row.reason}</p>
            {row.extra && <p>{row.extra}</p>}
            {row.clue && (
              <p>
                {row.selection ? '试导日期' : '日期线索'}　{row.clue}　{row.basis}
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
          </fieldset>
        </div>
        <div className="cr-bar">
          <small role="alert">{error || reviewStates[value.state] + ' · 仅保存意见，不换图'}</small>
          <div className="cr-switch">
            <button type="submit" className={hasNext ? '' : 'cr-primary'} disabled={saving}>
              {saving ? '保存中…' : '保存核对'}
            </button>
            {hasNext && (
              <button type="submit" name="next" className="cr-primary" disabled={saving}>
                保存并下一款
              </button>
            )}
          </div>
        </div>
      </form>
    </dialog>
  );
}

export default function CatalogReview({
  index,
  initial,
  matched,
}: {
  index: ReviewIndex;
  initial: Progress;
  matched: Record<string, ReviewPair>;
}) {
  const { rows, batch, character } = index;
  const [progress, setProgress] = useState(initial);
  const [active, setActive] = useState<ReviewItem>();
  const [group, setGroup] = useState('');
  const [scope, setScope] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState('');
  const start = useRef<HTMLDivElement>(null);
  const current = (row: ReviewItem) => progress[row.id] ?? emptyNote;
  const pairs = useMemo(
    () =>
      new Map(rows.map((r) => [r.id, r.catalogId ? matched[r.catalogId] : trialPair(batch, r)])),
    [batch, rows, matched],
  );
  const filters = [
    { key: '', label: '全部', test: () => true },
    { key: 'trial', label: '隔离试导', test: (r: ReviewItem) => !!r.selection },
    { key: 'enhanced', label: '有增强图', test: (r: ReviewItem) => !!pairs.get(r.id)?.enhanced },
    {
      key: 'only',
      label: '仅有原图',
      test: (r: ReviewItem) => !!pairs.get(r.id) && !pairs.get(r.id)?.enhanced,
    },
    { key: 'issue', label: '原核对清单', test: (r: ReviewItem) => r.group !== 'trial' },
    { key: 'prompt', label: '规格与分款', test: (r: ReviewItem) => !!r.prompt },
    {
      key: 'opinion',
      label: '有意见或选图',
      test: (r: ReviewItem) => !!(current(r).note || current(r).decision || current(r).image),
    },
    { key: 'replace', label: '需要换图', test: (r: ReviewItem) => current(r).image === 'replace' },
  ];
  const include = filters.find((f) => f.key === scope)!.test;
  const types = Array.from(new Set(rows.map((r) => r.type)));
  const done = rows.filter((row) => current(row).state === 'done').length;
  const search = query.trim().toLowerCase();
  const filtered = rows.filter(
    (r) =>
      include(r) &&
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
          current(r).decision,
          ...(r.prompt?.options.map((o) => o.label) ?? []),
          current(r).note,
        ]
          .join(' ')
          .toLowerCase()
          .includes(search)),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / limit));
  const number = Math.min(page, pages);
  const nextRow = active ? filtered[filtered.indexOf(active) + 1] : undefined;
  function reset() {
    setScope('');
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
        source: r.selection ? '试导库快照' : r.catalogId ? '原库' : '待补',
        inUse: pairs.get(r.id)?.selection,
        hasEnhanced: !!pairs.get(r.id)?.enhanced,
        suggestedImage: current(r).image && imageChoices[current(r).image!],
        confirmedOption: r.prompt?.options.find((o) => o.label === current(r).decision),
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
          <p>点开商品，放大对照小字和边缘，再选保留哪张图。每款都能留意见，保存不会替换商品图。</p>
        </div>
        <div>
          <strong>
            {done} <small>/ {rows.length} 款已核对</small>
          </strong>
          <progress max={rows.length} value={done} aria-label="核对进度" />
        </div>
      </section>
      <nav aria-label="按图片与核对范围筛选">
        {filters.map(({ key, label, test }) => (
          <button
            key={key}
            aria-pressed={key === scope}
            onClick={() => {
              reset();
              setScope(key === scope ? '' : key);
            }}
          >
            {label} {rows.filter(test).length}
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
          aria-label="核对分类"
          value={group}
          onChange={(e) => {
            setGroup(e.target.value);
            setPage(1);
          }}
        >
          <option value="">全部分类</option>
          {Object.entries(reviewGroups).map(([key, label]) => (
            <option key={key} value={key}>
              {label} {rows.filter((r) => include(r) && r.group === key).length}
            </option>
          ))}
        </select>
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
        {filtered.slice((number - 1) * limit, number * limit).map((r) => {
          const pair = pairs.get(r.id);
          const preview =
            r.photos.find((p) => p.file.includes('-thumb.')) ??
            r.photos.find((p) => p.file.includes('-guide.')) ??
            r.photos[0];
          const url =
            r.catalogId && pair
              ? pair[pair.selection]?.url
              : preview && reviewPhotoUrl(batch, preview.file);
          const feedback = current(r);
          return (
            <button
              className="cr-card"
              key={r.id}
              onClick={() => {
                setMessage('');
                setActive(r);
              }}
            >
              <span className="cr-art">
                {url ? (
                  <img src={url} loading="lazy" decoding="async" alt={r.title} />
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
              <span className="cr-badge">
                {pair
                  ? (r.catalogId ? '原库' : '试导') +
                    ' · 在用' +
                    (pair.selection === 'enhanced' ? '增强图' : '原图')
                  : reviewGroups[r.group]}
              </span>
              <span className="cr-reason">
                {[feedback.decision, feedback.image && imageChoices[feedback.image], feedback.note]
                  .filter(Boolean)
                  .join(' · ') ||
                  r.prompt?.question ||
                  (pair ? (pair.enhanced ? '原图与增强图可对照' : '仅有原图') : r.reason)}
              </span>
            </button>
          );
        })}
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
          key={active.id}
          pair={pairs.get(active.id)}
          hasNext={!!nextRow}
          batch={batch}
          row={active}
          note={current(active)}
          onClose={() => setActive(undefined)}
          onSave={(v, advance) => {
            setProgress((old) => ({ ...old, [active.id]: v }));
            setActive(advance ? nextRow : undefined);
            if (advance && nextRow) {
              const remains =
                (!status || v.state === status) && (scope !== 'replace' || v.image === 'replace');
              setPage(Math.floor((filtered.indexOf(nextRow) - (remains ? 0 : 1)) / limit) + 1);
            }
            setMessage('已保存 ' + active.id);
          }}
        />
      )}
    </main>
  );
}
