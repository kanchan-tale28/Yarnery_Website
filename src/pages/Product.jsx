import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isOrderable, offer } from '@core/money.js';
import { availabilityText, categoryName, Empty, Loading, Photo, priceText, ProductCard, Stars, WishButton } from '../components/ui.jsx';
import { Title } from '../components/Decor.jsx';
import { watch } from '../lib/backend/index.js';
import { useShop } from '../lib/store.jsx';
import { formatINR, usePage } from '../lib/util.js';

export default function Product() {
  const { id } = useParams(), { products, byId, add } = useShop(), [n, setN] = useState(0), [reviews, setReviews] = useState([]), [picked, setPicked] = useState('');
  const p = byId.get(id);
  usePage(p?.name);
  useEffect(() => { setN(0); setPicked(''); }, [id]);
  useEffect(() => watch('publicReviews', setReviews), []);
  if (!products) return <Loading />;
  if (!p) return <div className="wrap page"><Empty title="This piece has gone home" to="/shop" action="See what's here">It may have sold out or been put away.</Empty></div>;
  const related = products.filter((x) => x.id !== id).sort((a, b) => (b.category === p.category) - (a.category === p.category)).slice(0, 4), mine = reviews.filter((r) => r.items?.includes(id));
  const options = p.variants ?? [], variant = options.length === 1 ? options[0].id : picked, chosen = options.length ? offer(p, variant) : offer(p), buyable = isOrderable(p), ready = isOrderable(p, options.length ? variant : '');
  const facts = [['Size', p.size], ['Yarn', p.material], ['Care', p.care]].filter(([, v]) => v);
  return (
    <div className="wrap page" style={{ gap: 72 }}>
      <div className="two" style={{ gap: 48 }}>
        <div className="stack"><div className="framed"><span className="tape" /><Photo product={p} index={n} /></div>
          {p.images.length > 1 && <div className="thumbs">{p.images.map((img, i) => <button key={img.url.slice(-40) + i} aria-pressed={i === n} aria-label={`Show photo ${i + 1}`} onClick={() => setN(i)}><Photo product={p} index={i} /></button>)}</div>}</div>
        <div className="stack" style={{ gap: 20, justifyItems: 'start' }}>
          <Link className="strong" to={`/shop/${p.category}`}>{categoryName(p.category)}</Link><h1>{p.name}</h1><p className="price big">{chosen?.price ? formatINR(chosen.price) : priceText(p)}</p>
          {p.description && <p className="lead" style={{ whiteSpace: 'pre-line' }}>{p.description}</p>}
          {options.length > 0 && <div className="stack sm" role="group" aria-label="Options"><p className="strong">{chosen ? `Option: ${chosen.label}` : 'Choose an option'}</p><div className="chips">{options.map((o) => <button key={o.id} className="chip" aria-pressed={o.id === variant} disabled={buyable && !isOrderable(p, o.id)} onClick={() => setPicked(o.id)}>{o.name}</button>)}</div></div>}
          <p className="small">{p.availability === 'in_stock' && options.length && chosen ? availabilityText({ ...p, stock: chosen.stock }) : availabilityText(p)}</p>
          <div className="row">{buyable ? <button className="btn" disabled={!ready} onClick={() => add(p, options.length ? variant : '')}>{ready ? 'Add to cart' : 'Choose an option'}</button> : <Link className="btn" to={`/contact?about=${encodeURIComponent(p.name)}`}>Ask about this piece</Link>}<WishButton product={p} /></div>
          {facts.length > 0 && <dl className="facts">{facts.map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={v}>{v}</dd>])}</dl>}
          <p>Want it in another colour or size? <Link className="strong" to="/studio">Ask the crochet studio</Link></p>
        </div>
      </div>
      {mine.length > 0 && <section className="stack lg"><h2>What buyers say</h2><div className="patches">{mine.map((r) => <blockquote key={r.id} className="review"><Stars n={r.rating} /><p>{r.text}</p><footer className="strong">{r.name}</footer></blockquote>)}</div></section>}
      {related.length > 0 && <section className="stack lg"><Title sticker="hampers">From the same basket</Title><div className="grid">{related.map((x) => <ProductCard key={x.id} product={x} />)}</div></section>}
    </div>
  );
}
