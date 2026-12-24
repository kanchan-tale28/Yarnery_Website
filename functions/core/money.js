// 100% advance: the customer pays the whole order, courier included, before it is confirmed.
export const orderTotal = (o) => o.subtotal + (o.shippingFee ?? 0);
export const balance = (o) => Math.max(0, orderTotal(o) - o.amountPaid);
export const overpaid = (o) => Math.max(0, o.amountPaid - orderTotal(o));
export const isUnconfirmed = (o) => ['Received', 'Payment Pending'].includes(o.status);

/** What the customer has to pay now, or null when there is nothing to pay. */
export function nextPayment(o) {
  if (!isUnconfirmed(o) || o.shippingFee === null) return null; // the total isn't known until the courier charge is
  const due = balance(o);
  // "short" only happens when a verified payment was less than the full amount.
  return due > 0 ? { kind: o.amountPaid > 0 ? 'short' : 'full', amount: due } : null;
}

export function paymentState(o) {
  if (o.pendingPaymentId) return 'Checking payment';
  if (o.refunded > 0) return o.refunded >= o.amountPaid ? 'Refunded' : 'Part refunded';
  if (o.amountPaid <= 0) return 'Unpaid';
  return o.shippingFee !== null && balance(o) === 0 ? 'Paid in full' : 'Paid too little';
}

/** The price and stock of one product, or of one of its variants (for example "Pink" or "Large"). */
export function offer(p, variantId = '') {
  if (!p) return null;
  if (!p.variants?.length) return variantId ? null : { price: p.price, stock: p.stock, label: '' };
  const v = p.variants.find((x) => x.id === variantId);
  return v ? { price: v.price ?? p.price, stock: v.stock, label: v.name } : null;
}
/** Can this be bought? Leave variantId out to ask "is any variant available?". */
export function isOrderable(p, variantId) {
  if (!p?.published) return false;
  if (p.variants?.length && variantId === undefined) return p.variants.some((v) => isOrderable(p, v.id));
  const o = offer(p, variantId);
  return !!o && Number.isInteger(o.price) && o.price > 0 && (p.availability === 'made_to_order' || (p.availability === 'in_stock' && o.stock > 0));
}
export function priceRange(p) {
  const all = (p.variants?.length ? p.variants.map((v) => v.price ?? p.price) : [p.price]).filter((x) => x > 0);
  return all.length ? { from: Math.min(...all), to: Math.max(...all) } : null;
}
/** The product with qty taken off (or, with a negative qty, put back on) the shelf. Null if that variant is gone. */
export function changeStock(p, variantId, qty) {
  if (!p.variants?.length) return variantId || !Number.isInteger(p.stock) ? null : { ...p, stock: p.stock - qty };
  if (!p.variants.some((v) => v.id === variantId && Number.isInteger(v.stock))) return null;
  const variants = p.variants.map((v) => (v.id === variantId ? { ...v, stock: v.stock - qty } : v));
  return { ...p, variants, stock: variants.reduce((s, v) => s + v.stock, 0) };
}

export const formatINR = (paise) =>
  '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
