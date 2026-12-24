// A tiny in-memory stand-in for Firestore and Storage. Used by the tests and by the
// no-setup preview. It keeps Firestore's main rule: in a transaction, read before you write.
const clone = (x) => (x === undefined || x === null ? null : structuredClone(x));
const OPS = { '==': (a, b) => a === b };

export function createMemoryStore(initial = {}, onChange = () => {}) {
  const docs = new Map(Object.entries(initial));
  const get = async (path) => clone(docs.get(path));
  const write = (changes) => { for (const [path, data] of changes) data === null ? docs.delete(path) : docs.set(path, clone(data)); onChange(new Set(changes.map(([p]) => p.split('/')[0]))); };
  const merged = (base, path, data) => { if (!base) throw new Error(`No document to update: ${path}`); return { ...base, ...data }; };
  let queue = Promise.resolve();
  const store = {
    get,
    set: async (path, data) => write([[path, data]]),
    update: async (path, data) => write([[path, merged(docs.get(path), path, data)]]),
    del: async (path) => write([[path, null]]),
    list: async (collection, where = []) => store.peek(collection).filter((d) => where.every(([f, op, val]) => OPS[op](f.split('.').reduce((x, k) => x?.[k], d), val))),
    peek: (collection) => [...docs].filter(([p]) => p.startsWith(`${collection}/`)).map(([p, d]) => ({ id: p.slice(collection.length + 1), ...clone(d) })),
    tx: (fn) => {
      const run = queue.then(async () => {
        const pending = new Map();
        const now = (p) => (pending.has(p) ? pending.get(p) : docs.get(p));
        const t = {
          get: async (p) => { if (pending.size) throw new Error(`Transaction read after write: ${p}`); return get(p); },
          set: (p, d) => pending.set(p, d), update: (p, d) => pending.set(p, merged(now(p), p, d)), del: (p) => pending.set(p, null),
        };
        const result = await fn(t); write([...pending]); return result;
      });
      queue = run.catch(() => {}); return run;
    },
    dump: () => Object.fromEntries(docs),
  };
  return store;
}

export function createMemoryFiles(store) {
  const put = async (path, { b64, mime }) => { const url = `data:${mime};base64,${b64}`; await store.set(`files/${path.replaceAll('/', '|')}`, { url }); return url; };
  const read = async (path) => { const f = await store.get(`files/${path.replaceAll('/', '|')}`); if (!f) throw new Error('File not found'); return f.url; };
  return {
    put, read, isOurs: (url) => url.startsWith('data:image/'),
    copy: async (from, to) => { const url = await read(from); await store.set(`files/${to.replaceAll('/', '|')}`, { url }); return url; },
    remove: async (path) => store.del(`files/${path.replaceAll('/', '|')}`),
  };
}
