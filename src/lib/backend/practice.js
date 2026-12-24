// Practice mode: the same rules as the real backend, with data kept in this browser only.
import { runAdmin, runShop } from '@core/index.js';
import { createMemoryFiles, createMemoryStore } from '@core/memory-store.js';

const DB = 'yarnery-practice';
const idb = (mode, fn) => new Promise((ok, no) => {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  open.onerror = () => no(open.error);
  open.onsuccess = () => { const tx = open.result.transaction('kv', mode), r = fn(tx.objectStore('kv')); tx.oncomplete = () => { open.result.close(); ok(r.result); }; tx.onerror = () => no(tx.error); };
});

/** Earlier previews came with sample products. Any you never touched are removed; everything you added stays. */
function tidy(data = {}) {
  return Object.fromEntries(Object.entries(data).filter(([path, d]) => !(/^products\/sample-\d$/.test(path) && d.updatedAt === d.createdAt)));
}

const PUBLIC = {
  publicProducts: ['products', (r) => r.published], publicReviews: ['reviews', (r) => r.approved],
  gallery: ['gallery', () => true], settings: ['settings', (r) => r.id === 'public'],
  settings_private: ['settings', (r) => r.id === 'private'],
};

export async function create() {
  let saved = null;
  try { saved = await idb('readonly', (s) => s.get('data')); } catch { /* private window: data lasts until the tab closes */ }
  const watchers = new Set();
  let saving = Promise.resolve();
  const settled = async (work) => { const result = await work; await saving; return result; };
  const emit = (w) => { const [col, keep] = PUBLIC[w.name] ?? [w.name, () => true]; const rows = store.peek(col).filter(keep); w.cb(w.name === 'settings' ? rows[0] ?? {} : rows); };
  const store = createMemoryStore(tidy(saved ?? {}), (cols) => {
    // Save first, then show it, so leaving the page straight away never loses a change.
    saving = idb('readwrite', (s) => s.put(store.dump(), 'data')).catch(() => {}).then(() => { for (const w of watchers) if (cols.has((PUBLIC[w.name] ?? [w.name])[0])) emit(w); });
  });
  const files = createMemoryFiles(store);
  let owner = (() => { try { return sessionStorage.getItem('practice-owner') === '1'; } catch { return false; } })();
  const people = new Set();
  const setOwner = (v) => { owner = v; try { sessionStorage.setItem('practice-owner', v ? '1' : '0'); } catch { /* fine */ } people.forEach((cb) => cb({ signedIn: v, isAdmin: v, email: 'practice owner' })); };
  const ctx = (isAdmin) => ({ store, files, now: () => new Date().toISOString(), ipKey: 'practice', isAdmin });
  return {
    shop: (a, i) => settled(runShop(ctx(false), a, i)),
    admin: (a, i) => settled(runAdmin(ctx(owner), a, i)),
    watch: (name, cb) => { const w = { name, cb }; watchers.add(w); queueMicrotask(() => watchers.has(w) && emit(w)); return () => watchers.delete(w); },
    watchOwner: (cb) => { people.add(cb); queueMicrotask(() => cb({ signedIn: owner, isAdmin: owner, email: 'practice owner' })); return () => people.delete(cb); },
    signIn: async () => setOwner(true), signOut: async () => setOwner(false),
    reset: async () => { await idb('readwrite', (s) => s.delete('data')); location.reload(); },
  };
}
