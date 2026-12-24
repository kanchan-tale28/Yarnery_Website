import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, ErrorBox, Field, Sticker } from '../components/ui.jsx';
import { shop } from '../lib/backend/index.js';
import { forget, remember, savedOrders } from '../lib/orders.js';
import { day, formatINR, formData, useAction, usePage } from '../lib/util.js';

/** What the customer should know or do next, in a few words. */
function nextStep(o) {
  if (o.status === 'Cancelled') return ['Cancelled', 'See details'];
  if (o.checking) return ['Checking your payment', 'Track order'];
  if (o.next) return [o.paymentIssue ? 'Payment not accepted' : 'Waiting for payment', `Pay ${formatINR(o.next.amount)}`];
  if (o.awaitingCourier) return ['Adding the courier charge', 'Track order'];
  if (o.status === 'Delivered' && !o.reviewed) return ['Delivered', 'Leave a review'];
  return [o.status, 'Track order'];
}

function OrderCard({ order: o, onRemove }) {
  const [asking, setAsking] = useState(false), [state, action] = nextStep(o), pictures = o.items.filter((i) => i.image).slice(0, 3), to = `/track?order=${o.id}`;
  return <li className="panel order-card">
    <Link className="order-pics" to={to} tabIndex={-1} aria-hidden="true">{pictures.length ? pictures.map((i, k) => <img key={k} src={i.image} alt="" loading="lazy" />) : <Sticker name="yarn" />}</Link>
    <div className="stack sm"><div className="row between"><h2><Link to={to}>{o.items.map((i) => (i.qty > 1 ? `${i.name} x ${i.qty}` : i.name)).join(', ')}</Link></h2><span className={`state ${o.next ? 'due' : ''}`}>{state}</span></div>
      <p>Ordered on {day(o.createdAt)}<br /><span className="strong">{formatINR(o.total)}</span>{o.awaitingCourier && ' + courier'}</p><p className="small">Order {o.id}</p>
      {o.trackingNumber && <p className="small">{o.courier}, tracking number {o.trackingNumber}</p>}
      <div className="row"><Link className={`btn sm ${o.next ? '' : 'blush'}`} to={to}>{action}</Link>{asking ? <><span className="small">Take it off this list?</span><button className="link" onClick={onRemove}>Yes, remove</button><button className="link" onClick={() => setAsking(false)}>Keep it</button></> : <button className="link small" onClick={() => setAsking(true)}>Remove from list</button>}</div></div></li>;
}

/** No order number needed: the phone and delivery PIN code bring back every order. */
export function FindOrders({ title, onFound }) {
  const { busy, error, run } = useAction();
  const find = (e) => { const f = formData(e); run(async () => { const { orders } = await shop('findOrders', f); [...orders].reverse().forEach((id) => remember(id, f.phone)); onFound(orders); }); };
  return <form className="panel" style={{ maxWidth: 620 }} onSubmit={find}><h2>{title}</h2><p>Enter the mobile number and delivery PIN code you ordered with. All your orders will appear, with their invoices. No order number needed.</p><div className="pair"><Field label="Mobile number" name="phone" type="tel" inputMode="numeric" autoComplete="tel" required /><Field label="Delivery PIN code" name="pincode" inputMode="numeric" autoComplete="postal-code" pattern="[1-9][0-9]{5}" title="6 digits" maxLength={6} required /></div><ErrorBox>{error}</ErrorBox><div><button className="btn" disabled={busy}>{busy ? 'Looking' : 'Show my orders'}</button></div></form>;
}

export default function Orders() {
  usePage('My orders');
  const [saved, setSaved] = useState(savedOrders), [orders, setOrders] = useState(null), [more, setMore] = useState(false), { busy, error, run } = useAction();
  const load = useCallback(() => { const list = savedOrders(); return list.length ? run(async () => { setOrders((await shop('getOrders', { orders: list })).orders); }) : setOrders([]); }, [run]);
  useEffect(() => {
    load(); const back = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', back); return () => document.removeEventListener('visibilitychange', back);
  }, [load]);
  const found = () => { setSaved(savedOrders()); setMore(false); load(); };
  const drop = (id) => { forget(id); setSaved(savedOrders()); setOrders((all) => all?.filter((o) => o.id !== id) ?? null); };
  const missing = orders ? saved.filter((s) => !orders.some((o) => o.id === s.orderId)) : [];
  return <div className="wrap page"><div className="stack sm"><div className="row" style={{ gap: 18 }}><h1>My orders</h1><Sticker name="special-collections" width="78" /></div><p className="lead">Every order you place on this device shows up here by itself. Open one to pay, track it or get your invoice.</p></div>
    <ErrorBox>{error}</ErrorBox>{error && <div><button className="btn sm white" disabled={busy} onClick={load}>Try again</button></div>}
    {!saved.length ? <><FindOrders title="Ordered before?" onFound={found} /><p className="row"><span>Nothing ordered yet?</span><Link className="strong" to="/shop">Go to the shop</Link></p></>
      : !orders ? !error && <Empty title="Finding your orders" />
        : <ul className="order-list">{orders.map((o) => <OrderCard key={o.id} order={o} onRemove={() => drop(o.id)} />)}{missing.map((m) => <li key={m.orderId} className="panel linen"><p>We couldn't find order {m.orderId}. <button className="link" onClick={() => drop(m.orderId)}>Remove from list</button></p></li>)}</ul>}
    {saved.length > 0 && (more ? <FindOrders title="Find my other orders" onFound={found} /> : <div><button className="link" onClick={() => setMore(true)}>An order is missing?</button></div>)}</div>;
}
