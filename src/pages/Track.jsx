import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { INSTAGRAM } from '../components/Layout.jsx';
import { Empty, ErrorBox, Field, Sticker } from '../components/ui.jsx';
import { shop } from '../lib/backend/index.js';
import { remember, savedOrders } from '../lib/orders.js';
import { useShop } from '../lib/store.jsx';
import { isPhone, UPI_APPS, upiLink } from '../lib/upi.js';
import { day, formatINR, formData, readImage, useAction, usePage } from '../lib/util.js';
import { FindOrders } from './Orders.jsx';

const KIND = { full: 'Payment', short: 'Rest of the payment', refund: 'Refund' };
const PAY_STATUS = { submitted: 'Being checked', verified: 'Received', rejected: 'Not accepted' };
const TEXT = {
  'Received': 'We have your order. Full payment confirms it.', 'Payment Pending': 'We check every payment by hand before we confirm.', 'Confirmed': 'Paid and confirmed. Thank you!',
  'Processing': 'Your piece is on the hook.', 'Ready to Ship': 'Finished and waiting to be packed.', 'Shipped': 'On its way to you.', 'Delivered': 'Home at last.',
};
const FLOW = Object.keys(TEXT), COLOURS = ['pink', 'linen', 'petal', 'blush'];

function Pay({ order, who, reload }) {
  const { settings, setToast } = useShop(), [qr, setQr] = useState(''), [app, setApp] = useState('other'), [opened, setOpened] = useState(false), { busy, error, run } = useAction();
  const { amount, kind } = order.next, pay = { upiId: settings.upiId, upiName: settings.upiName, amount, orderId: order.id }, link = settings.upiId ? upiLink(pay) : '';
  useEffect(() => { if (link) QRCode.toDataURL(link, { width: 380, margin: 1, color: { dark: '#4E342D', light: '#FFFFFF' } }).then(setQr); }, [link]);
  const copy = async () => { try { await navigator.clipboard.writeText(settings.upiId); setToast('UPI ID copied'); } catch { setToast('Press and hold the UPI ID to copy it'); } };
  const send = (e) => { const f = formData(e); run(async () => { const image = await readImage(f.shot); await shop('submitPaymentProof', { ...who, app, image }); await reload(); window.scrollTo({ top: 0 }); }); };
  if (!settings.upiId) return <section className="panel blush"><h2>Payment details are on the way</h2><p>Our UPI ID isn't set up on the site yet. Message us with your order number and we'll help you pay.</p><p><a className="btn" href={INSTAGRAM} target="_blank" rel="noreferrer">Message @yarnery_loops</a></p></section>;
  return (
    <section className="stack lg"><div className="stack sm"><h2>Pay {formatINR(amount)} to confirm your order</h2><p>{kind === 'short' ? 'The payment we received was less than the full amount. This is what is still missing.' : 'This is the full amount, courier included. There is nothing more to pay later.'}</p></div>
      {order.paymentIssue && <p className="error" role="alert">We couldn't accept your last payment proof: {order.paymentIssue}</p>}
      <div className="two">
        <div className="panel"><h2>1. Send the payment</h2>
          {isPhone() && <><div className="apps">{UPI_APPS.map((a, i) => <a key={a.id} className={COLOURS[i]} href={upiLink(pay, a.base())} onClick={() => { setApp(a.id); setOpened(true); }}>{a.name}</a>)}</div>
            {opened && <p className="note blush">Didn't open, or the app refused? Some UPI apps block payment links from websites. Copy the UPI ID below and pay {formatINR(amount)} inside your app.</p>}</>}
          <div className="row" style={{ gap: 24 }}>{qr && <img className="qr" src={qr} alt={`QR code to pay ${formatINR(amount)} to ${settings.upiId}`} />}<div className="stack" style={{ flex: '1 1 180px', justifyItems: 'start' }}><p>{isPhone() ? 'Or scan this from another phone, or copy the ID.' : 'Scan with Google Pay, PhonePe, Paytm or any UPI app on your phone, or copy the ID.'}</p><p className="strong" style={{ overflowWrap: 'anywhere' }}>{settings.upiId}</p><button className="btn sm blush" onClick={copy}>Copy UPI ID</button></div></div>
          <p className="small">Check the name in your app before you pay{settings.upiName ? `. It should say ${settings.upiName}` : ''}.</p></div>
        <form className="panel pink" onSubmit={send}><h2>2. Show us the payment</h2>
          <Field label="App you paid with" as="select" value={app} onChange={(e) => setApp(e.target.value)}>{UPI_APPS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Field>
          <Field label="Payment screenshot" hint="The page your UPI app shows after you pay. That's all we need." name="shot" type="file" accept="image/*" required />
          <ErrorBox>{error}</ErrorBox><button className="btn" disabled={busy}>{busy ? 'Sending' : 'Send payment proof'}</button><p className="small">We check every payment by hand. Your order is confirmed only after we see the money arrive.</p></form>
      </div></section>
  );
}

function ReviewForm({ who, reload }) {
  const [n, setN] = useState(5), { busy, error, run } = useAction();
  const send = (e) => { const f = formData(e); run(async () => { await shop('submitReview', { ...who, rating: n, text: f.text, displayName: f.displayName, image: await readImage(f.photo) }); await reload(); }); };
  return <form className="panel blush" onSubmit={send}><h2>How did we do?</h2><div className="rate" role="group" aria-label="Rating">{[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" aria-label={`${i} stars`} aria-pressed={i === n} onClick={() => setN(i)}>{i <= n ? '★' : '☆'}</button>)}</div><Field label="Your review" name="text" as="textarea" required maxLength={1000} /><Field label="Name to show" name="displayName" required maxLength={60} /><Field label="A photo (optional)" name="photo" type="file" accept="image/*" hint="If we approve your review, this photo is shown on our site." /><ErrorBox>{error}</ErrorBox><button className="btn" disabled={busy}>Send review</button></form>;
}

function Documents({ order }) {
  const { busy, error, run } = useAction(), receipts = order.payments.filter((p) => p.receiptNumber);
  if (!order.invoiceNumber) return null;
  return <div className="stack"><div className="row"><button className="btn sm" disabled={busy} onClick={() => run(async () => (await import('../lib/pdf.js')).invoicePdf(order))}>Download invoice</button>{receipts.map((p) => <button key={p.id} className="btn sm blush" disabled={busy} onClick={() => run(async () => (await import('../lib/pdf.js')).receiptPdf(order, p))}>Receipt for {formatINR(p.amount)}</button>)}</div><ErrorBox>{error}</ErrorBox></div>;
}

function OrderView({ order, who, reload }) {
  const { setToast } = useShop(), copy = async () => { try { await navigator.clipboard.writeText(order.id); setToast('Order number copied'); } catch { setToast(`Your order number is ${order.id}`); } };
  const at = FLOW.indexOf(order.status), cancelled = order.status === 'Cancelled', when = (s) => order.history.findLast((h) => h.status === s)?.at;
  return (
    <div className="wrap page"><div className="order-head"><div className="stack sm"><p><Link className="strong" to="/orders">Back to my orders</Link></p><h1>{cancelled ? 'Order cancelled' : TEXT[order.status]}</h1><p>Saved in <Link to="/orders">My orders</Link> on this device, so you can come back any time.</p><div className="row" style={{ gap: 12 }}><span className="strong">Order {order.id}</span><button className="link small" onClick={copy}>Copy order number</button></div></div><Sticker name={order.status === 'Delivered' ? 'heart' : order.status === 'Shipped' ? 'special-collections' : 'yarn'} /></div>
      {order.checking && <p className="note blush strong" role="status">Thank you! We have your payment proof and we're checking it. This isn't a confirmation yet.</p>}
      {order.awaitingCourier && <p className="note blush strong">We're working out the courier charge for your address. Come back soon: once it's added, you can pay the full amount here.</p>}
      {order.next && <Pay order={order} who={who} reload={reload} />}
      <div className="two"><section className="panel"><h2>Where it is</h2>
        {cancelled ? <p>This order was cancelled on {day(when('Cancelled'))}. Message us if you have a question about a refund.</p> : <ol className="steps">{FLOW.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'done now' : ''} aria-current={i === at ? 'step' : undefined}><span>{s}{i <= at && when(s) && <><br /><small className="small">{day(when(s))}</small></>}</span></li>)}</ol>}
        {order.trackingNumber && <div className="note"><p><b className="strong">{order.courier}</b><br />Tracking number {order.trackingNumber}</p>{order.trackingUrl && <a className="strong" href={order.trackingUrl} target="_blank" rel="noreferrer">Track with the courier</a>}</div>}</section>
        <section className="panel linen"><h2>What you ordered</h2><div className="lines">{order.items.map((i, k) => <div key={k}><span>{i.name} x {i.qty}</span><span>{formatINR(i.price * i.qty)}</span></div>)}<div><span>Courier</span><span>{order.shippingFee === null ? 'To be confirmed' : formatINR(order.shippingFee)}</span></div><div className="total"><span>Total</span><span>{formatINR(order.total)}</span></div><div><span>Paid</span><span>{formatINR(order.amountPaid)}</span></div><div className="strong"><span>Left to pay</span><span>{formatINR(order.balance)}{order.shippingFee === null ? ' + courier' : ''}</span></div>{order.refunded > 0 && <div><span>Refunded</span><span>{formatINR(order.refunded)}</span></div>}</div>
          {order.payments.length > 0 && <ul className="stack sm small">{order.payments.map((p) => <li key={p.id}>{KIND[p.kind]}: {formatINR(p.amount)}, {PAY_STATUS[p.status].toLowerCase()}</li>)}</ul>}<Documents order={order} /></section></div>
      {order.status === 'Delivered' && (order.reviewed ? <p className="note strong">Thank you for your review. It appears on our site after we've read it.</p> : <ReviewForm who={who} reload={reload} />)}
      <div className="row"><button className="btn sm white" onClick={reload}>Refresh status</button><Link className="strong" to="/orders">All my orders</Link></div></div>
  );
}

export default function Track() {
  usePage('Track your order');
  const go = useNavigate(), [q] = useSearchParams(), wanted = (q.get('order') ?? '').trim().toUpperCase(), saved = savedOrders().find((o) => o.orderId === wanted), [who, setWho] = useState(null), [order, setOrder] = useState(null), { busy, error, run } = useAction();
  const load = (w) => run(async () => { const o = await shop('getOrder', w); setOrder(o); setWho(w); remember(o.id, w.phone); });
  useEffect(() => { setOrder(null); if (saved) load(saved); }, [wanted, !!saved]); // eslint-disable-line
  if (!wanted) return <Navigate to="/orders" replace />;
  if (order) return <><OrderView order={order} who={who} reload={() => load(who)} />{error && <div className="wrap"><ErrorBox>{error}</ErrorBox></div>}</>;
  if (saved && !error) return <div className="wrap page"><Empty title="Finding your order" /></div>;
  return <div className="wrap page"><div className="row" style={{ gap: 18 }}><h1>Track your order</h1><Sticker name="special-collections" width="78" /></div>{saved ? <div className="stack"><ErrorBox>{error}</ErrorBox><div className="row"><button className="btn sm" disabled={busy} onClick={() => load(saved)}>Try again</button><Link className="strong" to="/orders">All my orders</Link></div></div> : <FindOrders title="Open your order" onFound={() => { const mine = savedOrders().find((o) => o.orderId === wanted); if (mine) load(mine); else go('/orders'); }} />}</div>;
}
