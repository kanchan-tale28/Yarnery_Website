// Everything a customer can do. Prices, totals and stock always come from the
// database, never from what the browser sends.
import { STATUSES } from './constants.js';
import * as v from './util.js';
import { balance, changeStock, isOrderable, isUnconfirmed, nextPayment, offer, orderTotal, paymentState } from './money.js';

const { fail } = v;

export async function limit(ctx, name, key, max, minutes) {
  const path = `rateLimits/${name}-${key}`;
  const now = Date.parse(ctx.now());
  await ctx.store.tx(async (t) => {
    const cur = await t.get(path);
    const fresh = !cur || cur.resetAt < now;
    if (!fresh && cur.count >= max) fail('resource-exhausted', 'Too many tries. Please wait a few minutes and try again.');
    t.set(path, fresh ? { count: 1, resetAt: now + minutes * 60000 } : { ...cur, count: cur.count + 1 });
  });
}

export function notify(t, ctx, type, title, link) {
  const nid = `${Date.parse(ctx.now())}-${v.randomCode(6)}`;
  t.set(`notifications/${nid}`, { type, title, link, createdAt: ctx.now(), read: false });
}

export function readCustomer(input = {}) {
  const a = input.address ?? {};
  const pincode = v.text(a.pincode, 'your PIN code', { max: 6, required: true });
  if (!/^[1-9]\d{5}$/.test(pincode)) fail('invalid-argument', 'Please enter a 6-digit PIN code.');
  return {
    name: v.text(input.name, 'your name', { max: 80, required: true }),
    phone: v.phone(input.phone),
    email: v.email(input.email),
    address: {
      line1: v.text(a.line1, 'your address', { max: 160, required: true }),
      line2: v.text(a.line2, 'the second address line', { max: 160 }),
      city: v.text(a.city, 'your city', { max: 60, required: true }),
      state: v.text(a.state, 'your state', { max: 60, required: true }),
      pincode,
    },
  };
}

export const newOrderId = (ctx) => `YRN-${v.istDay(ctx.now()).slice(2).replaceAll('-', '')}-${v.randomCode(5)}`;

export function buildOrder(ctx, { orderId, items, customer, note, shippingFee, source, reserved }) {
  const now = ctx.now();
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  return {
    id: orderId, items, customer, note, source, subtotal, shippingFee, reserved,
    amountPaid: 0, refunded: 0, pendingPaymentId: null, paymentIssue: '',
    status: 'Received', history: [{ status: 'Received', at: now }],
    courier: '', trackingNumber: '', trackingUrl: '', invoiceNumber: '',
    createdAt: now, updatedAt: now,
  };
}

export function saveCustomer(t, ctx, customer, existing) {
  t.set(`customers/${customer.phone}`, {
    ...customer, ownerNote: existing?.ownerNote ?? '',
    firstOrderAt: existing?.firstOrderAt ?? ctx.now(), updatedAt: ctx.now(),
  });
}

export async function placeOrder(ctx, input) {
  const requestKey = v.id(input.requestKey);
  const customer = readCustomer(input.customer);
  const note = v.text(input.note, 'your note', { max: 500 });
  if (!Array.isArray(input.items) || !input.items.length) fail('invalid-argument', 'Your cart is empty.');
  if (input.items.length > 30) fail('invalid-argument', 'That is a lot of different items. Please split them into two orders.');
  const wanted = new Map();
  for (const i of input.items) {
    const productId = v.id(i.productId), variantId = i.variantId ? v.id(i.variantId) : '', key = `${productId}~${variantId}`;
    wanted.set(key, { productId, variantId, qty: (wanted.get(key)?.qty ?? 0) + v.int(i.qty, 'Quantity', 1, 20) });
  }
  await limit(ctx, 'order', ctx.ipKey, 10, 60);
  const orderId = newOrderId(ctx);

  return ctx.store.tx(async (t) => {
    // The same click sent twice must not make two orders.
    const earlier = await t.get(`requestKeys/${requestKey}`);
    if (earlier) return { orderId: earlier.orderId };
    if (await t.get(`orders/${orderId}`)) fail('aborted', 'Please press the button once more.');
    const settings = (await t.get('settings/public')) ?? {};
    const existing = await t.get(`customers/${customer.phone}`);
    const items = [], reserved = [], shelf = new Map(), changed = new Set();
    for (const { productId, variantId, qty } of wanted.values()) {
      if (!shelf.has(productId)) shelf.set(productId, await t.get(`products/${productId}`));
      const p = shelf.get(productId), o = offer(p, variantId), name = o?.label ? `${p.name} (${o.label})` : p?.name ?? 'One of your items';
      if (!isOrderable(p, variantId)) fail('failed-precondition', `${name} can't be ordered right now. Please remove it from your cart.`);
      if (p.availability === 'in_stock') {
        if (o.stock < qty) fail('failed-precondition', `Only ${o.stock} of ${name} left. Please lower the quantity.`);
        shelf.set(productId, changeStock(p, variantId, qty)); changed.add(productId);
        reserved.push({ productId, variantId, qty });
      }
      items.push({ productId, variantId, name, price: o.price, qty, image: p.images?.[0]?.url ?? '' });
    }
    const shippingFee = settings.shippingFee ?? null;
    const order = buildOrder(ctx, { orderId, items, customer, note, shippingFee, source: 'website', reserved });
    changed.forEach((id) => { const { stock, variants = [] } = shelf.get(id); t.update(`products/${id}`, { stock, variants }); });
    t.set(`orders/${orderId}`, order);
    t.set(`requestKeys/${requestKey}`, { orderId, createdAt: ctx.now() });
    saveCustomer(t, ctx, customer, existing);
    notify(t, ctx, 'order', `New order ${orderId} from ${customer.name}`, `orders/${orderId}`);
    return { orderId };
  });
}

async function findOrder(ctx, input) {
  const orderId = v.id(String(input.orderId ?? '').trim().toUpperCase());
  const ph = v.phone(input.phone);
  await limit(ctx, 'lookup', ctx.ipKey, 40, 15);
  const order = await ctx.store.get(`orders/${orderId}`);
  // One message for both cases, so nobody can test which order numbers exist.
  if (!order || order.customer.phone !== ph) fail('not-found', "We couldn't find an order with that number and phone. Please check both.");
  return order;
}

/** "My orders": a short summary of each order whose number AND phone match. */
export async function getOrders(ctx, input) {
  const asked = (Array.isArray(input.orders) ? input.orders : []).slice(0, 30), found = new Map();
  await limit(ctx, 'history', ctx.ipKey, 150, 15);
  for (const a of asked) {
    let orderId, phone; try { orderId = v.id(String(a?.orderId ?? '').trim().toUpperCase()); phone = v.phone(a?.phone); } catch { continue; }
    const o = await ctx.store.get(`orders/${orderId}`);
    // A wrong pair counts as a guess, exactly like the single search.
    if (!o || o.customer.phone !== phone) { await limit(ctx, 'lookup', ctx.ipKey, 40, 15); continue; }
    found.set(o.id, {
      id: o.id, status: o.status, createdAt: o.createdAt, items: o.items.map(({ name, qty, image }) => ({ name, qty, image: image ?? '' })),
      total: orderTotal(o), awaitingCourier: isUnconfirmed(o) && o.shippingFee === null, paymentIssue: o.paymentIssue,
      next: o.pendingPaymentId ? null : nextPayment(o), checking: !!o.pendingPaymentId, courier: o.courier, trackingNumber: o.trackingNumber, reviewed: !!o.reviewId,
    });
  }
  return { orders: [...found.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
}

/** Finds a customer's orders with things they already know: their phone and delivery PIN code. */
export async function findOrders(ctx, input) {
  const phone = v.phone(input.phone), pincode = String(input.pincode ?? '').replace(/\s/g, '');
  if (!/^[1-9]\d{5}$/.test(pincode)) fail('invalid-argument', 'Please enter the 6-digit PIN code of your delivery address.');
  await limit(ctx, 'find', ctx.ipKey, 20, 15);
  // Six wrong PIN codes in a day, from anywhere, and this phone number can't be tried any more that day.
  const wrong = await ctx.store.get(`rateLimits/wrongpin-${phone}`);
  if (wrong && wrong.count >= 6 && wrong.resetAt >= Date.parse(ctx.now())) fail('resource-exhausted', 'Too many tries for this number today. Please try tomorrow, or message us on Instagram.');
  const mine = (await ctx.store.list('orders', [['customer.phone', '==', phone]])).filter((o) => o.customer.address.pincode === pincode);
  if (!mine.length) { await limit(ctx, 'wrongpin', phone, 6, 1440); fail('not-found', "We couldn't find orders with that mobile number and PIN code. Please use the ones you gave when you ordered."); }
  return { orders: mine.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30).map((o) => o.id) };
}

export async function getOrder(ctx, input) {
  const o = await findOrder(ctx, input);
  const seller = (await ctx.store.get('settings/private')) ?? {};
  const payments = (await ctx.store.list('payments', [['orderId', '==', o.id]])).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  return {
    id: o.id, status: o.status, history: o.history, items: o.items, note: o.note,
    // The house, street and email stay with the owner, so a guessed PIN code never gives away where someone lives.
    customer: { ...o.customer, email: '', address: { ...o.customer.address, line1: '', line2: '' } },
    subtotal: o.subtotal, shippingFee: o.shippingFee, total: orderTotal(o), amountPaid: o.amountPaid, balance: balance(o),
    refunded: o.refunded, awaitingCourier: isUnconfirmed(o) && o.shippingFee === null, paymentState: paymentState(o), paymentIssue: o.paymentIssue,
    next: o.pendingPaymentId ? null : nextPayment(o), checking: !!o.pendingPaymentId,
    courier: o.courier, trackingNumber: o.trackingNumber, trackingUrl: o.trackingUrl,
    invoiceNumber: o.invoiceNumber, invoiceDate: o.invoiceDate ?? '', createdAt: o.createdAt, reviewed: !!o.reviewId,
    seller: { address: seller.businessAddress ?? '', gstin: seller.gstin ?? '' },
    payments: payments.map((p) => ({ id: p.id, kind: p.kind, status: p.status, utr: p.utr, amount: p.amountReceived ?? p.amountExpected, direction: p.direction, receiptNumber: p.receiptNumber ?? '', submittedAt: p.submittedAt, verifiedAt: p.verifiedAt ?? '' })),
  };
}

export async function submitPaymentProof(ctx, input) {
  const app = v.oneOf(input.app ?? 'other', ['gpay', 'phonepe', 'paytm', 'other', 'qr'], 'the app you paid with');
  const img = v.image(input.image, 'your payment screenshot', true);
  await limit(ctx, 'proof', ctx.ipKey, 12, 60);
  const found = await findOrder(ctx, input);
  if (found.pendingPaymentId) fail('failed-precondition', "We're already checking a payment for this order.");
  if (!nextPayment(found)) fail('failed-precondition', 'There is nothing to pay on this order right now.');
  const paymentId = `PAY-${v.randomCode(12)}`;
  const proofPath = `private/payment-proofs/${found.id}/${paymentId}.${img.ext}`;
  // The same picture sent for two payments is pointed out to the owner.
  const proofMark = v.fingerprint(img.b64), reused = (await ctx.store.list('payments', [['proofMark', '==', proofMark]])).some((p) => p.status !== 'rejected');
  await ctx.files.put(proofPath, img);

  await ctx.store.tx(async (t) => {
    const o = await t.get(`orders/${found.id}`);
    const next = nextPayment(o);
    if (o.pendingPaymentId || !next) fail('failed-precondition', "We're already checking a payment for this order.");
    // Status is "submitted", never "verified": only the owner can verify.
    t.set(`payments/${paymentId}`, {
      id: paymentId, orderId: o.id, customerName: o.customer.name, provider: 'upi_manual', app, direction: 'in',
      kind: next.kind, amountExpected: next.amount, amountReceived: null, utr: '', proofPath, proofMark,
      status: 'submitted', duplicateRef: reused, submittedAt: ctx.now(),
    });
    const early = isUnconfirmed(o);
    const status = early ? 'Payment Pending' : o.status;
    t.update(`orders/${o.id}`, {
      pendingPaymentId: paymentId, paymentIssue: '', status, updatedAt: ctx.now(),
      history: status === o.status ? o.history : [...o.history, { status, at: ctx.now() }],
    });
    notify(t, ctx, 'payment', `Payment proof to check for ${o.id}`, 'payments');
  });
  return { ok: true };
}

/** The only place where money is added to an order. */
export function recordVerifiedPayment(t, ctx, o, payment, amount, counters) {
  const now = ctx.now(), fy = v.financialYear(now);
  const next = (kind) => { const c = counters[kind]; c.n += 1; t.set(c.path, { n: c.n }); return String(c.n).padStart(4, '0'); };
  const receiptNumber = `RCT/${fy}/${next('receipt')}`;
  const amountPaid = o.amountPaid + amount;
  // Confirmed only when the FULL amount has been verified. Anything less keeps waiting.
  const inFull = o.shippingFee !== null && amountPaid >= orderTotal(o), waiting = isUnconfirmed(o);
  const status = waiting ? (inFull ? 'Confirmed' : 'Payment Pending') : o.status, invoice = waiting && inFull && !o.invoiceNumber;
  t.set(`payments/${payment.id}`, { ...payment, status: 'verified', amountReceived: amount, verifiedAt: now, receiptNumber });
  t.update(`orders/${o.id}`, {
    amountPaid, status, paymentIssue: '', updatedAt: now,
    pendingPaymentId: o.pendingPaymentId === payment.id ? null : o.pendingPaymentId,
    ...(invoice && { invoiceNumber: `YRN/${fy}/${next('invoice')}`, invoiceDate: now }),
    history: status === o.status ? o.history : [...o.history, { status, at: now }],
  });
}

export async function readCounters(t, ctx) {
  const fy = v.financialYear(ctx.now()), out = {};
  for (const kind of ['invoice', 'receipt']) {
    const path = `counters/${kind}-${fy}`;
    out[kind] = { path, n: (await t.get(path))?.n ?? 0 };
  }
  return out;
}

export async function submitCustomRequest(ctx, input) {
  const doc = {
    name: v.text(input.name, 'your name', { max: 80, required: true }),
    phone: v.phone(input.phone), email: v.email(input.email),
    category: v.text(input.category, 'the type of piece', { max: 40 }),
    idea: v.text(input.idea, 'your idea', { max: 2000, required: true }),
    colours: (Array.isArray(input.colours) ? input.colours : []).slice(0, 8).map((c) => v.text(c, 'a colour', { max: 30 })),
    size: v.text(input.size, 'the size', { max: 80 }),
    budget: v.text(input.budget, 'your budget', { max: 60 }),
    neededBy: v.isoDate(input.neededBy, 'a date'),
  };
  const images = (Array.isArray(input.images) ? input.images : []).slice(0, 3).map((i) => v.image(i, 'your picture', true));
  await limit(ctx, 'request', ctx.ipKey, 6, 60);
  const rid = `REQ-${v.randomCode(8)}`, imagePaths = [];
  for (const [n, img] of images.entries()) {
    const path = `private/custom-requests/${rid}/${n + 1}.${img.ext}`;
    await ctx.files.put(path, img); imagePaths.push(path);
  }
  await ctx.store.tx(async (t) => {
    t.set(`customRequests/${rid}`, { id: rid, ...doc, imagePaths, status: 'New', ownerNote: '', orderId: '', createdAt: ctx.now() });
    notify(t, ctx, 'request', `Custom request ${rid} from ${doc.name}`, 'requests');
  });
  return { requestId: rid };
}

export async function submitMessage(ctx, input) {
  const doc = {
    name: v.text(input.name, 'your name', { max: 80, required: true }),
    contact: v.text(input.contact, 'your phone or email', { max: 120, required: true }),
    message: v.text(input.message, 'your message', { max: 2000, required: true }),
  };
  await limit(ctx, 'message', ctx.ipKey, 6, 60);
  const mid = `MSG-${v.randomCode(10)}`;
  await ctx.store.tx(async (t) => {
    t.set(`messages/${mid}`, { id: mid, ...doc, done: false, createdAt: ctx.now() });
    notify(t, ctx, 'message', `Message from ${doc.name}`, 'reviews');
  });
  return { ok: true };
}

export async function submitReview(ctx, input) {
  const rating = v.int(input.rating, 'Rating', 1, 5);
  const body = v.text(input.text, 'your review', { max: 1000, required: true });
  const name = v.text(input.displayName, 'the name to show', { max: 60, required: true });
  const img = v.image(input.image, 'your photo');
  const order = await findOrder(ctx, input);
  if (order.status !== 'Delivered') fail('failed-precondition', 'You can review an order once it has been delivered.');
  const reviewId = `REV-${v.randomCode(10)}`;
  const photoPath = img ? `public/reviews/${reviewId}.${img.ext}` : '';
  const pendingPath = img ? `private/reviews/${reviewId}.${img.ext}` : '';
  if (img) await ctx.files.put(pendingPath, img);
  await ctx.store.tx(async (t) => {
    const o = await t.get(`orders/${order.id}`);
    if (o.reviewId) fail('already-exists', 'You have already reviewed this order. Thank you!');
    t.set(`reviews/${reviewId}`, { id: reviewId, rating, text: body, name, pendingPath, photoPath, photoUrl: '', items: o.items.map((i) => i.productId).filter(Boolean), approved: false, createdAt: ctx.now() });
    t.update(`orders/${o.id}`, { reviewId });
    notify(t, ctx, 'review', `New review to approve from ${name}`, 'reviews');
  });
  return { ok: true };
}

export const shopActions = { placeOrder, getOrder, getOrders, findOrders, submitPaymentProof, submitCustomRequest, submitMessage, submitReview };
export { STATUSES };
