import test from 'node:test';
import assert from 'node:assert/strict';
import { runShop, runAdmin } from '../functions/core/index.js';
import { createMemoryStore, createMemoryFiles } from '../functions/core/memory-store.js';
import { analyse } from '../functions/core/analytics.js';
import { financialYear, istDay } from '../functions/core/util.js';

const PNG = { data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' };
const customer = { name: 'Test Buyer', phone: '+91 98765 43210', email: '', address: { line1: '1 Test Lane', city: 'Pune', state: 'Maharashtra', pincode: '411001' } };
function shop() {
  const store = createMemoryStore(); let clock = Date.parse('2026-12-24T10:00:00Z');
  const ctx = { store, files: createMemoryFiles(store), now: () => new Date(clock).toISOString(), ipKey: 'ip', isAdmin: false };
  const own = { ...ctx, isAdmin: true };
  return { store, ctx, S: (a, i) => runShop(ctx, a, i), A: (a, i) => runAdmin(own, a, i), at: (iso) => { clock = Date.parse(iso); } };
}
const product = (x = {}) => ({ name: 'Bear', category: 'plushies', price: 49900, availability: 'in_stock', stock: 3, published: true, images: [], ...x });
let k = 0; const order = (id, x = {}) => ({ requestKey: `key${++k}`, items: [{ productId: id, qty: 1 }], customer, ...x });
const code = (c, m) => (e) => e.code === c && (!m || m.test(e.message));

test('full journey: pay 100%, verify, ship, deliver, review', async () => {
  const s = shop(); await s.A('saveSettings', { upiId: 'yarn@bank', shippingFee: 8000 });
  const { id } = await s.A('saveProduct', product());
  const { orderId } = await s.S('placeOrder', order(id)), who = { orderId, phone: '9876543210' };
  assert.equal((await s.store.get(`products/${id}`)).stock, 2);
  let o = await s.S('getOrder', who);
  assert.equal(o.status, 'Received'); assert.deepEqual(o.next, { kind: 'full', amount: 57900 }, 'the whole order, courier included');
  await s.S('submitPaymentProof', { ...who, image: PNG });
  o = await s.S('getOrder', who);
  assert.equal(o.status, 'Payment Pending'); assert.equal(o.amountPaid, 0, 'a screenshot is never money'); assert.equal(o.invoiceNumber, '');
  await assert.rejects(s.S('submitPaymentProof', { ...who, image: PNG }), code('failed-precondition'));
  for (const status of ['Confirmed', 'Processing', 'Shipped']) await assert.rejects(s.A('updateStatus', { orderId, status }), code('failed-precondition', /full payment/));
  const [p] = await s.store.list('payments');
  await assert.rejects(s.A('verifyPayment', { paymentId: p.id, amount: 57900 }), code('failed-precondition', /seen this money/));
  await s.A('verifyPayment', { paymentId: p.id, amount: 57900, seenInBank: true });
  await assert.rejects(s.A('verifyPayment', { paymentId: p.id, amount: 57900, seenInBank: true }), code('failed-precondition', /already/));
  o = await s.S('getOrder', who);
  assert.equal(o.status, 'Confirmed'); assert.equal(o.paymentState, 'Paid in full'); assert.equal(o.next, null);
  assert.equal(o.invoiceNumber, 'YRN/26-27/0001'); assert.equal(o.payments[0].receiptNumber, 'RCT/26-27/0001');
  await assert.rejects(s.A('updateShipping', { orderId, shippingFee: 9000 }), code('failed-precondition', /once the customer has paid/));
  await s.A('updateStatus', { orderId, status: 'Ready to Ship' });
  await assert.rejects(s.A('updateStatus', { orderId, status: 'Shipped' }), code('failed-precondition', /courier name/));
  await s.A('updateShipping', { orderId, shippingFee: 8000, courier: 'India Post', trackingNumber: 'EA1' });
  await s.A('updateStatus', { orderId, status: 'Shipped' });
  await assert.rejects(s.S('submitReview', { ...who, rating: 5, text: 'x', displayName: 'T' }), code('failed-precondition'));
  await s.A('updateStatus', { orderId, status: 'Delivered' });
  await s.S('submitReview', { ...who, rating: 5, text: 'Lovely', displayName: 'T', image: PNG });
  await assert.rejects(s.S('submitReview', { ...who, rating: 5, text: 'x', displayName: 'T' }), code('already-exists'));
  assert.equal((await s.store.list('notifications')).filter((n) => n.type === 'payment').length, 1);
});

test('no payment is asked for until the courier charge is known', async () => {
  const s = shop(); const { id } = await s.A('saveProduct', product());
  const { orderId } = await s.S('placeOrder', order(id)), who = { orderId, phone: '9876543210' };
  let o = await s.S('getOrder', who); assert.equal(o.next, null); assert.equal(o.awaitingCourier, true);
  await assert.rejects(s.S('submitPaymentProof', { ...who, image: PNG }), code('failed-precondition'));
  await assert.rejects(s.A('recordPayment', { orderId, amount: 49900 }), code('failed-precondition', /courier charge/));
  await s.A('updateShipping', { orderId, shippingFee: 0 });
  o = await s.S('getOrder', who); assert.deepEqual(o.next, { kind: 'full', amount: 49900 });
});

test('prices come from the database and unpriced products cannot be bought', async () => {
  const s = shop();
  const a = await s.A('saveProduct', product());
  const { orderId } = await s.S('placeOrder', order(a.id, { items: [{ productId: a.id, qty: 1, price: 1 }], subtotal: 1 }));
  assert.equal((await s.store.get(`orders/${orderId}`)).subtotal, 49900);
  for (const bad of [{ price: null }, { availability: 'unset' }, { published: false }, { stock: 0 }, { availability: 'sold_out' }]) {
    const b = await s.A('saveProduct', product(bad));
    await assert.rejects(s.S('placeOrder', order(b.id)), code('failed-precondition'));
  }
});

test('stock cannot be oversold, and double clicks make one order', async () => {
  const s = shop(); const { id } = await s.A('saveProduct', product({ stock: 1 }));
  const r = await Promise.allSettled([s.S('placeOrder', order(id)), s.S('placeOrder', order(id))]);
  assert.deepEqual(r.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  const b = await s.A('saveProduct', product()); const same = order(b.id);
  const [x, y] = [await s.S('placeOrder', same), await s.S('placeOrder', same)];
  assert.equal(x.orderId, y.orderId); assert.equal((await s.store.get(`products/${b.id}`)).stock, 2);
});

test('cancelling returns stock once', async () => {
  const s = shop(); const { id } = await s.A('saveProduct', product());
  const { orderId } = await s.S('placeOrder', order(id));
  await s.A('updateStatus', { orderId, status: 'Cancelled' });
  assert.equal((await s.store.get(`products/${id}`)).stock, 3);
  await assert.rejects(s.A('updateStatus', { orderId, status: 'Cancelled' }));
  assert.equal((await s.S('getOrder', { orderId, phone: '9876543210' })).next, null);
});

test('wrong phone and unknown order look the same; tracking is rate limited', async () => {
  const s = shop(); const { id } = await s.A('saveProduct', product());
  const { orderId } = await s.S('placeOrder', order(id));
  const msg = async (i) => s.S('getOrder', i).then(() => '', (e) => e.message);
  assert.equal(await msg({ orderId, phone: '9123456789' }), await msg({ orderId: 'YRN-1-X', phone: '9123456789' }));
  let last; for (let i = 0; i < 45; i++) last = await s.S('getOrder', { orderId, phone: '9123456789' }).catch((e) => e.code);
  assert.equal(last, 'resource-exhausted');
});

test('customers cannot run owner actions', async () => {
  const s = shop();
  for (const a of ['verifyPayment', 'saveProduct', 'getFile', 'saveSettings']) await assert.rejects(runAdmin(s.ctx, a, {}), code('permission-denied'));
  await assert.rejects(s.S('verifyPayment', {}), code('invalid-argument'));
  await assert.rejects(async () => s.S('constructor', {}), code('invalid-argument'));
});

test('uploads are checked by content', async () => {
  const s = shop(); const base = { name: 'A', phone: '9876543210', idea: 'Bee' };
  await assert.rejects(s.S('submitCustomRequest', { ...base, images: [{ data: 'data:image/png;base64,' + btoa('<script>alert(1)</script>xxxxxxxx') }] }), code('invalid-argument', /JPG, PNG or WebP/));
  await assert.rejects(s.S('submitCustomRequest', { ...base, images: [{ data: 'data:image/png;base64,iVBORw0KGgo' + 'A'.repeat(6_000_000) }] }), code('invalid-argument', /too big/));
  await assert.rejects(s.A('getFile', { path: 'private/../x.png' }), code('invalid-argument'));
});

test('rejected proof keeps the order unpaid and shows why; a screenshot sent twice is flagged', async () => {
  const s = shop(); await s.A('saveSettings', { shippingFee: 0 }); const { id } = await s.A('saveProduct', product());
  const one = await s.S('placeOrder', order(id)), two = await s.S('placeOrder', order(id)); const ph = { phone: '9876543210', image: PNG };
  await s.S('submitPaymentProof', { ...one, ...ph });
  await s.S('submitPaymentProof', { ...two, ...ph });
  const pays = await s.store.list('payments'); assert.deepEqual(pays.map((p) => p.duplicateRef), [false, true]);
  await s.A('rejectPayment', { paymentId: pays[1].id, reason: 'Money not received' });
  const o = await s.S('getOrder', { ...two, phone: ph.phone });
  assert.equal(o.amountPaid, 0); assert.equal(o.paymentIssue, 'Money not received'); assert.equal(o.next.kind, 'full');
  await s.A('verifyPayment', { paymentId: pays[0].id, amount: 10000, seenInBank: true });
  const short = await s.S('getOrder', { ...one, phone: ph.phone });
  assert.equal(short.status, 'Payment Pending', 'part of the money never confirms an order'); assert.deepEqual(short.next, { kind: 'short', amount: 39900 }); assert.equal(short.invoiceNumber, '');
});

test('analytics come only from records', async () => {
  assert.deepEqual(analyse({}, 2026).totals, { revenue: 0, expenses: 0, profit: 0, orders: 0, averageOrder: 0 });
  const s = shop(); await s.A('saveSettings', { shippingFee: 0 }); const { id } = await s.A('saveProduct', product({ stock: 10 }));
  for (const amt of [49900, 49900]) { const { orderId } = await s.S('placeOrder', order(id)); await s.A('recordPayment', { orderId, amount: amt }); var last = orderId; }
  const unpaid = await s.S('placeOrder', order(id)); assert.ok(unpaid);
  await s.A('recordRefund', { orderId: last, amount: 9900 });
  assert.equal((await s.S('getOrder', { orderId: last, phone: '9876543210' })).next, null, 'a refund never asks the customer to pay again');
  await assert.rejects(s.A('recordRefund', { orderId: last, amount: 49900 }), code('failed-precondition'));
  await s.A('saveExpense', { title: 'Yarn', category: 'Yarn', amount: 20000, date: '2026-11-30' });
  const data = { orders: await s.store.list('orders'), payments: await s.store.list('payments'), expenses: await s.store.list('expenses') };
  const r = analyse(data, 2026);
  assert.deepEqual(r.totals, { revenue: 89900, expenses: 20000, profit: 69900, orders: 2, averageOrder: 49900 });
  assert.equal(r.monthly[10].profit, -20000); assert.equal(r.monthly[11].revenue, 89900);
  assert.equal(r.bestsellers[0].qty, 2); assert.equal(r.repeatCustomers[0].orders, 2);
  assert.equal(r.yearly[0].profit, 69900);
});

test('dates use India time', () => {
  assert.equal(istDay('2026-12-31T19:00:00Z'), '2027-01-01');
  assert.equal(financialYear('2027-03-31T18:00:00Z'), '26-27'); assert.equal(financialYear('2027-03-31T19:00:00Z'), '27-28');
});

test('review photos stay private until approved', async () => {
  const s = shop(); const { id } = await s.A('saveProduct', product());
  const { orderId } = await s.S('placeOrder', order(id)); await s.A('updateShipping', { orderId, shippingFee: 0, courier: 'X' });
  await s.A('recordPayment', { orderId, amount: 49900 });
  for (const status of ['Ready to Ship', 'Shipped', 'Delivered']) await s.A('updateStatus', { orderId, status });
  await s.S('submitReview', { orderId, phone: '9876543210', rating: 4, text: 'Good', displayName: 'T', image: PNG });
  let [r] = await s.store.list('reviews'); assert.equal(r.photoUrl, ''); assert.equal(r.approved, false);
  await s.A('moderateReview', { id: r.id, approved: true }); [r] = await s.store.list('reviews'); assert.ok(r.photoUrl);
  await s.A('moderateReview', { id: r.id, approved: false }); [r] = await s.store.list('reviews'); assert.equal(r.photoUrl, '');
});

test('variants have their own price and stock, and cancelling restores each one', async () => {
  const s = shop();
  const { id } = await s.A('saveProduct', product({ variants: [{ name: 'Pink', stock: 2, price: null }, { name: 'Large', stock: 1, price: 69900 }] }));
  let p = await s.store.get(`products/${id}`); const [pink, large] = p.variants; assert.equal(p.stock, 3);
  const buy = (items) => s.S('placeOrder', order(id, { items: items.map(([variantId, qty]) => ({ productId: id, variantId, qty })) }));
  await assert.rejects(buy([[undefined, 1]]), code('failed-precondition')); await assert.rejects(buy([['NOPE', 1]]), code('failed-precondition'));
  await assert.rejects(buy([[large.id, 2]]), code('failed-precondition', /Only 1 of Bear \(Large\)/));
  const { orderId } = await buy([[pink.id, 2], [large.id, 1]]);
  const o = await s.store.get(`orders/${orderId}`); assert.equal(o.subtotal, 2 * 49900 + 69900); assert.equal(o.items[1].name, 'Bear (Large)');
  p = await s.store.get(`products/${id}`); assert.deepEqual(p.variants.map((x) => x.stock), [0, 0]); assert.equal(p.stock, 0);
  await assert.rejects(buy([[pink.id, 1]]), code('failed-precondition'));
  await s.A('updateStatus', { orderId, status: 'Cancelled' });
  p = await s.store.get(`products/${id}`); assert.deepEqual(p.variants.map((x) => x.stock), [2, 1]); assert.equal(p.stock, 3);
});

test('editing keeps variant ids, refuses duplicate names, and never overwrites stock sold meanwhile', async () => {
  const s = shop(); const base = product({ variants: [{ name: 'Pink', stock: 2, price: null }], bestseller: true });
  const { id } = await s.A('saveProduct', base); let p = await s.store.get(`products/${id}`); assert.equal(p.bestseller, true);
  await assert.rejects(s.A('saveProduct', { ...base, variants: [...base.variants, { name: 'pink', stock: 1 }] }), code('invalid-argument', /two variants/));
  await s.S('placeOrder', order(id, { items: [{ productId: id, variantId: p.variants[0].id, qty: 1 }] }));
  await assert.rejects(s.A('saveProduct', { ...base, id, variants: p.variants, stockWas: 2 }), code('aborted'));
  await s.A('saveProduct', { ...base, id, variants: [{ ...p.variants[0], stock: 5 }], stockWas: 1 });
  const q = await s.store.get(`products/${id}`); assert.equal(q.variants[0].id, p.variants[0].id); assert.equal(q.stock, 5);
});

test('outside reviews are labelled, need confirmation, and can be removed; order reviews cannot be deleted', async () => {
  const s = shop(), base = { name: 'Real Person', rating: 5, text: 'Loved it', source: 'Instagram', image: PNG };
  await assert.rejects(s.A('addReview', base), code('failed-precondition', /real review/));
  await assert.rejects(s.A('addReview', { ...base, real: true, source: 'Made up' }), code('invalid-argument'));
  await assert.rejects(runAdmin(s.ctx, 'addReview', { ...base, real: true }), code('permission-denied'));
  await s.A('addReview', { ...base, real: true });
  const [r] = await s.store.list('reviews'); assert.equal(r.source, 'Instagram'); assert.equal(r.approved, true); assert.ok(r.photoUrl);
  await s.A('deleteReview', { id: r.id }); assert.equal((await s.store.list('reviews')).length, 0);
  await s.store.set('reviews/x', { id: 'x', approved: true }); await assert.rejects(s.A('deleteReview', { id: 'x' }), code('failed-precondition'));
});

test('page photos survive saving settings, and only known places are allowed', async () => {
  const s = shop(), { url } = await s.A('uploadPhoto', { folder: 'pages', image: PNG });
  await s.A('savePagePhoto', { slot: 'plushies', url }); await s.A('saveSettings', { upiId: 'a1@bank', shippingFee: 0 });
  let p = await s.store.get('settings/public'); assert.equal(p.photos.plushies, url); assert.equal(p.upiId, 'a1@bank');
  await assert.rejects(s.A('savePagePhoto', { slot: 'checkout', url }), code('invalid-argument'));
  await assert.rejects(s.A('savePagePhoto', { slot: 'about', url: 'https://x.com/a.png' }), code('invalid-argument'));
  await s.A('savePagePhoto', { slot: 'plushies', url: '' }); p = await s.store.get('settings/public'); assert.deepEqual(p.photos, {}); assert.equal(p.upiId, 'a1@bank');
});

test('My orders shows only orders whose number and phone both match, and guesses run out', async () => {
  const s = shop(); await s.A('saveSettings', { shippingFee: 5000 }); const { id } = await s.A('saveProduct', product());
  const a = (await s.S('placeOrder', order(id))).orderId; s.at('2026-12-25T10:00:00Z');
  const b = (await s.S('placeOrder', order(id))).orderId, phone = '9876543210';
  let r = (await s.S('getOrders', { orders: [{ orderId: a, phone }, { orderId: b, phone }, { orderId: a, phone }, { orderId: 'YRN-NOPE', phone }, null, { orderId: '../x', phone }] })).orders;
  assert.deepEqual(r.map((o) => o.id), [b, a], 'newest first, no repeats'); assert.deepEqual(r[0].next, { kind: 'full', amount: 54900 });
  assert.ok(!('customer' in r[0]) && !JSON.stringify(r).includes('Test Lane'), 'no address or phone in the list');
  assert.deepEqual((await s.S('getOrders', { orders: [{ orderId: a, phone: '9876543211' }] })).orders, []);
  const wrong = Array.from({ length: 30 }, () => ({ orderId: a, phone: '9876500000' }));
  await assert.rejects((async () => { for (let i = 0; i < 3; i++) await s.S('getOrders', { orders: wrong }); })(), code('resource-exhausted'));
});

test('payment proof needs only a screenshot', async () => {
  const s = shop(); await s.A('saveSettings', { shippingFee: 0 }); const { id } = await s.A('saveProduct', product());
  const { orderId } = await s.S('placeOrder', order(id)), who = { orderId, phone: '9876543210' };
  await assert.rejects(s.S('submitPaymentProof', who), code('invalid-argument', /screenshot/));
  await s.S('submitPaymentProof', { ...who, image: PNG });
  const [p] = await s.store.list('payments'); assert.equal(p.status, 'submitted'); assert.equal(p.duplicateRef, false);
});

test('deleting a test order leaves nothing behind and touches nothing else', async () => {
  const s = shop(); await s.A('saveSettings', { shippingFee: 0 }); const { id } = await s.A('saveProduct', product()), ph = '9876543210';
  const make = async (x) => { const { orderId } = await s.S('placeOrder', order(id, x)); await s.S('submitPaymentProof', { orderId, phone: x?.customer?.phone ?? ph, image: PNG }); const p = (await s.store.list('payments')).find((q) => q.orderId === orderId); await s.A('verifyPayment', { paymentId: p.id, amount: 49900, seenInBank: true }); return orderId; };
  const real = await make({ customer: { ...customer, phone: '9123456780', name: 'Real' } }), fake = await make();
  await s.A('updateShipping', { orderId: fake, shippingFee: 0, courier: 'X' }); for (const status of ['Ready to Ship', 'Shipped', 'Delivered']) await s.A('updateStatus', { orderId: fake, status });
  await s.S('submitReview', { orderId: fake, phone: ph, rating: 5, text: 'x', displayName: 'T', image: PNG });
  assert.equal((await s.store.get(`products/${id}`)).stock, 1);
  await assert.rejects(s.A('deleteOrder', { orderId: fake }), code('failed-precondition', /DELETE/));
  await assert.rejects(runAdmin(s.ctx, 'deleteOrder', { orderId: fake, confirm: 'DELETE' }), code('permission-denied'));
  await s.A('deleteOrder', { orderId: fake, confirm: 'delete' });
  assert.equal((await s.store.get(`products/${id}`)).stock, 2); assert.deepEqual((await s.store.list('orders')).map((o) => o.id), [real]);
  assert.equal((await s.store.list('payments')).length, 1); assert.equal((await s.store.list('reviews')).length, 0); assert.deepEqual((await s.store.list('customers')).map((c) => c.name), ['Real']);
  assert.ok(!(await s.store.list('notifications')).some((n) => n.title.includes(fake) || n.type === 'review')); assert.equal((await s.store.list('files')).length, 1);
  assert.equal((await s.store.get('counters/invoice-26-27')).n, 2, 'a real invoice exists, so numbers carry on');
  await s.A('deleteOrder', { orderId: real, confirm: 'DELETE' }); assert.equal(await s.store.get('counters/invoice-26-27'), null, 'nothing left, so numbers start again');
  assert.equal(analyse({ orders: await s.store.list('orders'), payments: await s.store.list('payments'), expenses: [] }, 2026).totals.revenue, 0);
  assert.equal((await s.store.get(await s.S('getOrder', { orderId: await make(), phone: ph }).then((o) => (assert.equal(o.invoiceNumber, 'YRN/26-27/0001'), `orders/${o.id}`)))).status, 'Confirmed');
});

test('a cancelled order is not put back in stock twice; messages and requests can be deleted', async () => {
  const s = shop(); await s.A('saveSettings', { shippingFee: 0 }); const { id } = await s.A('saveProduct', product());
  const { orderId } = await s.S('placeOrder', order(id)); await s.A('updateStatus', { orderId, status: 'Cancelled' }); await s.A('deleteOrder', { orderId, confirm: 'DELETE' });
  assert.equal((await s.store.get(`products/${id}`)).stock, 3);
  await s.S('submitMessage', { name: 'T', contact: 'x', message: 'x' }); await s.S('submitCustomRequest', { name: 'T', phone: '9876543210', idea: 'x', images: [PNG] });
  await s.A('deleteMessage', { id: (await s.store.list('messages'))[0].id }); await s.A('deleteRequest', { id: (await s.store.list('customRequests'))[0].id });
  for (const c of ['messages', 'customRequests', 'notifications', 'files', 'customers']) assert.equal((await s.store.list(c)).length, 0, c);
});

test('phone and delivery PIN code bring back every order, without an order number', async () => {
  const s = shop(); await s.A('saveSettings', { shippingFee: 0 }); const { id } = await s.A('saveProduct', product()), who = { phone: '+91 98765 43210', pincode: '411001' };
  const a = (await s.S('placeOrder', order(id))).orderId, b = (await s.A('createOrder', { customer, shippingFee: 0, items: [{ name: 'Bee', price: 30000, qty: 1 }] })).orderId;
  await s.S('placeOrder', order(id, { customer: { ...customer, phone: '9123456780' } }));
  assert.deepEqual((await s.S('findOrders', who)).orders.sort(), [a, b].sort());
  const o = await s.S('getOrder', { orderId: a, phone: '9876543210' }); assert.equal(o.customer.address.pincode, '411001'); assert.ok(!JSON.stringify(o).includes('Test Lane'), 'street is never sent out');
  for (let i = 0; i < 6; i++) await assert.rejects(s.S('findOrders', { ...who, pincode: `41100${i + 2}` }), code('not-found'));
  await assert.rejects(s.S('findOrders', who), code('resource-exhausted'), 'even the right PIN waits after six wrong ones');
  assert.equal((await s.S('getOrders', { orders: [{ orderId: a, phone: '9876543210' }] })).orders.length, 1, 'phones that already have the order still see it');
  s.at('2026-12-26T11:00:00Z'); assert.equal((await s.S('findOrders', who)).orders.length, 2);
});
