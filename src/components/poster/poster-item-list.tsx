'use client';
import { useState } from 'react';
import { ChevronUp, ChevronDown, X } from 'lucide-react';
import type { PosterItemData } from '@/poster/types';
import { previewUrl } from '@/poster/trade';

export function PosterItemList({
  items,
  onChange,
  wanted,
}: {
  items: PosterItemData[];
  onChange: (items: PosterItemData[]) => void;
  wanted: boolean;
}) {
  const [batch, setBatch] = useState('');
  function move(i: number, delta: number) {
    const copy = items.slice();
    copy.splice(i + delta, 0, ...copy.splice(i, 1));
    onChange(copy);
  }
  return (
    <>
      {items.length > 1 && (
        <div className="poster-batch">
          <strong>已选 {items.length} 款</strong>
          <input
            aria-label="批量单价"
            placeholder="统一单价"
            value={batch}
            inputMode="decimal"
            onChange={(e) => setBatch(e.target.value)}
          />
          <button
            type="button"
            disabled={!/^\d{1,16}(\.\d{1,2})?$/.test(batch)}
            onClick={() => onChange(items.map((i) => ({ ...i, price: batch })))}
          >
            应用到全部
          </button>
        </div>
      )}
      {items.map((item, index) => {
        const change = (patch: Partial<PosterItemData>) =>
          onChange(items.map((v, i) => (i === index ? { ...v, ...patch } : v)));
        const label = String(index + 1).padStart(2, '0');
        return (
          <article className="trade-row" key={item.productId}>
            <div className="trade-row-top">
              <span className="poster-item__art">
                {previewUrl(item) ? (
                  <img loading="lazy" decoding="async" src={previewUrl(item)} alt="" />
                ) : (
                  <small>缺图</small>
                )}
              </span>
              <strong>
                {label}　{item.caption || item.name}
              </strong>
              <button
                type="button"
                aria-label={'上移 ' + label}
                disabled={!index}
                onClick={() => move(index, -1)}
              >
                <ChevronUp size={17} />
              </button>
              <button
                type="button"
                aria-label={'下移 ' + label}
                disabled={index === items.length - 1}
                onClick={() => move(index, 1)}
              >
                <ChevronDown size={17} />
              </button>
              <button
                type="button"
                aria-label={'移除 ' + label}
                onClick={() => onChange(items.filter((_, i) => i !== index))}
              >
                <X size={17} />
              </button>
            </div>
            <div className="trade-fields">
              <label>
                {wanted ? '求收' : '出物'}数量
                <Quantity value={item.quantity} onChange={(quantity) => change({ quantity })} />
              </label>
              <label>
                {wanted ? '心理价' : '单价'}
                <PriceInput value={item.price} onChange={(v) => change({ price: v })} />
              </label>
              <label>
                公开备注
                <input
                  placeholder="如仅打包、需原袋"
                  maxLength={80}
                  value={item.note}
                  onChange={(e) => change({ note: e.target.value })}
                />
              </label>
            </div>
          </article>
        );
      })}
    </>
  );
}
function PriceInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const raw = draft ?? value;
  const valid = /^(\d{1,16}(\.\d{1,2})?)?$/.test(raw);
  return (
    <>
      <input
        type="text"
        inputMode="decimal"
        placeholder="可议"
        aria-invalid={!valid}
        value={raw}
        onChange={(e) => {
          const s = e.target.value.replace('。', '.');
          setDraft(s);
          if (/^(\d{1,16}(\.\d{1,2})?)?$/.test(s)) onChange(s);
        }}
        onBlur={() => {
          if (/^\d{1,16}\.$/.test(raw)) onChange(raw.slice(0, -1));
          setDraft(null);
        }}
      />
      {!valid && <small>请填完整单价，最多两位小数</small>}
    </>
  );
}
function Quantity({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const raw = draft ?? String(value);
  const valid = /^\d+$/.test(raw) && Number(raw) > 0 && Number(raw) <= 100000;
  return (
    <>
      <input
        type="text"
        inputMode="numeric"
        value={raw}
        aria-invalid={!valid}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          if (/^\d+$/.test(v) && Number(v) > 0 && Number(v) <= 100000) onChange(Number(v));
        }}
        onBlur={() => setDraft(null)}
      />
      {!valid && <small>请输入 1 到 100000，未填会恢复上次有效值</small>}
    </>
  );
}
