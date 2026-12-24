import { Link } from 'react-router-dom';
import { Empty, Loading, Photo, ProductCard, Sticker } from '../components/ui.jsx';
import { useShop } from '../lib/store.jsx';
import { formatINR, usePage } from '../lib/util.js';

export function Totals({ subtotal, shippingFee }) {
  return <div className="lines"><div><span>Items</span><span>{formatINR(subtotal)}</span></div><div><span>Courier</span><span>{shippingFee === null ? 'We confirm it before you pay' : shippingFee === 0 ? 'Free' : formatINR(shippingFee)}</span></div><div className="total"><span>{shippingFee === null ? 'Total before courier' : 'Total'}</span><span>{formatINR(subtotal + (shippingFee ?? 0))}</span></div></div>;
}
export function Cart() {
  usePage('Your cart');
  const { products, lines, setQty, subtotal, canCheckout, settings } = useShop();
  if (!products) return <Loading />;
  if (!lines.length) return <div className="wrap page"><div className="row" style={{ gap: 18 }}><h1>Your cart</h1><Sticker name="hampers" width="72" /></div><Empty sticker="hampers" title="Your basket is empty" to="/shop" action="Find something cute">Pieces you add will wait for you here.</Empty></div>;
  return (
    <div className="wrap page"><div className="row" style={{ gap: 18 }}><h1>Your cart</h1><Sticker name="hampers" width="72" /></div><div className="two">
      <section className="panel">{lines.map(({ key, id, qty, product: p, name, price, stock, ok }) => (
        <div key={key} className="cart-line">{p ? <Photo product={p} /> : <span />}
          <div className="stack sm"><h3>{p ? <Link to={`/product/${id}`}>{name}</Link> : 'This piece is no longer in the shop'}</h3>
            {ok ? <div className="row between"><div className="qty"><button aria-label={`One less ${name}`} onClick={() => setQty(key, qty - 1)}>-</button><output>{qty}</output><button aria-label={`One more ${name}`} disabled={qty >= Math.min(20, stock ?? 20)} onClick={() => setQty(key, qty + 1)}>+</button></div><span className="strong">{formatINR(price * qty)}</span></div> : <p className="small">Not available right now. Remove it to continue.</p>}
            <div><button className="link small" onClick={() => setQty(key, 0)}>Remove</button></div></div></div>))}</section>
      <section className="panel linen"><h2>Summary</h2><Totals subtotal={subtotal} shippingFee={settings.shippingFee ?? null} /><p>Full payment by UPI confirms your order.</p>
        {canCheckout ? <Link className="btn" to="/checkout">Go to checkout</Link> : <button className="btn" disabled>Go to checkout</button>}</section>
    </div></div>
  );
}
export function Wishlist() {
  usePage('Wishlist');
  const { products, wishlist, byId } = useShop();
  if (!products) return <Loading />;
  const saved = wishlist.map((id) => byId.get(id)).filter(Boolean);
  return <div className="wrap page"><div className="row" style={{ gap: 18 }}><h1>Wishlist</h1><Sticker name="heart" width="66" /></div>{saved.length ? <div className="grid">{saved.map((p) => <ProductCard key={p.id} product={p} />)}</div> : <Empty sticker="heart" title="Nothing saved yet" to="/shop" action="Browse the shop">Tap the heart on any piece to keep it here.</Empty>}</div>;
}
