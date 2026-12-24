// Everything only the owner can do. The caller checks admin rights before any of this runs,
// and assertAdmin() checks again.
import { AVAILABILITY, CATEGORIES, EXPENSE_CATEGORIES, NEXT_STATUS, PAGE_PHOTOS, REVIEW_SOURCES } from './constants.js';
import * as v from './util.js';
import { balance, changeStock, isUnconfirmed } from './money.js';
import { buildOrder, newOrderId, readCounters, readCustomer, recordVerifiedPayment, saveCustomer } from './shop.js';

const { fail } = v;
export const assertAdmin = (ctx) => { if (ctx.isAdmin !== true) fail('permission-denied', 'Only the shop owner can do this.'); };
const must = (doc, what) => doc ?? fail('not-found', `That ${what} no longer exists.`);

async function verifyPayment(ctx, input) {
  if (input.seenInBank !== true) fail('failed-precondition', 'Please confirm you have seen this money in your own bank or UPI app.');
  const amount = v.money(input.amount, 'the amount received', { min: 1 });
  const pid = v.id(input.paymentId);
  return ctx.store.tx(async (t) => {
    const p = must(await t.get(`payments/${pid}`), 'payment');
    if (p.status !== 'submitted') fail('failed-precondition', 'This payment has already been checked.');
    const o = must(await t.get(`orders/${p.orderId}`), 'order');
    const counters = await readCounters(t, ctx);
    recordVerifiedPayment(t, ctx, o, p, amount, counters);
    return { ok: true };
  });
}

async function rejectPayment(ctx, input) {
  const pid = v.id(input.paymentId), reason = v.text(input.reason, 'a reason the customer will see', { max: 300, required: true });
  return ctx.store.tx(async (t) => {
    const p = must(await t.get(`payments/${pid}`), 'payment');
    if (p.status !== 'submitted') fail('failed-precondition', 'This payment has already been checked.');
    const o = must(await t.get(`orders/${p.orderId}`), 'order');
    t.update(`payments/${pid}`, { status: 'rejected', rejectReason: reason, verifiedAt: ctx.now() });
    t.update(`orders/${o.id}`, { pendingPaymentId: null, paymentIssue: reason, updatedAt: ctx.now() });
    return { ok: true };
  });
}

/** Money that arrived without a screenshot, for example cash or a direct transfer. */
async function recordPayment(ctx, input) {
  const amount = v.money(input.amount, 'the amount received', { min: 1 });
  const utr = v.text(input.reference, 'a reference', { max: 60 });
  return ctx.store.tx(async (t) => {
    const o = must(await t.get(`orders/${v.id(input.orderId)}`), 'order');
    if (o.pendingPaymentId) fail('failed-precondition', 'Please check the waiting payment proof first.');
    if (!isUnconfirmed(o)) fail('failed-precondition', 'This order is already paid or cancelled.');
    if (o.shippingFee === null) fail('failed-precondition', 'Set the courier charge first, so the full amount is known (0 is fine).');
    const counters = await readCounters(t, ctx);
    const pid = `PAY-${v.randomCode(12)}`;
    recordVerifiedPayment(t, ctx, o, { id: pid, orderId: o.id, customerName: o.customer.name, provider: 'offline', app: 'other', direction: 'in', kind: o.amountPaid ? 'short' : 'full', amountExpected: balance(o), utr, proofPath: '', duplicateRef: false, submittedAt: ctx.now() }, amount, counters);
    return { ok: true };
  });
}

/** Writes down a refund you have already sent. It does not move any money. */
async function recordRefund(ctx, input) {
  const amount = v.money(input.amount, 'the refund', { min: 1 });
  const utr = v.text(input.reference, 'the refund reference', { max: 60 });
  return ctx.store.tx(async (t) => {
    const o = must(await t.get(`orders/${v.id(input.orderId)}`), 'order');
    if (amount > o.amountPaid - o.refunded) fail('failed-precondition', 'The refund is more than the customer has paid and not yet been refunded.');
    const pid = `PAY-${v.randomCode(12)}`, now = ctx.now();
    t.set(`payments/${pid}`, { id: pid, orderId: o.id, customerName: o.customer.name, provider: 'offline', app: 'other', direction: 'out', kind: 'refund', amountExpected: amount, amountReceived: amount, utr, proofPath: '', status: 'verified', submittedAt: now, verifiedAt: now });
    t.update(`orders/${o.id}`, { refunded: o.refunded + amount, updatedAt: now });
    return { ok: true };
  });
}

/** Reads the shelves now, and gives back a function that puts the order's pieces on them again. */
async function returnStock(t, o) {
  const shelf = new Map(), touched = new Set();
  for (const { productId } of o.reserved ?? []) if (!shelf.has(productId)) shelf.set(productId, await t.get(`products/${productId}`));
  for (const r of o.reserved ?? []) { const next = shelf.get(r.productId) && changeStock(shelf.get(r.productId), r.variantId ?? '', -r.qty); if (next) { shelf.set(r.productId, next); touched.add(r.productId); } }
  return () => touched.forEach((id) => { const { stock, variants = [] } = shelf.get(id); t.update(`products/${id}`, { stock, variants }); });
}

async function dropNotices(ctx, match) { for (const n of await ctx.store.list('notifications')) if (match(n)) await ctx.store.del(`notifications/${n.id}`); }
const around = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) < 5000;

/** For test orders. Takes away everything the order left behind, so the figures are right again. */
async function deleteOrder(ctx, input) {
  const orderId = v.id(input.orderId);
  if (String(input.confirm ?? '').trim().toUpperCase() !== 'DELETE') fail('failed-precondition', 'Type DELETE to confirm.');
  const payments = await ctx.store.list('payments', [['orderId', '==', orderId]]), requests = await ctx.store.list('customRequests', [['orderId', '==', orderId]]), orders = await ctx.store.list('orders');
  const gone = await ctx.store.tx(async (t) => {
    const o = must(await t.get(`orders/${orderId}`), 'order'), review = o.reviewId ? await t.get(`reviews/${o.reviewId}`) : null, putBack = await returnStock(t, o);
    // Invoice numbers start again from 1 only when no other invoice or receipt is left that year.
    const fy = o.invoiceDate ? v.financialYear(o.invoiceDate) : '', others = orders.filter((x) => x.id !== orderId);
    putBack(); t.del(`orders/${orderId}`);
    payments.forEach((p) => t.del(`payments/${p.id}`)); requests.forEach((r) => t.update(`customRequests/${r.id}`, { orderId: '' }));
    if (review) t.del(`reviews/${review.id}`);
    if (!others.some((x) => x.customer.phone === o.customer.phone)) t.del(`customers/${o.customer.phone}`);
    return { review, fy, last: !!fy && !others.some((x) => x.invoiceNumber?.includes(`/${fy}/`)) };
  });
  if (gone.last && !(await ctx.store.list('payments')).some((p) => p.receiptNumber?.includes(`/${gone.fy}/`))) for (const kind of ['invoice', 'receipt']) await ctx.store.del(`counters/${kind}-${gone.fy}`);
  const { review } = gone, files = [...payments.map((p) => p.proofPath), review?.pendingPath, review?.photoUrl && review.photoPath].filter(Boolean);
  for (const path of files) await ctx.files.remove(path);
  await dropNotices(ctx, (n) => n.title.includes(orderId) || (review && n.type === 'review' && n.title.endsWith(` from ${review.name}`) && around(n.createdAt, review.createdAt)));
  return { ok: true };
}
async function deleteRequest(ctx, input) {
  const r = must(await ctx.store.get(`customRequests/${v.id(input.id)}`), 'request');
  await ctx.store.del(`customRequests/${r.id}`);
  for (const path of r.imagePaths ?? []) await ctx.files.remove(path);
  await dropNotices(ctx, (n) => n.title.includes(r.id)); return { ok: true };
}
async function deleteMessage(ctx, input) {
  const m = must(await ctx.store.get(`messages/${v.id(input.id)}`), 'message');
  await ctx.store.del(`messages/${m.id}`);
  await dropNotices(ctx, (n) => n.type === 'message' && n.title === `Message from ${m.name}` && around(n.createdAt, m.createdAt)); return { ok: true };
}

async function updateStatus(ctx, input) {
  return ctx.store.tx(async (t) => {
    const o = must(await t.get(`orders/${v.id(input.orderId)}`), 'order');
    const status = input.status;
    if (!(NEXT_STATUS[o.status] ?? []).includes(status)) {
      fail('failed-precondition', ['Received', 'Payment Pending'].includes(o.status) ? 'The full payment has to be verified first. That confirms the order.' : `An order that is ${o.status} can't move to ${status}.`);
    }
    const change = { status, updatedAt: ctx.now(), history: [...o.history, { status, at: ctx.now() }] };
    if (status === 'Shipped') {
      if (o.pendingPaymentId) fail('failed-precondition', 'Check the waiting payment before you ship.');
      if (o.shippingFee === null) fail('failed-precondition', 'Set the courier charge first (0 is fine for free shipping).');
      if (balance(o) > 0) fail('failed-precondition', 'The full payment has to be verified before you ship.');
      if (!o.courier) fail('failed-precondition', 'Add the courier name first.');
    }
    if (status === 'Cancelled') {
      const putBack = await returnStock(t, o); putBack();
      change.reserved = [];
      change.cancelReason = v.text(input.reason, 'the reason', { max: 300 });
    }
    t.update(`orders/${o.id}`, change);
    return { ok: true };
  });
}

async function updateShipping(ctx, input) {
  const courier = v.text(input.courier, 'the courier name', { max: 60 });
  const trackingNumber = v.text(input.trackingNumber, 'the tracking number', { max: 60 });
  const trackingUrl = v.httpsUrl(input.trackingUrl, 'the tracking link');
  const shippingFee = v.money(input.shippingFee, 'the courier charge', { allowNull: true });
  return ctx.store.tx(async (t) => {
    const o = must(await t.get(`orders/${v.id(input.orderId)}`), 'order');
    if (shippingFee !== o.shippingFee) {
      if (!isUnconfirmed(o) || o.amountPaid > 0) fail('failed-precondition', "The courier charge can't change once the customer has paid.");
      if (o.pendingPaymentId) fail('failed-precondition', 'Check the waiting payment before you change the courier charge.');
    }
    t.update(`orders/${o.id}`, { courier, trackingNumber, trackingUrl, shippingFee, updatedAt: ctx.now() });
    return { ok: true };
  });
}

/** For custom pieces and Instagram orders: you type the item and the agreed price. */
async function createOrder(ctx, input) {
  const customer = readCustomer(input.customer);
  const items = (Array.isArray(input.items) ? input.items : []).slice(0, 30).map((i) => ({
    productId: '', name: v.text(i.name, 'the item name', { max: 120, required: true }),
    price: v.money(i.price, 'the item price', { min: 100 }), qty: v.int(i.qty, 'Quantity', 1, 100), image: '',
  }));
  if (!items.length) fail('invalid-argument', 'Please add at least one item.');
  const shippingFee = v.money(input.shippingFee, 'the courier charge', { allowNull: true });
  const requestId = input.requestId ? v.id(input.requestId) : '';
  const orderId = newOrderId(ctx);
  return ctx.store.tx(async (t) => {
    const existing = await t.get(`customers/${customer.phone}`);
    const req = requestId ? must(await t.get(`customRequests/${requestId}`), 'request') : null;
    if (req?.orderId) fail('already-exists', `This request already has order ${req.orderId}.`);
    t.set(`orders/${orderId}`, buildOrder(ctx, { orderId, items, customer, note: v.text(input.note, 'the note', { max: 500 }), shippingFee, source: req ? 'custom' : 'owner', reserved: [] }));
    saveCustomer(t, ctx, customer, existing);
    if (req) t.update(`customRequests/${requestId}`, { orderId, status: 'Accepted' });
    return { orderId };
  });
}

async function saveProduct(ctx, input) {
  const availability = v.oneOf(input.availability, Object.keys(AVAILABILITY), 'the availability');
  const images = (Array.isArray(input.images) ? input.images : []).slice(0, 12).map((i) => {
    const url = String(i.url ?? '');
    if (!ctx.files.isOurs(url)) fail('invalid-argument', 'Please upload product photos here instead of linking to them.');
    return { url, alt: v.text(i.alt, 'the photo description', { max: 160 }) };
  });
  const stocked = availability === 'in_stock', names = new Set();
  const variants = (Array.isArray(input.variants) ? input.variants : []).slice(0, 30).map((x) => {
    const name = v.text(x.name, 'a name for each variant', { max: 60, required: true });
    if (names.has(name.toLowerCase())) fail('invalid-argument', `You have two variants called ${name}.`);
    names.add(name.toLowerCase());
    return { id: x.id ? v.id(x.id) : v.randomCode(6), name, price: v.money(x.price, `the price of ${name}`, { allowNull: true, min: 100 }), stock: stocked ? v.int(x.stock, `Stock of ${name}`, 0, 9999) : null };
  });
  const doc = {
    name: v.text(input.name, 'the product name', { max: 120, required: true }),
    category: v.oneOf(input.category, CATEGORIES.map((c) => c.id), 'a category'),
    description: v.text(input.description, 'the description', { max: 3000 }),
    price: v.money(input.price, 'the price', { allowNull: true, min: 100 }),
    availability,
    variants, stock: !stocked ? null : variants.length ? variants.reduce((s, x) => s + x.stock, 0) : v.int(input.stock, 'Stock', 0, 9999),
    leadDays: availability === 'made_to_order' && input.leadDays ? v.int(input.leadDays, 'Making time', 1, 180) : null,
    size: v.text(input.size, 'the size', { max: 120 }), material: v.text(input.material, 'the material', { max: 160 }),
    care: v.text(input.care, 'the care notes', { max: 300 }),
    images, featured: input.featured === true, bestseller: input.bestseller === true, published: input.published === true, updatedAt: ctx.now(),
  };
  const slug = doc.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'piece';
  const pid = input.id ? v.id(input.id) : `${slug}-${v.randomCode(4).toLowerCase()}`;
  return ctx.store.tx(async (t) => {
    const old = await t.get(`products/${pid}`);
    if (input.id) {
      must(old, 'product');
      // Someone may have bought one while this form was open.
      if (Number.isInteger(input.stockWas) && old.stock !== null && doc.stock !== null && old.stock !== input.stockWas) fail('aborted', `Stock changed to ${old.stock} while you were editing. Close and reopen this product, then save again.`);
    }
    t.set(`products/${pid}`, { id: pid, createdAt: old?.createdAt ?? ctx.now(), ...doc });
    return { id: pid };
  });
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
async function uploadPhoto(ctx, input) {
  const img = v.image(input.image, 'a photo', true);
  const folder = v.oneOf(input.folder, ['products', 'gallery', 'pages'], 'where the photo goes');
  return { url: await ctx.files.put(`public/${folder}/${v.randomCode(16)}.${EXT[img.mime]}`, img) };
}

async function getFile(ctx, input) {
  const path = String(input.path ?? '');
  if (!/^private\/[a-z-]+\/[A-Za-z0-9/_-]+\.(jpg|png|webp)$/.test(path)) fail('invalid-argument', 'That file path is not valid.');
  return { dataUrl: await ctx.files.read(path) };
}

async function saveExpense(ctx, input) {
  const doc = {
    title: v.text(input.title, 'what you bought', { max: 120, required: true }),
    category: v.oneOf(input.category, EXPENSE_CATEGORIES, 'an expense category'),
    amount: v.money(input.amount, 'the expense', { min: 1 }),
    date: v.isoDate(input.date, 'the date', true), note: v.text(input.note, 'the note', { max: 300 }),
  };
  const eid = input.id ? v.id(input.id) : `EXP-${v.randomCode(10)}`;
  await ctx.store.set(`expenses/${eid}`, { id: eid, ...doc, updatedAt: ctx.now() });
  return { id: eid };
}
const deleteExpense = async (ctx, input) => { await ctx.store.del(`expenses/${v.id(input.id)}`); return { ok: true }; };

async function moderateReview(ctx, input) {
  const rid = v.id(input.id), approved = input.approved === true;
  const r = must(await ctx.store.get(`reviews/${rid}`), 'review');
  let photoUrl = r.photoUrl;
  // A customer photo becomes public only once it is approved, and stops being public if that is undone.
  if (approved && r.pendingPath && !photoUrl) photoUrl = await ctx.files.copy(r.pendingPath, r.photoPath);
  if (!approved && photoUrl) { await ctx.files.remove(r.photoPath); photoUrl = ''; }
  await ctx.store.update(`reviews/${rid}`, { approved, photoUrl });
  return { ok: true };
}

/** A real review a customer sent you outside the site. It is labelled with where it came from. */
async function addReview(ctx, input) {
  if (input.real !== true) fail('failed-precondition', 'Please confirm this is a real review and the customer is happy for you to share it.');
  const img = v.image(input.image, 'the photo'), id = `REV-${v.randomCode(10)}`;
  const doc = {
    id, rating: v.int(input.rating, 'Rating', 1, 5), text: v.text(input.text, 'what the customer said', { max: 1000, required: true }),
    name: v.text(input.name, 'the customer name', { max: 60, required: true }), source: v.oneOf(input.source, REVIEW_SOURCES, 'where the review came from'),
    pendingPath: img ? `private/reviews/${id}.${img.ext}` : '', photoPath: img ? `public/reviews/${id}.${img.ext}` : '', photoUrl: '', items: [], approved: false, createdAt: ctx.now(),
  };
  if (img) await ctx.files.put(doc.pendingPath, img);
  await ctx.store.set(`reviews/${id}`, doc);
  return moderateReview(ctx, { id, approved: true });
}
async function deleteReview(ctx, input) {
  const r = must(await ctx.store.get(`reviews/${v.id(input.id)}`), 'review');
  if (!r.source) fail('failed-precondition', "Reviews from orders can be hidden, but not deleted.");
  if (r.photoUrl) await ctx.files.remove(r.photoPath);
  if (r.pendingPath) await ctx.files.remove(r.pendingPath);
  await ctx.store.del(`reviews/${r.id}`);
  return { ok: true };
}

/** Your own photo for a category card, the About page or the studio page. An empty url goes back to the drawing. */
async function savePagePhoto(ctx, input) {
  const slot = v.oneOf(input.slot, PAGE_PHOTOS.map((p) => p.id), 'where the photo goes'), url = String(input.url ?? '');
  if (url && !ctx.files.isOurs(url)) fail('invalid-argument', 'Please upload the photo here.');
  return ctx.store.tx(async (t) => {
    const old = (await t.get('settings/public')) ?? {}, photos = { ...old.photos, [slot]: url };
    if (!url) delete photos[slot];
    t.set('settings/public', { ...old, photos }); return { ok: true };
  });
}

async function saveGalleryPhoto(ctx, input) {
  if (!ctx.files.isOurs(String(input.url))) fail('invalid-argument', 'Please upload the photo here.');
  const gid = `GAL-${v.randomCode(10)}`;
  await ctx.store.set(`gallery/${gid}`, { id: gid, url: input.url, caption: v.text(input.caption, 'the caption', { max: 160 }), createdAt: ctx.now() });
  return { id: gid };
}
const deleteGalleryPhoto = async (ctx, input) => { await ctx.store.del(`gallery/${v.id(input.id)}`); return { ok: true }; };

async function saveSettings(ctx, input) {
  const upiId = v.text(input.upiId, 'your UPI ID', { max: 100 }).toLowerCase();
  if (upiId && !/^[a-z0-9._-]{2,}@[a-z0-9.-]{2,}$/.test(upiId)) fail('invalid-argument', 'A UPI ID looks like name@bank. Please check yours.');
  const { photos = {} } = (await ctx.store.get('settings/public')) ?? {};
  await ctx.store.set('settings/public', {
    photos,
    upiId, upiName: v.text(input.upiName, 'the name on your UPI account', { max: 60 }),
    shippingFee: v.money(input.shippingFee, 'the courier charge', { allowNull: true }),
    whatsapp: input.whatsapp ? v.phone(input.whatsapp) : '', contactEmail: v.email(input.contactEmail),
    facebook: v.httpsUrl(input.facebook, 'the Facebook link'),
    aboutText: v.text(input.aboutText, 'your story', { max: 4000 }), updatedAt: ctx.now(),
  });
  await ctx.store.set('settings/private', {
    businessAddress: v.text(input.businessAddress, 'your business address', { max: 300 }),
    gstin: v.text(input.gstin, 'your GSTIN', { max: 15 }).toUpperCase(), updatedAt: ctx.now(),
  });
  return { ok: true };
}

const patch = (collection, read) => async (ctx, input) => {
  const path = `${collection}/${v.id(input.id)}`;
  must(await ctx.store.get(path), 'entry');
  await ctx.store.update(path, read(input));
  return { ok: true };
};

export const adminActions = {
  verifyPayment, rejectPayment, recordPayment, recordRefund, deleteOrder, deleteRequest, deleteMessage, updateStatus, updateShipping, createOrder,
  saveProduct, uploadPhoto, getFile, saveExpense, deleteExpense, moderateReview, addReview, deleteReview, savePagePhoto, saveGalleryPhoto, deleteGalleryPhoto, saveSettings,
  deleteProduct: async (ctx, i) => { await ctx.store.del(`products/${v.id(i.id)}`); return { ok: true }; },
  readNotification: patch('notifications', () => ({ read: true })),
  finishMessage: patch('messages', (i) => ({ done: i.done === true })),
  updateRequest: patch('customRequests', (i) => ({ status: v.oneOf(i.status, ['New', 'Quoted', 'Accepted', 'Declined'], 'a status'), ownerNote: v.text(i.ownerNote, 'the note', { max: 1000 }) })),
  updateCustomer: patch('customers', (i) => ({ ownerNote: v.text(i.ownerNote, 'the note', { max: 1000 }) })),
};
