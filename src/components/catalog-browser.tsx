'use client';
import { useMemo, useState } from 'react';
import { Boxes, ChevronLeft, Layers3, PackageOpen, Shapes } from 'lucide-react';
import CollectionGallery, { type GalleryItem } from './collection-gallery';
import ProductArt from './product-art';
import { SelectionLink } from './poster/selection-link';
import CatalogExport from './catalog/catalog-export';
import { SeriesCollage } from './product-picker';
import { compareProductsByReleaseDate } from '@/lib/product-order';

type Granularity = 'all' | 'type' | 'series';

function stableSelection(items: GalleryItem[], key: string) {
  const score = (value: string) =>
    [...value].reduce((sum, character) => (sum * 31 + character.codePointAt(0)!) >>> 0, 7);
  return [...items].sort((left, right) => score(left.id + key) - score(right.id + key)).slice(0, 4);
}

export default function CatalogBrowser({
  items,
  heading,
  inventory = false,
}: {
  items: GalleryItem[];
  heading: string;
  inventory?: boolean;
}) {
  const [granularity, setGranularity] = useState<Granularity>('type');
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const orderedItems = useMemo(
    () =>
      [...items].sort((left, right) => compareProductsByReleaseDate(left.product, right.product)),
    [items],
  );
  const groups = useMemo(() => {
    if (granularity === 'type') {
      const map = new Map<string, GalleryItem[]>();
      for (const item of orderedItems) {
        const key = item.product.productType;
        const list = map.get(key);
        if (list) list.push(item);
        else map.set(key, [item]);
      }
      return [...map.entries()]
        .map(([key, values]) => ({
          key,
          label: values[0].product.typeDefinition.name,
          caption: `${values.length} 种周边`,
          items: values,
        }))
        .sort(
          (left, right) =>
            compareProductsByReleaseDate(left.items[0].product, right.items[0].product) ||
            left.label.localeCompare(right.label, 'zh-CN'),
        );
    }
    if (granularity === 'series') {
      const map = new Map<string, GalleryItem[]>();
      for (const item of orderedItems) {
        const key = item.product.seriesId;
        const list = map.get(key);
        if (list) list.push(item);
        else map.set(key, [item]);
      }
      return [...map.entries()]
        .map(([key, values]) => ({
          key,
          label: values[0].product.series.name,
          caption: `${values[0].product.series.character.name} · ${values.length} 种周边`,
          items: values,
        }))
        .sort(
          (left, right) =>
            compareProductsByReleaseDate(left.items[0].product, right.items[0].product) ||
            left.label.localeCompare(right.label, 'zh-CN'),
        );
    }
    return [];
  }, [granularity, orderedItems]);
  const chosen = groups.find((group) => group.key === selected);
  const visible = chosen?.items ?? orderedItems;
  const pages = Math.max(1, Math.ceil(visible.length / 24));
  const current = Math.min(page, pages);
  const paged = visible.slice((current - 1) * 24, current * 24);
  const available = visible.filter((i) => !inventory || Number(i.quantity) > 0);
  const ids = available.filter((i) => !picked || picked.has(i.id)).map((i) => i.product.id);
  function toggle(id: string) {
    setPicked((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const chooseGranularity = (next: Granularity) => {
    setPicked(null);
    setGranularity(next);
    setSelected('');
    setPage(1);
  };
  const pagination = visible.length > 24 && (
    <div className="pagination">
      <button disabled={current === 1} onClick={() => setPage(current - 1)}>
        上一页
      </button>
      <span>
        {current} / {pages}
      </span>
      <button disabled={current === pages} onClick={() => setPage(current + 1)}>
        下一页
      </button>
    </div>
  );
  return (
    <section className="catalog-browser">
      <div className="catalog-granularity" aria-label="图鉴浏览粒度">
        {(
          [
            ['all', '全部周边', Boxes],
            ['type', '周边类型', Shapes],
            ['series', '周边系列', Layers3],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            className={granularity === key ? 'selected' : ''}
            aria-pressed={granularity === key}
            onClick={() => chooseGranularity(key)}
          >
            <Icon size={17} /> {label}
          </button>
        ))}
      </div>
      {!inventory && (
        <CatalogExport
          products={visible.map((item) => item.product)}
          initialType={granularity === 'type' ? chosen?.key : undefined}
        />
      )}
      {granularity === 'all' || chosen ? (
        <>
          {chosen && (
            <button
              className="catalog-back"
              onClick={() => {
                setPicked(null);
                setSelected('');
                setPage(1);
              }}
            >
              <ChevronLeft size={17} /> 返回{granularity === 'type' ? '类型' : '系列'}一览
            </button>
          )}
          <CollectionGallery
            heading={chosen ? `${chosen.label} · ${inventory ? '我的收藏' : '图鉴'}` : heading}
            extra={
              <>
                {available.length > 0 && (
                  <button
                    type="button"
                    className="small-btn"
                    aria-pressed={!!picked}
                    onClick={() => setPicked(picked ? null : new Set())}
                  >
                    {picked ? '取消多选' : '多选'}
                  </button>
                )}
                <SelectionLink source={inventory ? 'inventory' : 'catalog'} ids={ids} />
              </>
            }
            items={
              picked
                ? paged.map((item) => ({
                    ...item,
                    ...(inventory && !item.quantity
                      ? {
                          actions: <small>暂无在手库存</small>,
                        }
                      : {
                          onOpen: () => toggle(item.id),
                          checked: picked.has(item.id),
                          actions: (
                            <button
                              type="button"
                              className="small-btn"
                              aria-pressed={picked.has(item.id)}
                              onClick={() => toggle(item.id)}
                            >
                              {picked.has(item.id) ? '✓ 已选中' : '选入海报'}
                            </button>
                          ),
                        }),
                  }))
                : paged
            }
            totalCount={visible.length}
          />
          {pagination}
        </>
      ) : granularity === 'type' ? (
        <div className="catalog-type-list">
          {groups.map((group) => {
            const quantity = group.items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
            return (
              <button
                key={group.key}
                onClick={() => {
                  setSelected(group.key);
                  setPage(1);
                }}
              >
                <ProductArt product={stableSelection(group.items, group.key)[0].product} />
                <span>
                  <small>MERCH TYPE</small>
                  <strong>{group.label}</strong>
                  <em>
                    {group.caption}
                    {inventory ? ` · 共 ${quantity} 件在手` : ''}
                  </em>
                </span>
                <PackageOpen size={22} />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="catalog-series-grid">
          {groups.map((group) => {
            const covers = stableSelection(group.items, group.key);
            const quantity = group.items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
            return (
              <button
                key={group.key}
                onClick={() => {
                  setSelected(group.key);
                  setPage(1);
                }}
              >
                <SeriesCollage products={covers.map((item) => item.product)} />
                <span>
                  <small>{group.caption}</small>
                  <strong>{group.label}</strong>
                  <em>
                    {new Set(group.items.map((item) => item.product.productType)).size} 个类型
                    {inventory ? ` · 共 ${quantity} 件在手` : ''}
                  </em>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
