import { useEffect, useRef } from 'react';
import { NavLink, useParams, useSearchParams } from 'react-router-dom';
import { CATEGORIES } from '@core/constants.js';
import { isOrderable, priceRange } from '@core/money.js';
import { categoryName, Empty, EmptyShelf, Field, Loading, ProductCard, Sticker } from '../components/ui.jsx';
import { useShop } from '../lib/store.jsx';
import { usePage } from '../lib/util.js';

const price = (p, empty) => priceRange(p)?.from ?? empty;
const SORTS = {
  newest: ['Newest first', (a, b) => b.createdAt.localeCompare(a.createdAt)],
  low: ['Price, low to high', (a, b) => price(a, Infinity) - price(b, Infinity) || 0], high: ['Price, high to low', (a, b) => price(b, -1) - price(a, -1)],
  name: ['Name, A to Z', (a, b) => a.name.localeCompare(b.name)],
};
export default function Shop() {
  const { category } = useParams(), [q, setQ] = useSearchParams(), { products } = useShop(), box = useRef(null);
  const known = !category || CATEGORIES.some((c) => c.id === category), title = category && known ? categoryName(category) : 'Shop all';
  usePage(title);
  const search = q.get('q') ?? '', sort = SORTS[q.get('sort')] ? q.get('sort') : 'newest', ready = q.get('ready') === '1', best = q.get('best') === '1', focus = q.get('focus');
  const set = (k, v) => setQ((old) => { const n = new URLSearchParams(old); v ? n.set(k, v) : n.delete(k); n.delete('focus'); return n; }, { replace: true });
  const loaded = !!products;
  useEffect(() => { if (focus === 'search' && loaded) box.current?.focus(); }, [focus, loaded]);
  if (!products) return <Loading />;
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = products.filter((p) => (!category || !known || p.category === category) && (!ready || isOrderable(p)) && (!best || p.bestseller) && words.every((w) => `${p.name} ${p.description} ${categoryName(p.category)} ${p.material}`.toLowerCase().includes(w))).sort(SORTS[sort][1]);
  const keep = q.toString() ? `?${q}` : '';
  return (
    <div className="wrap page">
      <div className="row" style={{ gap: 18 }}><h1>{title}</h1><Sticker name={category && known ? category : 'bow-gingham'} width="78" /></div>
      <div className="pair" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))' }}>
        <label className="field">Search<input ref={box} type="search" placeholder="Try bear, tulip or bow" value={search} onChange={(e) => set('q', e.target.value)} /></label>
        <Field label="Sort by" as="select" value={sort} onChange={(e) => set('sort', e.target.value)}>{Object.entries(SORTS).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</Field>
      </div>
      <div className="chips"><NavLink end className="chip" to={`/shop${keep}`}>All</NavLink>{CATEGORIES.map((c) => <NavLink key={c.id} className="chip" to={`/shop/${c.id}${keep}`}>{c.name}</NavLink>)}<button className="chip" aria-pressed={ready} onClick={() => set('ready', ready ? '' : '1')}>Ready to order</button>{products.some((p) => p.bestseller) && <button className="chip" aria-pressed={best} onClick={() => set('best', best ? '' : '1')}>Bestsellers</button>}</div>
      <p className="sr" role="status">{shown.length} pieces shown</p>
      {shown.length ? <div className="grid">{shown.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        : products.length && (search || ready || best) ? <Empty sticker="butterfly" title="Nothing matches yet"><p>Try a shorter word or another patch, or ask us to make it for you.</p><button className="btn blush" onClick={() => setQ({})}>Clear search and filters</button></Empty>
          : !products.length ? <EmptyShelf /> : <Empty sticker={category && known ? category : 'yarn'} title="Still on the hook" to="/studio" action="Ask for a custom piece">We're finishing the first pieces for this patch.</Empty>}
    </div>
  );
}
