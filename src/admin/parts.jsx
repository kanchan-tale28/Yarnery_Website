import { useEffect, useRef, useState } from 'react';
import { balance, orderTotal, paymentState } from '@core/money.js';
import { categoryName } from '../components/ui.jsx';
import { day, download, toRupees, useAction } from '../lib/util.js';

export const TONE = { 'Received': 'cream', 'Payment Pending': 'blush', 'Confirmed': 'petal', 'Processing': 'petal', 'Ready to Ship': 'blush', 'Shipped': 'linen', 'Delivered': 'linen', 'Cancelled': 'pink' };
export const Status = ({ s }) => <span className={`tag ${TONE[s] ?? ''}`}>{s}</span>;
export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} aria-label={title} onClose={onClose}><div className="stack lg"><div className="row between"><h2>{title}</h2><button type="button" className="btn sm white" onClick={() => ref.current.close()}>Close</button></div>{children}</div></dialog>;
}

const r = (p) => (p === null || p === undefined ? '' : Number(toRupees(p)));
export const EXPORTS = {
  orders: ['Orders', (o) => ({ 'Order': o.id, 'Date': day(o.createdAt), 'Status': o.status, 'Customer': o.customer.name, 'Phone': o.customer.phone, 'City': o.customer.address.city, 'State': o.customer.address.state, 'Items': o.items.map((i) => `${i.name} x ${i.qty}`).join('; '), 'Items total (INR)': r(o.subtotal), 'Courier (INR)': r(o.shippingFee), 'Total (INR)': r(orderTotal(o)), 'Paid (INR)': r(o.amountPaid), 'Left to pay (INR)': r(balance(o)), 'Refunded (INR)': r(o.refunded), 'Payment': paymentState(o), 'Invoice': o.invoiceNumber, 'Courier name': o.courier, 'Tracking': o.trackingNumber })],
  payments: ['Payments', (p) => ({ 'Payment': p.id, 'Order': p.orderId, 'Customer': p.customerName, 'Type': p.kind, 'Status': p.status, 'Expected (INR)': r(p.amountExpected), 'Received (INR)': r(p.amountReceived === null ? null : p.direction === 'out' ? -p.amountReceived : p.amountReceived), 'Reference': p.utr, 'Receipt': p.receiptNumber ?? '', 'Sent': day(p.submittedAt), 'Checked': day(p.verifiedAt) })],
  expenses: ['Expenses', (e) => ({ 'Date': e.date, 'What': e.title, 'Category': e.category, 'Amount (INR)': r(e.amount), 'Note': e.note })],
  customers: ['Customers', (c) => ({ 'Name': c.name, 'Phone': c.phone, 'Email': c.email, 'Address': [c.address.line1, c.address.line2].filter(Boolean).join(', '), 'City': c.address.city, 'State': c.address.state, 'PIN': c.address.pincode, 'First order': day(c.firstOrderAt), 'Note': c.ownerNote })],
  products: ['Products', (p) => ({ 'Product': p.name, 'Category': categoryName(p.category), 'Price (INR)': r(p.price), 'Variants': (p.variants ?? []).map((x) => `${x.name}: ${r(x.price ?? p.price)}${x.stock === null ? '' : `, ${x.stock} left`}`).join('; '), 'Availability': p.availability, 'Stock': p.stock ?? '', 'On the site': p.published ? 'Yes' : 'No' })],
};
const stamp = () => new Date().toISOString().slice(0, 10);
// A leading = + - @ in typed text could run as a formula when the file is opened, so it is defused.
const safe = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
export function toCsv(rows) {
  if (!rows.length) return '';
  const cell = (v) => { const s = String(safe(v) ?? ''); return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  return '\ufeff' + [Object.keys(rows[0]), ...rows.map(Object.values)].map((x) => x.map(cell).join(',')).join('\r\n');
}
async function excel(sheets, file) {
  const write = (await import('write-excel-file/browser')).default;
  const blob = await write(sheets.map(({ name, rows }) => {
    const keys = Object.keys(rows[0]);
    return { sheet: name, stickyRowsCount: 1, columns: keys.map((k) => ({ width: Math.min(44, Math.max(k.length, ...rows.map((x) => String(x[k] ?? '').length)) + 3) })), data: [keys.map((k) => ({ value: k, fontWeight: 'bold', backgroundColor: '#E8D8C8' })), ...rows.map((x) => keys.map((k) => (x[k] === '' || x[k] === null || x[k] === undefined ? null : { value: x[k], type: typeof x[k] === 'number' ? Number : String })))] };
  })).toBlob();
  await download(file, blob);
}
export function ExportButtons({ kind, rows }) {
  const { busy, error, run } = useAction(), [name, map] = EXPORTS[kind], out = () => rows.map(map);
  return <div className="row"><button className="btn sm white" disabled={!rows.length} onClick={() => run(() => download(`Yarnery-${kind}-${stamp()}.csv`, new Blob([toCsv(out())], { type: 'text/csv;charset=utf-8' })))}>CSV</button><button className="btn sm white" disabled={!rows.length || busy} onClick={() => run(() => excel([{ name, rows: out() }], `Yarnery-${kind}-${stamp()}.xlsx`))}>Excel</button>{error && <span className="error">{error}</span>}</div>;
}
export function ExportEverything({ data }) {
  const { busy, error, run } = useAction(), sheets = Object.entries(EXPORTS).filter(([k]) => data[k].length).map(([k, [name, map]]) => ({ name, rows: data[k].map(map) }));
  return <div className="row"><button className="btn sm white" disabled={!sheets.length || busy} onClick={() => run(() => excel(sheets, `Yarnery-records-${stamp()}.xlsx`))}>Export all records to Excel</button>{error && <span className="error">{error}</span>}</div>;
}

/** Asks once more before something that can't be undone. */
export function Sure({ label, question, onYes, className = 'link' }) {
  const [ask, setAsk] = useState(false);
  return ask ? <span className="row note blush" role="group" aria-label={question}><span>{question}</span><button type="button" className="btn sm" autoFocus onClick={() => { setAsk(false); onYes(); }}>Yes</button><button type="button" className="link" onClick={() => setAsk(false)}>No</button></span> : <button type="button" className={className} onClick={() => setAsk(true)}>{label}</button>;
}
