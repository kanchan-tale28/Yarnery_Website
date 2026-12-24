// Turns real database records into dashboard figures. Nothing here is typed in by hand:
// no records means zeros.
//   Revenue = payments you verified, minus refunds, in the month the money was verified.
//   Profit  = revenue minus the expenses you entered.
import { istDay } from './util.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const signed = (p) => (p.direction === 'out' ? -p.amountReceived : p.amountReceived);
const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0);
const isSale = (o) => o.status !== 'Cancelled' && !!o.invoiceNumber;

export function analyse({ orders = [], payments = [], expenses = [] }, year) {
  const money = payments.filter((p) => p.status === 'verified').map((p) => ({ ...p, day: istDay(p.verifiedAt) }));
  const sales = orders.filter(isSale).map((o) => ({ ...o, day: istDay(o.createdAt) }));
  const inPeriod = (day) => !year || day.startsWith(String(year));
  const block = (prefix) => {
    const revenue = sum(money.filter((p) => p.day.startsWith(prefix)), signed);
    const spent = sum(expenses.filter((e) => e.date.startsWith(prefix)), (e) => e.amount);
    return { revenue, expenses: spent, profit: revenue - spent, orders: sales.filter((o) => o.day.startsWith(prefix)).length };
  };
  const years = [...new Set([...money.map((p) => p.day), ...sales.map((o) => o.day), ...expenses.map((e) => e.date)].map((d) => d.slice(0, 4)))].sort();
  const monthly = year ? MONTHS.map((label, i) => ({ label, ...block(`${year}-${String(i + 1).padStart(2, '0')}`) })) : [];
  const yearly = years.map((label) => ({ label, ...block(label) }));

  const chosen = sales.filter((o) => inPeriod(o.day)), products = new Map(), people = new Map(), byType = new Map();
  for (const o of chosen) {
    for (const i of o.items) {
      const key = i.productId || `custom:${i.name}`, row = products.get(key) ?? { key, name: i.name, qty: 0, value: 0 };
      row.qty += i.qty; row.value += i.qty * i.price; products.set(key, row);
    }
  }
  for (const o of sales) {
    const row = people.get(o.customer.phone) ?? { phone: o.customer.phone, name: o.customer.name, orders: 0, value: 0 };
    row.orders += 1; row.value += o.amountPaid - (o.refunded ?? 0); people.set(o.customer.phone, row);
  }
  for (const e of expenses.filter((x) => inPeriod(x.date))) byType.set(e.category, (byType.get(e.category) ?? 0) + e.amount);
  const revenue = sum(money.filter((p) => inPeriod(p.day)), signed), spent = sum([...byType.values()], (x) => x);
  const buyers = [...people.values()];
  return {
    years, monthly, yearly,
    totals: {
      revenue, expenses: spent, profit: revenue - spent, orders: chosen.length,
      averageOrder: chosen.length ? Math.round(sum(chosen, (o) => o.subtotal) / chosen.length) : 0,
    },
    bestsellers: [...products.values()].sort((a, b) => b.qty - a.qty || b.value - a.value),
    repeatCustomers: buyers.filter((b) => b.orders > 1).sort((a, b) => b.orders - a.orders || b.value - a.value),
    customerCount: buyers.length,
    expensesByCategory: [...byType].map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount),
  };
}
