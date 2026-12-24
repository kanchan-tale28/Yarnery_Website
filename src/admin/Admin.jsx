import { createContext, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { ErrorBox, Field } from '../components/ui.jsx';
import { logo } from '../lib/art.js';
import { FREE, PRACTICE, signIn, signOut, watch, watchOwner } from '../lib/backend/index.js';
import { formData, useAction, usePage } from '../lib/util.js';
import Overview from './Overview.jsx';
import { OrderDetail, Orders } from './Orders.jsx';
import { Invoices, Payments } from './Payments.jsx';
import Products from './Products.jsx';
import { Customers, Expenses, Photos, Requests, Settings, Voices } from './Others.jsx';

const Data = createContext(null);
export const useData = () => useContext(Data);
const COLLECTIONS = ['orders', 'payments', 'products', 'customers', 'expenses', 'customRequests', 'reviews', 'gallery', 'messages', 'notifications'];

function Desk() {
  const [data, setData] = useState({}), [error, setError] = useState('');
  useEffect(() => { const stops = COLLECTIONS.map((c) => watch(c, (rows) => setData((d) => ({ ...d, [c]: rows })), () => setError('Some data could not load. Please refresh the page.'))); return () => stops.forEach((s) => s()); }, []);
  const ready = COLLECTIONS.every((c) => data[c]) || !!error, d = Object.fromEntries(COLLECTIONS.map((c) => [c, data[c] ?? []]));
  const waiting = d.payments.filter((p) => p.status === 'submitted').length, fresh = d.customRequests.filter((r) => r.status === 'New').length, voices = d.messages.filter((m) => !m.done).length + d.reviews.filter((r) => !r.approved).length;
  useEffect(() => { document.title = waiting ? `(${waiting}) Yarnery admin` : 'Yarnery admin'; }, [waiting]);
  const nav = [['', 'Overview'], ['orders', 'Orders'], ['payments', 'Payments', waiting], ['invoices', 'Invoices and receipts'], ['products', 'Products'], ['photos', 'Page photos'], ['requests', 'Custom requests', fresh], ['customers', 'Customers'], ['expenses', 'Expenses'], ['reviews', 'Reviews and messages', voices], ['settings', 'Settings']];
  return (
    <Data.Provider value={d}><div className="adm">
      <aside className="side"><nav aria-label="Admin"><p className="title"><img src={logo['word-ivory']} alt="Yarnery" /><span>Owner dashboard</span></p>{nav.map(([to, t, n]) => <NavLink key={to} end={!to} to={`/admin/${to}`}>{t}{n > 0 && <b>{n}</b>}</NavLink>)}<Link to="/">View shop</Link><a href="#out" onClick={(e) => { e.preventDefault(); signOut(); }}>Sign out</a></nav></aside>
      <main className="main">{PRACTICE && <p className="note blush">Practice mode: everything here is stored in this browser only.</p>}<ErrorBox>{error}</ErrorBox>
        {ready ? <Routes><Route index element={<Overview />} /><Route path="orders" element={<Orders />} /><Route path="orders/:id" element={<OrderDetail />} /><Route path="payments" element={<Payments />} /><Route path="invoices" element={<Invoices />} /><Route path="products" element={<Products />} /><Route path="photos" element={<Photos />} /><Route path="requests" element={<Requests />} /><Route path="customers" element={<Customers />} /><Route path="expenses" element={<Expenses />} /><Route path="reviews" element={<Voices />} /><Route path="settings" element={<Settings />} /></Routes> : <p role="status">Loading your records</p>}</main>
    </div></Data.Provider>
  );
}
export default function Admin() {
  usePage('Owner sign in');
  const [me, setMe] = useState(null), { busy, error, run } = useAction();
  useEffect(() => watchOwner(setMe), []);
  if (!me) return null;
  if (me.isAdmin) return <Desk />;
  return <div className="wrap page" style={{ maxWidth: 520, paddingTop: 80 }}><section className="panel" style={{ justifyItems: 'center', textAlign: 'center' }}><img src={logo.full} alt="Yarnery" width="170" /><h1 style={{ fontSize: 38 }}>Owner sign in</h1><p>{PRACTICE ? 'This is the practice version, so there is no password.' : FREE ? 'Enter the owner password you chose.' : 'Use the Google account that owns Yarnery.'}</p>
    {me.signedIn && !busy && <p className="note blush">{me.email} isn't an owner account.</p>}<ErrorBox>{error}</ErrorBox>{FREE ? <form className="stack" style={{ width: '100%', textAlign: 'left' }} onSubmit={(e) => { const { password } = formData(e); run(() => signIn(password)); }}><Field label="Owner password" name="password" type="password" autoComplete="current-password" required /><button className="btn" disabled={busy}>{busy ? 'Checking' : 'Sign in'}</button></form> : <button className="btn" disabled={busy} onClick={() => run(() => signIn())}>{PRACTICE ? 'Open practice dashboard' : 'Sign in with Google'}</button>}{me.signedIn && <button className="link" onClick={signOut}>Use another account</button>}<Link to="/">Back to the shop</Link></section></div>;
}
