import React from 'react';
import {z} from 'zod';
import {createComponentImplementation} from '@a2ui/react';
import {Catalog, ActionSchema, DynamicNumberSchema, DynamicStringSchema, DynamicStringListSchema} from '@a2ui/web_core/v1_0';
import './shop.css';

// お店用のカスタム catalog の部品（React 側の実装）。
// 部品の名前と引数の定義は backend/catalogs/shop_catalog.json にあり、Claude にはそちらが渡る。
export const SHOP_CATALOG_ID = 'https://zunda.example/catalogs/shop/v2/catalog.json';

const num = v => (typeof v === 'number' ? v : Number(v ?? 0));
const str = v => String(v ?? '');

function Stars({value}) {
  const v = Math.max(0, Math.min(5, num(value)));
  return (
    <span className="zy-stars" role="img" aria-label={`評価 ${v}`}>
      <span className="zy-stars-track">
        <span className="zy-stars-bg">★★★★★</span>
        <span className="zy-stars-fg" style={{width: `${(v / 5) * 100}%`}}>★★★★★</span>
      </span>
      <span className="zy-stars-num">{v.toFixed(1)}</span>
    </span>
  );
}

export const ShopCard = createComponentImplementation(
  {
    name: 'ShopCard',
    schema: z.object({
      name: DynamicStringSchema,
      area: DynamicStringSchema.optional(),
      genre: DynamicStringSchema.optional(),
      rating: DynamicNumberSchema,
      reviews: DynamicNumberSchema.optional(),
      photo: DynamicStringSchema,
      onOpen: ActionSchema.optional(),
      buttonLabel: DynamicStringSchema.optional(),
    }),
  },
  ({props}) => (
    <article className="zy-shopcard">
      <img className="zy-shopcard-photo" src={str(props.photo)} alt={str(props.name)} />
      <div className="zy-shopcard-body">
        <div className="zy-shopcard-name">{str(props.name)}</div>
        <div className="zy-shopcard-rate"><Stars value={props.rating} /><span className="zy-muted">口コミ{num(props.reviews)}件</span></div>
        <div className="zy-shopcard-meta"><span className="zy-tag">{str(props.area)}</span><span className="zy-tag">{str(props.genre)}</span></div>
        {props.onOpen && <button type="button" className="zy-btn" onClick={() => void props.onOpen?.()}>{props.buttonLabel ? str(props.buttonLabel) : '詳しく見る'}</button>}
      </div>
    </article>
  ),
);

export const StarRating = createComponentImplementation(
  {name: 'StarRating', schema: z.object({value: DynamicNumberSchema})},
  ({props}) => <Stars value={props.value} />,
);

export const ReviewCard = createComponentImplementation(
  {
    name: 'ReviewCard',
    schema: z.object({
      author: DynamicStringSchema,
      stars: DynamicNumberSchema,
      date: DynamicStringSchema,
      text: DynamicStringSchema,
      photo: DynamicStringSchema.optional(),
    }),
  },
  ({props}) => {
    const author = str(props.author);
    const photo = props.photo ? str(props.photo) : '';
    return (
      <article className="zy-review">
        <header className="zy-review-head">
          <span className="zy-avatar" aria-hidden="true">{author.slice(0, 1)}</span>
          <span className="zy-review-who"><span className="zy-review-author">{author}</span><span className="zy-muted">{str(props.date)}</span></span>
          <Stars value={props.stars} />
        </header>
        <p className="zy-review-text">{str(props.text)}</p>
        {photo && <img className="zy-review-photo" src={photo} alt="" />}
      </article>
    );
  },
);

export const SortTabs = createComponentImplementation(
  {
    name: 'SortTabs',
    schema: z.object({
      options: z.array(z.object({label: z.string(), value: z.string()})),
      value: DynamicStringSchema,
      onChange: ActionSchema,
    }),
  },
  ({props}) => (
    <div className="zy-tabs" role="tablist">
      {(props.options || []).map(o => (
        <button key={o.value} type="button" role="tab" aria-selected={str(props.value) === o.value}
          className={'zy-tab' + (str(props.value) === o.value ? ' is-active' : '')}
          onClick={() => { props.setValue?.(o.value); void props.onChange?.(); }}>{o.label}</button>
      ))}
    </div>
  ),
);

export const SlotChips = createComponentImplementation(
  {
    name: 'SlotChips',
    schema: z.object({
      slots: DynamicStringListSchema,
      value: DynamicStringSchema.optional(),
      onSelect: ActionSchema,
    }),
  },
  ({props}) => (
    <div className="zy-chips">
      {(props.slots || []).map(t => (
        <button key={t} type="button" data-value={t} className={'zy-chip' + (str(props.value) === t ? ' is-active' : '')}
          onClick={() => { props.setValue?.(t); void props.onSelect?.(); }}>{t}</button>
      ))}
    </div>
  ),
);


export const ChoiceChips = createComponentImplementation(
  {
    name: 'ChoiceChips',
    schema: z.object({
      label: DynamicStringSchema.optional(),
      options: z.array(z.object({label: z.string(), value: z.string()})),
      value: DynamicStringSchema,
    }),
  },
  ({props}) => (
    <div className="zy-cchips-wrap">
      {props.label ? <div className="zy-cchips-label">{str(props.label)}</div> : null}
      <div className="zy-chips" role="radiogroup">
        {(props.options || []).map(o => {
          const on = str(props.value) === o.value;
          return (
            <button key={o.value} type="button" role="radio" aria-checked={on} data-value={o.value}
              className={'zy-cchip' + (on ? ' is-active' : '')}
              onClick={() => { props.setValue?.(o.value); }}>{o.label}</button>
          );
        })}
      </div>
    </div>
  ),
);

export const shopCatalog = new Catalog(SHOP_CATALOG_ID, '1.0', [ShopCard, StarRating, ReviewCard, SortTabs, SlotChips, ChoiceChips]);
