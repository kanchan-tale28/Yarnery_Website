import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AVAILABILITY, CATEGORIES } from '@core/constants.js';
import { isOrderable, priceRange } from '@core/money.js';
import { art } from '../lib/art.js';
import { watchOwner } from '../lib/backend/index.js';
import { useShop } from '../lib/store.jsx';
import { formatINR } from '../lib/util.js';

const ICONS = {
  search: <><circle cx="11" cy="11" r="7" /><path d="M16.5 16.5L21 21" /></>, heart: <path d="M12 20C5 15 3 12 3 8.5C3 4 9 3 12 7C15 3 21 4 21 8.5C21 12 19 15 12 20Z" />,
  bag: <><path d="M4 8H20L18.5 20H5.5Z" /><path d="M8.5 11V7A3.5 3.5 0 0 1 15.5 7V11" /></>, menu: <path d="M4 7H20M4 12H20M4 17H20" />, close: <path d="M6 6L18 18M18 6L6 18" />,
};
export const Icon = ({ name, filled }) => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg>;
export const Sticker = ({ name, alt = '', className = '', ...p }) => <img src={art[name]} alt={alt} className={`sticker ${className}`} {...p} />;
export const Loading = () => <div className="wrap page" role="status"><Empty sticker="yarn" title="Unwinding the yarn" /></div>;
export const ErrorBox = ({ children }) => (children ? <p className="error" role="alert">{children}</p> : null);
export function Empty({ sticker = 'yarn', title, children, to, action }) {
  return <div className="empty"><Sticker name={sticker} /><h2>{title}</h2><div className="stack" style={{ maxWidth: 460, justifyItems: 'center' }}>{children}</div>{to && <Link className="btn" to={to}>{action}</Link>}</div>;
}
export const Field = ({ label, hint, as: As = 'input', children, ...p }) => <label className="field"><span>{label}</span>{hint && <small>{hint}</small>}<As {...p}>{children}</As></label>;
export const categoryName = (id) => CATEGORIES.find((c) => c.id === id)?.name ?? id;
export function priceText(p) { const r = priceRange(p); return !r ? 'Price coming soon' : r.from === r.to ? formatINR(r.from) : `From ${formatINR(r.from)}`; }
export function availabilityText(p) {
  if (p.availability === 'in_stock') return p.stock > 0 ? (p.stock <= 3 ? `Only ${p.stock} left` : 'In stock') : 'Sold out';
  if (p.availability === 'made_to_order') return p.leadDays ? `Made to order in about ${p.leadDays} ${p.leadDays === 1 ? 'day' : 'days'}` : 'Made to order';
  return p.availability === 'unset' ? 'Not on sale yet' : AVAILABILITY[p.availability];
}
/** A product's own uploaded photo. Without one it shows a plain tile, never a stand-in picture. */
export function Photo({ product, index = 0 }) {
  const img = product.images?.[index];
  return <div className="photo">{img ? <img src={img.url} alt={img.alt || product.name} loading="lazy" /> : <span className="paper-tag">Photo coming soon</span>}</div>;
}
export function WishButton({ product }) {
  const { wishlist, toggleWish } = useShop(), on = wishlist.includes(product.id);
  return <button className={`icon ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`Save ${product.name} to wishlist`} onClick={() => toggleWish(product)}><Icon name="heart" filled={on} /></button>;
}
export function ProductCard({ product: p }) {
  const { add } = useShop(), quiet = p.availability === 'in_stock' && p.stock > 3;
  return (
    <article className="card">
      <Photo product={p} /><WishButton product={p} />{p.bestseller && <span className="badge">Bestseller</span>}
      <div className="info"><h3><Link to={`/product/${p.id}`}>{p.name}</Link></h3>{p.description && <p className="blurb">{p.description}</p>}<p className="price">{priceText(p)}</p>{!quiet && <p className="small">{availabilityText(p)}</p>}</div>
      {isOrderable(p) && (p.variants?.length ? <Link className="btn sm pink" to={`/product/${p.id}`}>Choose option</Link> : <button className="btn sm pink" onClick={() => add(p)}>Add to cart</button>)}
    </article>
  );
}
/** One customer review. Reviews the owner added say where they came from. */
export const Review = ({ r, photo }) => <blockquote className="review">{photo && r.photoUrl && <img src={r.photoUrl} alt={`Photo from ${r.name}`} loading="lazy" />}<Stars n={r.rating} /><p>{r.text}</p><footer><span className="strong">{r.name}</span><span className="small">{r.source ? `Shared with us ${r.source === 'In person' ? 'in person' : `on ${r.source}`}` : 'Ordered on this site'}</span></footer></blockquote>;
/** Before the first products are added: customers see a friendly note, and only the signed-in owner sees the reminder. */
export function EmptyShelf() {
  const [owner, setOwner] = useState(false);
  useEffect(() => watchOwner((me) => setOwner(me.isAdmin)), []);
  return owner ? <OwnerShelf /> : <div className="soon"><Sticker name="yarn" /><h3>New pieces are on the hook</h3><p>Our first pieces are being finished by hand. Want something made just for you in the meantime?</p><div className="row"><Link className="btn" to="/studio">Ask for a custom piece</Link></div></div>;
}
const OwnerShelf = () => <div className="stack lg"><div className="grid" aria-hidden="true">{['dots', 'linen', 'gingham', 'pink'].map((tone) => <div key={tone} className="card blank"><div className={`photo ${tone}`}><span className="paper-tag">Your photo here</span></div></div>)}</div><div className="row"><p>Only you can see this reminder. Customers see a "New pieces are on the hook" note.</p><Link className="btn sm" to="/admin/products">Add your first product</Link></div></div>;
export const Stars = ({ n }) => <p className="stars" role="img" aria-label={`${n} out of 5 stars`}>{'★'.repeat(n)}{'☆'.repeat(5 - n)}</p>;
