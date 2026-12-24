import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { analyse } from '@core/analytics.js';
import { admin } from '../lib/backend/index.js';
import { day, formatINR } from '../lib/util.js';
import { useData } from './Admin.jsx';
import { ExportEverything } from './parts.jsx';

const PLUM = '#76584B', SAND = '#C98A97', INK = '#4F382F';
const signed = (p) => (p < 0 ? `-${formatINR(-p)}` : formatINR(p));
const short = (p) => { const r = p / 100, a = Math.abs(r); return `${r < 0 ? '-' : ''}₹${a >= 1e5 ? `${+(a / 1e5).toFixed(1)}L` : a >= 1000 ? `${+(a / 1000).toFixed(1)}k` : Math.round(a * 100) / 100}`; };
function Tip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return <div className="tip"><b className="strong">{label}</b>{payload.map((p) => <div key={p.dataKey}><i style={{ background: p.fill }} />{p.name}: {p.dataKey === 'qty' ? d.qty : signed(p.value)}</div>)}{'orders' in d && <div>Orders: {d.orders}</div>}</div>;
}
const axis = { stroke: INK, tick: { fill: INK, fontSize: 14 }, tickLine: false };

export default function Overview() {
  const data = useData(), [period, setPeriod] = useState(String(new Date().getFullYear())), [view, setView] = useState('money'), [table, setTable] = useState(false);
  const year = period === 'all' ? 0 : Number(period), a = useMemo(() => analyse(data, year), [data, year]);
  const years = [...new Set([String(new Date().getFullYear()), ...a.years])].sort().reverse(), rows = year ? a.monthly : a.yearly;
  const notes = [...data.notifications].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 8), open = data.orders.filter((o) => !['Delivered', 'Cancelled'].includes(o.status)).length;
  const low = data.products.filter((p) => p.availability === 'in_stock' && p.stock <= 2), any = rows.some((r) => r.revenue || r.expenses);
  return <>
    <div className="row between"><h1>Overview</h1><ExportEverything data={data} /></div>
    <div className="row"><label className="field" style={{ minWidth: 190 }}>Period<select value={period} onChange={(e) => setPeriod(e.target.value)}>{years.map((y) => <option key={y} value={y}>{y}, month by month</option>)}<option value="all">All years</option></select></label></div>
    <div className="stats">{[['Revenue', signed(a.totals.revenue)], ['Expenses', signed(a.totals.expenses)], ['Profit', signed(a.totals.profit)], ['Confirmed orders', a.totals.orders], ['Average order', formatINR(a.totals.averageOrder)], ['Open orders now', open]].map(([t, n]) => <div key={t} className="stat"><span>{t}</span><strong>{n}</strong></div>)}</div>
    <p className="small">Revenue is payments you verified, minus refunds. Profit is revenue minus the expenses you entered. Open orders covers all dates.</p>
    <section className="panel"><div className="row between"><h2>{view === 'money' ? 'Revenue and expenses' : 'Profit'}</h2><div className="chips">{[['money', 'Revenue and expenses'], ['profit', 'Profit']].map(([k, t]) => <button key={k} className="chip cream" aria-pressed={view === k} onClick={() => setView(k)}>{t}</button>)}<button className="chip cream" aria-pressed={table} onClick={() => setTable(!table)}>Table</button></div></div>
      {!any ? <p>No verified payments or expenses in this period yet. The chart fills in as you add them.</p> : table ? <div className="table"><table><thead><tr><th>Period</th><th className="num">Revenue</th><th className="num">Expenses</th><th className="num">Profit</th><th className="num">Orders</th></tr></thead><tbody>{rows.map((r) => <tr key={r.label}><td>{r.label}</td><td className="num">{signed(r.revenue)}</td><td className="num">{signed(r.expenses)}</td><td className="num">{signed(r.profit)}</td><td className="num">{r.orders}</td></tr>)}</tbody></table></div>
        : <ResponsiveContainer width="100%" height={320}><BarChart data={rows} barGap={2} margin={{ top: 8, right: 8, left: 4 }}><CartesianGrid vertical={false} stroke="#E8D8C8" /><XAxis dataKey="label" {...axis} /><YAxis tickFormatter={short} width={64} {...axis} axisLine={false} /><Tooltip content={<Tip />} cursor={{ fill: '#F7F1E8' }} />
          {view === 'money' && <Legend itemSorter={null} formatter={(t) => <span style={{ color: INK }}>{t}</span>} />}{view === 'money' ? [<Bar isAnimationActive={false} key="r" dataKey="revenue" name="Revenue" fill={PLUM} radius={[4, 4, 0, 0]} maxBarSize={24} />, <Bar isAnimationActive={false} key="e" dataKey="expenses" name="Expenses" fill={SAND} radius={[4, 4, 0, 0]} maxBarSize={24} />] : [<ReferenceLine key="z" y={0} stroke={INK} />, <Bar isAnimationActive={false} key="p" dataKey="profit" name="Profit" fill={PLUM} radius={[4, 4, 0, 0]} maxBarSize={30} />]}</BarChart></ResponsiveContainer>}</section>
    <div className="two">
      <section className="panel"><h2>Bestsellers</h2>{a.bestsellers.length ? <ResponsiveContainer width="100%" height={Math.min(6, a.bestsellers.length) * 46 + 40}><BarChart layout="vertical" data={a.bestsellers.slice(0, 6)} margin={{ right: 24 }}><XAxis type="number" allowDecimals={false} {...axis} /><YAxis type="category" dataKey="name" width={130} {...axis} axisLine={false} /><Tooltip content={<Tip />} cursor={{ fill: '#F7F1E8' }} /><Bar isAnimationActive={false} dataKey="qty" name="Sold" fill={PLUM} radius={[0, 4, 4, 0]} maxBarSize={22} label={{ position: 'right', fill: INK }} /></BarChart></ResponsiveContainer> : <p>Your bestsellers appear after your first confirmed order in this period.</p>}</section>
      <section className="panel"><h2>Repeat customers</h2>{a.repeatCustomers.length ? <><p>{a.repeatCustomers.length} of {a.customerCount} buyers came back, across all time.</p><div className="table"><table><thead><tr><th>Customer</th><th className="num">Orders</th><th className="num">Paid</th></tr></thead><tbody>{a.repeatCustomers.slice(0, 6).map((c) => <tr key={c.phone}><td>{c.name}</td><td className="num">{c.orders}</td><td className="num">{formatINR(c.value)}</td></tr>)}</tbody></table></div></> : <p>Customers with two or more confirmed orders appear here.</p>}</section>
      <section className="panel"><h2>What's new</h2>{notes.length ? <ul className="stack sm">{notes.map((n) => <li key={n.id} className={n.read ? '' : 'unread'} style={{ padding: '10px 14px' }}><Link className={n.read ? '' : 'strong'} to={`/admin/${n.link}`} onClick={() => !n.read && admin('readNotification', { id: n.id }).catch(console.warn)}>{n.title}</Link><br /><span className="small">{day(n.createdAt)}{n.read ? '' : ', new'}</span></li>)}</ul> : <p>New orders, payment proofs, requests and messages show up here.</p>}</section>
      <section className="panel"><h2>Low stock</h2>{low.length ? <ul className="stack sm">{low.map((p) => <li key={p.id} className="row between"><span>{p.name}</span><span className="tag blush">{p.stock ? `${p.stock} left` : 'Sold out'}</span></li>)}</ul> : <p>Nothing is running low.</p>}{a.expensesByCategory.length > 0 && <><h3>Where the money went</h3><div className="lines">{a.expensesByCategory.map((e) => <div key={e.label}><span>{e.label}</span><span>{formatINR(e.amount)}</span></div>)}</div></>}</section>
    </div></>;
}
