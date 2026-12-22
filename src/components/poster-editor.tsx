'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Palette, Plus, Save } from 'lucide-react';
import type { Product, Snapshot } from './types';
import { posterImageTargets, renderPoster, templates } from '@/poster/renderer';
import type { PosterData, PosterItemData } from '@/poster/renderer';
import {
  clearPosterCache,
  cachePosterExport,
  embedPosterFonts,
  getCachedPosterExport,
  getExportImage,
  mapWithConcurrency,
  posterFontCss,
} from '@/poster/assets';
import { preparePreviewFonts } from '@/poster/preview-fonts';
import { posterTemplateRegistry, posterTemplates } from '@/poster/registry';
import type { PosterRenderOptions, PosterType } from '@/poster/types';
import { resolveOptions } from '@/poster/utils';
import { makePosterItem, posterPrefill } from '@/domain/poster-prefill';
import ProductPicker from './product-picker';
import { TemplateSelector } from './poster/template-selector';
import { PosterPreview } from './poster/poster-preview';
import { PosterItemList } from './poster/poster-item-list';

import { MAX_SELECTION, previewUrl, refreshItems, tradePages, validateTrade } from '@/poster/trade';
import { requiresSheet } from '@/poster/trade-cards';
import '../styles/trade.css';

function downloadPoster(blob: Blob, format: 'png' | 'jpeg', type: 'SALE' | 'WANTED', page: number) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `谷屿-${type === 'SALE' ? '出物' : '收物'}${page ? '-' + page : ''}.${format === 'jpeg' ? 'jpg' : format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

type Draft = PosterData & {
  config: PosterRenderOptions;
  automatic?: boolean;
  historical?: boolean;
  selectionKey?: string;
  restored?: boolean;
};
function blank(type: PosterType, items: PosterItemData[] = []): Draft {
  return {
    title: type === 'WANTED' ? '收一些心动收藏' : '出一些心动收藏',
    type,
    items,
    version: 3,
    template: 'polaroid',
    ratio: '1:1',
    automatic: true,
    config: { ...posterTemplates[0].defaultOptions, layout: items.length > 4 ? 'sheet' : 'cards' },
  };
}
function groupTitle(data: Snapshot, items: PosterItemData[], type: PosterType): Partial<Draft> {
  const byId = new Map(data.products.map((p) => [p.id, p]));
  const first = byId.get(items[0]?.productId);
  if (!first) return {};
  const same = items.every((i) => {
    const p = byId.get(i.productId);
    return (
      p?.series.characterId === first.series.characterId && p?.productType === first.productType
    );
  });
  const title =
    (type === 'SALE' ? '出 · ' : '收 · ') + first.series.character.name + first.typeDefinition.name;
  const shorten = same && title.length <= 24;
  return {
    title: shorten ? title : undefined,
    items: items.map((i) => {
      const p = byId.get(i.productId);
      if (!p) return i;
      const variant = p.appearanceKey !== 'default' ? ' · ' + p.appearanceKey : '';
      return { ...i, caption: shorten ? p.series.name + variant : p.name + variant };
    }),
  };
}
function restore(key: string, type: PosterType) {
  try {
    const raw = localStorage.getItem(key + type);
    if (raw) {
      const draft = JSON.parse(raw) as Draft;
      if (
        draft.type === type &&
        Array.isArray(draft.items) &&
        posterTemplateRegistry.has(draft.template) &&
        draft.config
      )
        return draft;
    }
  } catch {}
  return blank(type);
}
function readSelection(key: string) {
  try {
    return /^selection-\d+$/.test(key) ? (sessionStorage.getItem(key) ?? '') : '';
  } catch {
    return '';
  }
}

export default function PosterEditor({
  data,
  onSaved,
  source,
  sourceId,
  userId,
  selection,
}: {
  data: Snapshot;
  onSaved: () => Promise<void>;
  source?: string;
  sourceId?: string;
  selection?: string;
  userId: string;
}) {
  const storageKey = 'goodsisland.trade.v1.' + userId + '.';
  // Direct links (e.g. one listing) have no selection ID. Remember this navigation
  // on its history entry, so a reload doesn't replace edits with the original order.
  const [entry] = useState<string | undefined>(() => {
    if (!source || selection || typeof window === 'undefined') return selection;
    const previous = window.history.state?.tradeEntry;
    return previous?.url === window.location.href && previous?.userId === userId
      ? previous.key
      : 'direct-' + Date.now();
  });
  useEffect(() => {
    if (source && entry && !selection) {
      window.history.replaceState(
        {
          ...window.history.state,
          tradeEntry: { key: entry, url: window.location.href, userId },
        },
        '',
      );
    }
  }, [source, entry, selection, userId]);
  const [drafts, setDrafts] = useState(() => {
    const loaded = { SALE: restore(storageKey, 'SALE'), WANTED: restore(storageKey, 'WANTED') };
    if (source) {
      const pre = posterPrefill(data, source, selection ? readSelection(selection) : sourceId);
      if (!entry || loaded[pre.type].selectionKey !== entry) {
        const picked = blank(pre.type, pre.items);
        picked.selectionKey = entry;
        if (pre.items.length) {
          const common = groupTitle(data, pre.items, pre.type);
          picked.title = common.title ?? picked.title;
          picked.items = common.items ?? pre.items;
        }
        if (requiresSheet(picked)) picked.config.layout = 'sheet';
        if (pre.items.length > 0 || !loaded[pre.type].items.length) loaded[pre.type] = picked;
        else loaded[pre.type].restored = true;
      }
    }
    return loaded;
  });
  const [type, setType] = useState<PosterType>(
    source === 'wanted' || source === 'catalog' ? 'WANTED' : 'SALE',
  );
  const draft = drafts[type];
  const { title, items, template, config, ratio, historical } = draft;
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [currentPage, setPage] = useState(0);
  const [fontState, setFontState] = useState({ key: '', error: '' });
  const [fontRetry, setFontRetry] = useState(0);
  const [stored, setStored] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => () => clearPosterCache(), [userId]);
  useEffect(() => {
    if (
      historical ||
      draft.restored ||
      !draft.config.layout ||
      (selection && !draft.items.length && !readSelection(selection))
    )
      return;
    try {
      localStorage.setItem(storageKey + type, JSON.stringify(draft));
    } catch {
      queueMicrotask(() => setStored(false));
    }
  }, [storageKey, draft, type, historical, selection]);
  function change(patch: Partial<Draft>) {
    setStatus('');
    setDrafts((d) => {
      const curr = d[type];
      const next = { ...curr, ...patch, historical: false, restored: false };
      if (patch.title !== undefined && curr.title !== patch.title && !patch.items) {
        const byId = new Map(data.products.map((p) => [p.id, p]));
        next.items = curr.items.map((i) => {
          const p = byId.get(i.productId);
          return p ? { ...i, caption: makePosterItem(p).caption } : i;
        });
      }
      if (!curr.config.layout) {
        const target = posterTemplateRegistry.get(next.template) ?? posterTemplates[0];
        next.template = target.id;
        next.version = 3;
        next.config = {
          ...target.defaultOptions,
          ...patch.config,
          layout: patch.config?.layout ?? 'cards',
        };
        next.automatic = !patch.config?.layout;
      }
      if (next.automatic)
        next.config = {
          ...next.config,
          layout: next.items.length > 4 || requiresSheet(next) ? 'sheet' : 'cards',
        };
      return { ...d, [type]: next };
    });
  }
  const selected = new Set(items.map((i) => i.productId));
  const held = new Set(data.inventory.filter((i) => i.currentQuantity > 0).map((i) => i.productId));
  const allowedIds = data.products
    .filter((p) => !selected.has(p.id) && (type === 'WANTED' || held.has(p.id)))
    .map((p) => p.id);
  function add(values: Product[]) {
    if (items.length + values.length > MAX_SELECTION) {
      setStatus('一次最多 200 款，请缩小选择范围');
      setPicking(false);
      return;
    }
    const added = [...items, ...values.map(makePosterItem)];
    const common = groupTitle(data, added, type);
    const generated = title === blank(type).title || title === groupTitle(data, items, type).title;
    change(
      generated
        ? { ...common, items: common.items ?? added, title: common.title ?? blank(type).title }
        : { items: added },
    );
    setPicking(false);
  }
  const pages = useMemo(() => tradePages(draft), [draft]);
  const page = Math.min(currentPage, pages.length - 1);
  const rendered = useMemo(() => {
    try {
      const current = pages[page];
      return {
        svg: renderPoster({
          ...current,
          items: current.items.map((i) => ({ ...i, image: previewUrl(i) })),
        }),
        error: '',
      };
    } catch (error) {
      return { svg: '', error: items.length ? (error as Error).message : '从喜欢的系列里挑几款吧' };
    }
  }, [pages, page, items.length]);
  const fontText = useMemo(() => rendered.svg.replace(/<[^>]*>/g, ''), [rendered.svg]);
  const fontKey = template + '|' + fontText;
  const needsSheet = config.layout === 'cards' && requiresSheet(draft);
  const blocked = busy || !rendered.svg || !title.trim() || needsSheet;
  useEffect(() => {
    let cancelled = false;
    const roles = posterTemplateRegistry.get(template)?.previewFonts ?? ['sans'];
    const ready = () => {
      if (!cancelled) setFontState({ key: fontKey, error: '' });
    };
    if (fontText)
      void preparePreviewFonts(roles, fontText, template, ready).catch((e: Error) => {
        if (!cancelled) setFontState({ key: fontKey, error: e.message });
      });
    return () => {
      cancelled = true;
    };
  }, [fontKey, fontText, template, fontRetry]);
  async function getLiveTrade(selectedItems = items) {
    if (selectedItems.length > 500) throw Error('超过 500 款，请缩小范围');
    const response = await fetch('/api/posters/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, ids: selectedItems.map((i) => i.productId) }),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    return result as Pick<Snapshot, 'products' | 'inventory' | 'listings' | 'wanted'>;
  }
  async function exportImage(format: 'png' | 'jpeg') {
    setBusy(true);
    setStatus('正在准备导出图片...');
    const totalStart = performance.now();
    const timings = {
      prepareImages: 0,
      imageDownload: 0,
      imageResize: 0,
      imageToDataURL: 0,
      fontPrepare: 0,
      svgGenerate: 0,
      svgToImage: 0,
      canvasDraw: 0,
      canvasEncode: 0,
      totalExport: 0,
    };
    let cacheHit = false;
    try {
      const exportData = pages[page];
      const live = await getLiveTrade(exportData.items);
      validateTrade(exportData, live, historical);
      const cacheKey = JSON.stringify([userId, format, exportData]);
      const cachedPoster = getCachedPosterExport(cacheKey);
      if (cachedPoster) {
        cacheHit = true;
        downloadPoster(cachedPoster, format, type, pages.length > 1 ? page + 1 : 0);
        setStatus('海报已导出');
        return;
      }

      const activeTemplate = posterTemplateRegistry.get(template);
      const exportFonts = activeTemplate?.exportFonts ?? ['sans'];
      const targets = posterImageTargets(exportData);
      const imageStart = performance.now();
      const imagesPromise = mapWithConcurrency(exportData.items, 2, async (item) => {
        if (!item.exportAssetId) throw Error(item.name + ' 缺图');
        const target = targets.get(item.productId);
        if (!target) throw Error('无法计算素材位置');
        try {
          const prepared = await getExportImage(
            item.exportAssetId,
            target.displayWidth,
            target.displayHeight,
            exportData.config?.layout === 'sheet' ? 1.5 : 2,
          );
          return { item: { ...item, image: prepared.dataUrl }, metrics: prepared.metrics };
        } catch {
          throw new Error(`“${item.name}”高清图加载失败，请稍后重试`);
        }
      }).then((prepared) => {
        timings.prepareImages = performance.now() - imageStart;
        for (const result of prepared) {
          if (!result.metrics) continue;
          timings.imageDownload += result.metrics.imageDownload;
          timings.imageResize += result.metrics.imageResize;
          timings.imageToDataURL += result.metrics.imageToDataURL;
        }
        return prepared.map((result) => result.item);
      });
      const fontStart = performance.now();
      const fontsPromise = posterFontCss(exportFonts, fontText, template).then((value) => {
        timings.fontPrepare = performance.now() - fontStart;
        return value;
      });
      const [exportItems, embeddedFontCss] = await Promise.all([imagesPromise, fontsPromise]);

      setStatus('正在生成海报...');
      const renderStart = performance.now();
      const svg = embedPosterFonts(
        renderPoster({
          ...exportData,
          items: exportItems,
        }),
        embeddedFontCss,
      );
      timings.svgGenerate = performance.now() - renderStart;

      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      try {
        const image = new Image();
        const decodeStart = performance.now();
        await new Promise<void>((resolve, reject) => {
          image.onload = () => resolve();
          image.onerror = () => reject(new Error('海报渲染失败'));
          image.src = url;
        });
        timings.svgToImage = performance.now() - decodeStart;

        const drawStart = performance.now();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('浏览器无法创建海报画布');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0);
        timings.canvasDraw = performance.now() - drawStart;
        const blobStart = performance.now();
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (value) => (value ? resolve(value) : reject(new Error('图片导出失败'))),
            `image/${format}`,
            0.95,
          ),
        );
        timings.canvasEncode = performance.now() - blobStart;
        canvas.width = 1;
        canvas.height = 1;
        cachePosterExport(cacheKey, blob);
        downloadPoster(blob, format, type, pages.length > 1 ? page + 1 : 0);
        setStatus('海报已导出');
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      timings.totalExport = performance.now() - totalStart;
      if (process.env.NODE_ENV !== 'production') {
        console.info('[poster-export]', { ...timings, cacheHit });
      }
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      if (items.length > MAX_SELECTION) throw Error('作品集每份最多 200 款，请缩小选择范围');
      validateTrade(draft, data);
      const response = await fetch('/api/posters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          type,
          items,
          ratio,
          template,
          templateConfig: config,
          templateVersion: draft.version,
          userId,
        }),
      });
      const res = await response.json();
      if (!response.ok) throw Error(res.error);
      await onSaved();
      setStatus('已保存整份清单，共 ' + items.length + ' 款');
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function sync() {
    setBusy(true);
    try {
      const live = await getLiveTrade();
      const updated = refreshItems(items, type, live);
      change({ items: updated });
      setRevision((n) => n + 1);
      setStatus('已更新图片和数量，移除 ' + (items.length - updated.length) + ' 款失效商品');
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copyList() {
    const message = [
      title,
      config.message,
      ...items.map((i, n) =>
        [
          String(n + 1).padStart(2, '0'),
          i.caption || i.name,
          (type === 'SALE' ? '余 ' : '求 ') + i.quantity,
          config.priceStyle === 'PRICE_HIDDEN'
            ? ''
            : i.price
              ? (type === 'SALE' ? '¥' : '心理价 ¥') + i.price
              : type === 'SALE'
                ? '欢迎询价'
                : '欢迎带价',
          config.showNote === false ? '' : i.note,
        ]
          .filter(Boolean)
          .join('　'),
      ),
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(message);
      setStatus('已复制公开清单');
    } catch {
      window.prompt('复制清单', message);
    }
  }
  function open(p: Snapshot['posters'][number]) {
    const conf = (p.templateConfig ?? {}) as Partial<PosterRenderOptions>;
    const defaults =
      posterTemplateRegistry.get(p.template.key)?.defaultOptions ??
      posterTemplates[0].defaultOptions;
    const next: Draft = {
      type: p.type as PosterType,
      title: p.title,
      ratio: p.ratio,
      version: p.template.version,
      template: p.template.key,
      historical: true,
      config: { ...resolveOptions(defaults, conf), layout: conf?.layout, message: conf?.message },
      items: [...p.items]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((i) => {
          const snap = i.productSnapshot as { name: string; caption?: string; listingId?: string };
          return {
            name: snap.name,
            caption: snap.caption,
            listingId: snap.listingId,
            productId: i.productId,
            quantity: i.quantity,
            price: i.price ?? '',
            note: i.note,
            exportAssetId: i.imageAssetId ?? undefined,
          };
        }),
    };
    setDrafts((d) => ({ ...d, [next.type]: next }));
    setPage(0);
    setType(next.type);
    setStatus('正在查看原作品，库存可能已变化。编辑前可同步最新资料。');
    setRevision((n) => n + 1);
  }
  return (
    <>
      <div className="page-intro">
        <span className="eyebrow">GOODS ISLAND　/　STUDIO</span>
        <h1>
          海报工坊 <Palette size={27} />
        </h1>
        <p>选好谷子，写下这次的收出条件。</p>
      </div>
      <div className="poster-workspace trade-studio">
        <fieldset className="poster-settings" disabled={busy}>
          <h3>01 / 想做哪一种？</h3>
          <div className="segmented">
            {(['SALE', 'WANTED'] as const).map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={type === k}
                className={type === k ? 'selected' : ''}
                onClick={() => {
                  if (k !== type) {
                    setType(k);
                    setStatus('');
                    setPage(0);
                  }
                }}
              >
                {k === 'SALE' ? '出物图' : '收物图'}
              </button>
            ))}
          </div>
          <label>
            海报标题
            <input
              value={title}
              maxLength={24}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <label>
            全图说明
            <input
              value={config.message ?? ''}
              placeholder="选填，例如邮费另计，可合并"
              maxLength={80}
              onChange={(e) => change({ config: { ...config, message: e.target.value } })}
            />
          </label>
          <small>
            {stored
              ? '按账号保存在此设备，收物和出物各保留一份草稿'
              : '本机暂时不能保存草稿，请保存到作品集'}
          </small>
          <h3>02 / 放进你的喜欢</h3>
          <button type="button" className="poster-picker-button" onClick={() => setPicking(true)}>
            <Plus size={16} /> 从系列图鉴多选
          </button>
          {draft.restored ? (
            <p role="status">本次选择已失效或没有可用款式，当前显示上次的草稿。</p>
          ) : (
            source && <p className="muted">仅带入可用款式，私人笔记不会公开。</p>
          )}
          <PosterItemList
            key={type + revision}
            items={items}
            wanted={type === 'WANTED'}
            onChange={(v) => change({ items: v })}
          />
          {items.length > 0 && (
            <div className="trade-actions">
              <button type="button" onClick={sync}>
                同步最新图片和余量
              </button>
              <button type="button" onClick={copyList}>
                复制公开清单
              </button>
              <a href="#trade-preview">看预览 ↓</a>
            </div>
          )}
          <TemplateSelector
            ratio={ratio}
            template={template}
            config={config}
            onRatioChange={(r) => {
              change({ ratio: r, automatic: false, config: { ...config, layout: 'cards' } });
              setPage(0);
            }}
            onTemplateChange={(key) => {
              const t = posterTemplateRegistry.get(key);
              if (t)
                change({
                  template: key,
                  version: 3,
                  config: {
                    ...t.defaultOptions,
                    message: config.message,
                    layout: config.layout ?? 'cards',
                  },
                });
            }}
            onConfigChange={(v) => {
              change({
                config: v,
                automatic: v.palette !== config.palette ? draft.automatic : false,
              });
              setPage(0);
            }}
          />
          {config.layout === 'sheet' && <small>按两列生成长图，自动给每一行留足文字空间。</small>}
          {needsSheet && (
            <p className="notice">
              有长款名、长备注或全图说明，请使用长图以保留全部文字。
              <button onClick={() => change({ config: { ...config, layout: 'sheet' } })}>
                切换长图
              </button>
            </p>
          )}
          <p className="muted">生成图片不会挂出、卖出或扣减库存。</p>
          <button type="button" disabled={blocked || historical} onClick={save}>
            <Save size={16} /> 保存到作品集
          </button>
        </fieldset>
        <div id="trade-preview">
          {fontState.key === fontKey && fontState.error && (
            <button onClick={() => setFontRetry((n) => n + 1)}>重试加载字体</button>
          )}
          {pages.length > 1 && (
            <nav className="trade-pages">
              <button disabled={busy || page === 0} onClick={() => setPage(page - 1)}>
                上一张
              </button>
              <span>
                第 {page + 1} / {pages.length} 张 · 此张 {pages[page].items.length} 款
              </span>
              <button
                disabled={busy || page === pages.length - 1}
                onClick={() => setPage(page + 1)}
              >
                下一张
              </button>
            </nav>
          )}
          <PosterPreview
            svg={rendered.svg}
            error={rendered.error}
            ratio={config.layout === 'sheet' ? '长图' : ratio}
            templateLabel={templates[template]?.label ?? '历史模板'}
            status={status || (fontState.key === fontKey ? fontState.error : '')}
          >
            <button className="primary" disabled={blocked} onClick={() => exportImage('png')}>
              <Download size={16} />
              {busy ? '处理中…' : pages.length > 1 ? '本张 PNG' : '导出 PNG'}
            </button>
            <button disabled={blocked} onClick={() => exportImage('jpeg')}>
              {pages.length > 1 ? '本张 JPG' : '导出 JPG'}
            </button>
          </PosterPreview>
        </div>
      </div>
      {picking && (
        <ProductPicker
          data={data}
          allowedIds={allowedIds}
          onSelect={(p) => add([p])}
          onBatch={add}
          onClose={() => setPicking(false)}
        />
      )}
      <section className="section-heading">
        <h2>我的作品集</h2>
        <span>{data.posters.length} 份</span>
      </section>
      <div className="saved-posters">
        {data.posters.map((p) => (
          <button disabled={busy} key={p.id} onClick={() => open(p)}>
            <Palette size={20} />
            <strong>{p.title}</strong>
            <small>
              {(p.templateConfig as Partial<PosterRenderOptions>)?.layout === 'sheet'
                ? '长图'
                : p.ratio}{' '}
              · {p.items.length} 款
            </small>
          </button>
        ))}
      </div>
    </>
  );
}
