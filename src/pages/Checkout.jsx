import { useRef } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ErrorBox, Field, Loading, Sticker } from '../components/ui.jsx';
import { shop } from '../lib/backend/index.js';
import { remember } from '../lib/orders.js';
import { useShop } from '../lib/store.jsx';
import { formatINR, formData, useAction, usePage } from '../lib/util.js';
import { Totals } from './Cart.jsx';

const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
export const customerFrom = (f) => ({ name: f.name, phone: f.phone, email: f.email, address: { line1: f.line1, line2: f.line2, city: f.city, state: f.state, pincode: f.pincode } });
export function CustomerFields({ start = {} }) {
  return <>
    <Field label="Full name" name="name" autoComplete="name" required maxLength={80} defaultValue={start.name} />
    <div className="pair"><Field label="Mobile number" name="phone" type="tel" inputMode="numeric" autoComplete="tel" required defaultValue={start.phone} /><Field label="Email (optional)" name="email" type="email" autoComplete="email" defaultValue={start.email} /></div>
    <Field label="Flat, house and street" name="line1" autoComplete="address-line1" required maxLength={160} /><Field label="Area or landmark (optional)" name="line2" autoComplete="address-line2" maxLength={160} />
    <div className="pair"><Field label="City" name="city" autoComplete="address-level2" required maxLength={60} /><Field label="PIN code" name="pincode" inputMode="numeric" autoComplete="postal-code" pattern="[1-9][0-9]{5}" title="6 digits" required /></div>
    <Field label="State" name="state" as="select" autoComplete="address-level1" required defaultValue=""><option value="" disabled>Choose a state</option>{STATES.map((s) => <option key={s}>{s}</option>)}</Field>
  </>;
}
export default function Checkout() {
  usePage('Checkout');
  const { products, lines, subtotal, canCheckout, settings, clear } = useShop(), go = useNavigate(), { busy, error, run } = useAction();
  const key = useRef(crypto.randomUUID()), placed = useRef(false);
  if (!products) return <Loading />;
  if (!canCheckout && !placed.current) return <Navigate to="/cart" replace />;
  const fee = settings.shippingFee ?? null;
  const submit = (e) => {
    const f = formData(e);
    run(async () => {
      const { orderId } = await shop('placeOrder', { requestKey: key.current, items: lines.map((l) => ({ productId: l.id, variantId: l.variantId, qty: l.qty })), customer: customerFrom(f), note: f.note });
      placed.current = true; remember(orderId, f.phone); clear(); go(`/track?order=${orderId}`, { replace: true });
    });
  };
  return (
    <div className="wrap page"><div className="row" style={{ gap: 18 }}><h1>Checkout</h1><Sticker name="special-collections" width="72" /></div><form className="two" onSubmit={submit}>
      <section className="panel"><h2>Where should it go?</h2><CustomerFields /><Field label="A note for us (optional)" name="note" as="textarea" maxLength={500} placeholder="Gift message, colour wish, or a date to aim for" /></section>
      <div className="stack lg"><section className="panel linen"><h2>Your order</h2><div className="lines">{lines.map((l) => <div key={l.key}><span>{l.name} x {l.qty}</span><span>{l.ok && formatINR(l.price * l.qty)}</span></div>)}</div><Totals subtotal={subtotal} shippingFee={fee} /></section>
        <section className="panel"><h2>Pay by UPI</h2>
          <div className="note blush stack sm"><b className="strong">100% advance payment</b><span>{fee === null ? 'We confirm the courier charge first. Then you pay the full amount, and your order is confirmed.' : `You pay the full ${formatINR(subtotal + fee)} on the next page. We start making once we've checked it.`}</span></div>
          <ErrorBox>{error}</ErrorBox><button className="btn" disabled={busy}>{busy ? 'Placing your order' : fee === null ? 'Place order' : 'Place order and pay'}</button><p className="small">We use your details only to make and deliver your order.</p></section></div>
    </form></div>
  );
}
