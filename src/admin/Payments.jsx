import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { orderTotal } from '@core/money.js';
import { ErrorBox, Field } from '../components/ui.jsx';
import { admin } from '../lib/backend/index.js';
import { day, formatINR, formData, toPaise, toRupees, useAction } from '../lib/util.js';
import { useData } from './Admin.jsx';
import { DocButtons } from './Orders.jsx';
import { ExportButtons, Status } from './parts.jsx';

/** Private pictures are fetched through the backend, which checks you are the owner. */
export function PrivateImage({ path, alt }) {
  const [src, setSrc] = useState(''), { error, run } = useAction();
  useEffect(() => { let on = true; setSrc(''); if (path) run(async () => { const r = await admin('getFile', { path }); if (on) setSrc(r.dataUrl); }); return () => { on = false; }; }, [path, run]);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  return src ? <img className="proof" src={src} alt={alt} /> : <div className="proof" style={{ minHeight: 160, padding: 20 }}>Loading picture</div>;
}
const APP = { gpay: 'Google Pay', phonepe: 'PhonePe', paytm: 'Paytm', other: 'Another UPI app', qr: 'QR code' }, KIND = { full: 'Full payment (100%)', short: 'Rest of the full payment' };
export function PaymentCard({ payment: p }) {
  const [rejecting, setRejecting] = useState(false), { busy, error, run } = useAction(), [amount, setAmount] = useState(toRupees(p.amountExpected));
  const verify = (e) => { const f = formData(e); run(() => admin('verifyPayment', { paymentId: p.id, amount: toPaise(f.amount), seenInBank: f.seen === 'on' })); };
  return <section className="panel"><div className="two"><PrivateImage path={p.proofPath} alt={`Payment screenshot for ${p.orderId}`} /><div className="stack lg"><h2><Link to={`/admin/orders/${p.orderId}`}>{p.orderId}</Link></h2>
    <dl className="facts"><dt>Customer</dt><dd>{p.customerName}</dd><dt>For</dt><dd>{KIND[p.kind]}</dd><dt>Expected</dt><dd>{formatINR(p.amountExpected)}</dd>{p.utr && <><dt>UTR</dt><dd>{p.utr}</dd></>}<dt>Paid with</dt><dd>{APP[p.app]}</dd><dt>Sent</dt><dd>{day(p.submittedAt)}</dd></dl>
    {p.duplicateRef && <p className="error">{p.utr ? 'This transaction reference' : 'This same screenshot'} was already sent for another payment. Check carefully.</p>}
    {rejecting ? <form className="stack" onSubmit={(e) => { const f = formData(e); run(() => admin('rejectPayment', { paymentId: p.id, reason: f.reason })); }}><Field label="Reason the customer will see" name="reason" required maxLength={300} placeholder="We couldn't find this payment. Please check it in your UPI app." /><ErrorBox>{error}</ErrorBox><div className="row"><button className="btn sm pink" disabled={busy}>Reject payment</button><button type="button" className="link" onClick={() => setRejecting(false)}>Go back</button></div></form>
      : <form className="stack" onSubmit={verify}><Field label="Amount you received (₹)" name="amount" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />{toPaise(amount) !== p.amountExpected && <p className="note blush">This is different from the expected {formatINR(p.amountExpected)}. The order is confirmed only once the full amount is in.</p>}<label className="row strong" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}><input type="checkbox" name="seen" required /><span>I have seen this money in my own bank or UPI app</span></label><ErrorBox>{error}</ErrorBox><div className="row"><button className="btn sm" disabled={busy}>Verify payment</button><button type="button" className="btn sm pink" onClick={() => setRejecting(true)}>Reject</button></div></form>}</div></div></section>;
}
export function Payments() {
  const { payments } = useData(), sorted = [...payments].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)), waiting = sorted.filter((p) => p.status === 'submitted').reverse(), rest = sorted.filter((p) => p.status !== 'submitted'), [seen, setSeen] = useState('');
  return <><div className="row between"><h1>Payments to check</h1><ExportButtons kind="payments" rows={sorted} /></div><p>A screenshot can be edited or reused. Only verify money you can see in your own account.</p>
    {waiting.length ? waiting.map((p) => <PaymentCard key={p.id} payment={p} />) : <section className="panel linen"><h2>All caught up</h2><p>New payment proofs appear here as soon as a customer sends one.</p></section>}
    {rest.length > 0 && <section className="panel"><h2>Payment history</h2><div className="table"><table><thead><tr><th>Date</th><th>Order</th><th>Customer</th><th>Reference</th><th>Result</th><th className="num">Amount</th><th>Proof</th></tr></thead><tbody>{rest.map((p) => <tr key={p.id}><td>{day(p.verifiedAt)}</td><td><Link to={`/admin/orders/${p.orderId}`}>{p.orderId}</Link></td><td>{p.customerName}</td><td>{p.utr || '-'}</td><td>{p.direction === 'out' ? 'Refunded' : p.status === 'verified' ? 'Verified' : 'Rejected'}</td><td className="num">{p.direction === 'out' ? '-' : ''}{formatINR(p.amountReceived ?? p.amountExpected)}</td><td>{p.proofPath && <button className="link" style={{ padding: 0 }} onClick={() => setSeen(seen === p.proofPath ? '' : p.proofPath)}>{seen === p.proofPath ? 'Hide' : 'View'}</button>}</td></tr>)}</tbody></table></div>{seen && <PrivateImage path={seen} alt="Payment screenshot" />}</section>}</>;
}
export function Invoices() {
  const { orders } = useData(), rows = orders.filter((o) => o.invoiceNumber).sort((a, b) => b.invoiceNumber.localeCompare(a.invoiceNumber));
  return <><h1>Invoices and receipts</h1><p>Each order gets its invoice number when its full payment is verified.</p><section className="panel">{rows.length ? <div className="table"><table><thead><tr><th>Invoice</th><th>Order</th><th>Customer</th><th>Status</th><th className="num">Total</th><th className="num">Refunded</th><th>PDFs</th></tr></thead><tbody>{rows.map((o) => <tr key={o.id}><td>{o.invoiceNumber}<br />{day(o.invoiceDate)}</td><td><Link to={`/admin/orders/${o.id}`}>{o.id}</Link></td><td>{o.customer.name}</td><td><Status s={o.status} /></td><td className="num">{formatINR(orderTotal(o))}</td><td className="num">{formatINR(o.refunded)}</td><td><DocButtons order={o} /></td></tr>)}</tbody></table></div> : <p>No invoices yet.</p>}</section></>;
}
