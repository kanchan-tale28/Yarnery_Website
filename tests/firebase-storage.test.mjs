// Runs the real connection code (functions/adapters.js) against stand-ins for Firestore and
// Cloud Storage, to prove where a product and its photos are written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { firestoreStore, storageFiles } from '../functions/adapters.js';
import { runAdmin } from '../functions/core/index.js';

const PNG = { data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' };
function fakes() {
  const docs = new Map(), objects = new Map(), snap = (p) => ({ data: () => docs.get(p) });
  const db = { doc: (path) => ({ path, get: async () => snap(path), set: async (d) => docs.set(path, d), delete: async () => docs.delete(path) }), runTransaction: (fn) => fn({ get: async (r) => snap(r.path), set: (r, d) => docs.set(r.path, d) }) };
  const bucket = { name: 'yarnery.firebasestorage.app', file: (path) => ({ save: async (bytes, options) => objects.set(path, { bytes, options }) }) };
  return { docs, objects, ctx: { store: firestoreStore(db), files: storageFiles(bucket), now: () => '2026-12-25T00:00:00.000Z', isAdmin: true } };
}
test('photos go to Firebase Storage and the product goes to Firestore', async () => {
  const { docs, objects, ctx } = fakes();
  const { url } = await runAdmin(ctx, 'uploadPhoto', { folder: 'products', image: PNG });
  const [[path, file]] = objects;
  assert.match(path, /^public\/products\/[A-Z0-9]+\.png$/); assert.equal(file.options.contentType, 'image/png'); assert.ok(Buffer.isBuffer(file.bytes));
  assert.ok(url.startsWith('https://firebasestorage.googleapis.com/v0/b/yarnery.firebasestorage.app/o/public%2Fproducts%2F'));
  const base = { name: 'Bear', category: 'plushies', price: 49900, availability: 'in_stock', stock: 2, published: true, featured: true, bestseller: true, description: 'Words' };
  const { id } = await runAdmin(ctx, 'saveProduct', { ...base, images: [{ url, alt: 'front' }] });
  const saved = docs.get(`products/${id}`); assert.equal(saved.images[0].url, url); assert.equal(saved.price, 49900); assert.equal(saved.bestseller, true);
  assert.ok(!Object.values(saved).includes(undefined), 'Firestore refuses undefined values');
  await assert.rejects(runAdmin(ctx, 'saveProduct', { ...base, images: [{ url: 'https://example.com/x.png' }] }), /upload product photos/);
  await runAdmin(ctx, 'deleteProduct', { id }); assert.equal(docs.has(`products/${id}`), false);
});
