// Talks to the free Cloudflare backend in free/. It checks for changes instead of keeping a line open.
const EVERY = 20000;

export async function create() {
  const watchers = new Set(), people = new Set(), cache = new Map();
  let owner = null, asking = null, line = Promise.resolve();
  const post = async (path, body = {}) => {
    let res, data;
    try { res = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); data = await res.json(); } catch { throw new Error('Something went wrong on our side. Please check your internet and try again.'); }
    if (res.ok) return data;
    if (res.status === 401) setOwner(false);
    throw Object.assign(new Error(data.message), { code: data.code });
  };
  const tell = (cb) => cb({ signedIn: owner, isAdmin: owner, email: '' });
  const setOwner = (v) => { if (v === owner) return; owner = v; if (!v) for (const k of cache.keys()) if (!OPEN.has(k)) cache.delete(k); people.forEach(tell); };
  const emit = (w) => { const { rows } = cache.get(w.name), copy = structuredClone(rows); w.seen = cache.get(w.name).v; w.cb(w.name === 'settings' ? copy[0] ?? {} : copy); };
  const refresh = () => (line = line.then(async () => {
    const have = Object.fromEntries([...watchers].map((w) => [w.name, cache.get(w.name)?.v ?? -1]));
    if (!Object.keys(have).length) return;
    try {
      const fresh = await post('read', { have });
      if (Object.values(fresh).some((r) => r.denied)) setOwner(false);
      for (const [name, r] of Object.entries(fresh)) if (!r.denied) cache.set(name, r);
      for (const w of [...watchers]) if (cache.has(w.name) && w.seen !== cache.get(w.name).v) emit(w);
    } catch (e) { for (const w of [...watchers]) if (!cache.has(w.name)) w.onError(e); }
  }));
  let soon = false;
  const refreshSoon = () => { if (!soon) { soon = true; queueMicrotask(() => { soon = false; refresh(); }); } };
  // The dashboard looks for news every 20 seconds. Shoppers get fresh stock whenever they come back to the page.
  setInterval(() => { if (owner && document.visibilityState === 'visible' && [...watchers].some((w) => !OPEN.has(w.name))) refresh(); }, EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  const call = (door) => async (action, input = {}) => { try { return await post(door, { action, input }); } finally { await refresh(); } };
  return {
    shop: call('shop'), admin: call('admin'),
    watch: (name, cb, onError = console.error) => { const w = { name, cb, onError }; watchers.add(w); if (cache.has(name)) queueMicrotask(() => watchers.has(w) && cache.has(name) && emit(w)); refreshSoon(); return () => watchers.delete(w); },
    watchOwner: (cb) => { people.add(cb); if (owner !== null) queueMicrotask(() => people.has(cb) && tell(cb)); else asking ??= post('me').then((r) => setOwner(r.owner), () => setOwner(false)); return () => people.delete(cb); },
    signIn: async (password) => { await post('signin', { password }); setOwner(true); },
    signOut: async () => { await post('signout'); setOwner(false); },
  };
}
const OPEN = new Set(['publicProducts', 'publicReviews', 'gallery', 'settings']);
