// Keeps every order, product and photo in the shop's own small database.
const CHUNK = 1_500_000; // one database row can hold 2 MB at most
const split = (path) => { const i = path.indexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };
const OPS = { '==': (a, b) => a === b };

export function sqlStore(storage, onNotice = () => {}) {
  const { sql } = storage;
  sql.exec('CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (col, id)) WITHOUT ROWID');
  sql.exec('CREATE TABLE IF NOT EXISTS versions (col TEXT PRIMARY KEY, v INTEGER NOT NULL) WITHOUT ROWID');
  const look = (path) => { const [row] = sql.exec('SELECT data FROM docs WHERE col = ? AND id = ?', ...split(path)); return row ? JSON.parse(row.data) : null; };
  // Everything in one go: either all of it is saved, or none of it.
  const write = (changes) => {
    storage.transactionSync(() => {
      const cols = new Set();
      for (const [path, data] of changes) {
        const [col, id] = split(path); cols.add(col);
        if (data === null) sql.exec('DELETE FROM docs WHERE col = ? AND id = ?', col, id);
        else sql.exec('INSERT INTO docs VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET data = excluded.data', col, id, JSON.stringify(data));
      }
      for (const col of cols) sql.exec('INSERT INTO versions VALUES (?, 1) ON CONFLICT DO UPDATE SET v = v + 1', col);
    });
    for (const [path, data] of changes) if (data?.title && path.startsWith('notifications/')) onNotice(data);
  };
  const merged = (base, path, data) => { if (!base) throw new Error(`No document to update: ${path}`); return { ...base, ...data }; };
  let queue = Promise.resolve();
  // Changes wait in one line, so two customers can never buy the same last piece.
  const inLine = (work) => { const run = queue.then(work); queue = run.catch(() => {}); return run; };
  const store = {
    get: async (path) => look(path),
    set: (path, data) => inLine(() => write([[path, data]])),
    update: (path, data) => inLine(() => write([[path, merged(look(path), path, data)]])),
    del: (path) => inLine(() => write([[path, null]])),
    peek: (col) => [...sql.exec('SELECT id, data FROM docs WHERE col = ?', col)].map((r) => ({ id: r.id, ...JSON.parse(r.data) })),
    list: async (col, where = []) => store.peek(col).filter((d) => where.every(([f, op, val]) => OPS[op](f.split('.').reduce((x, k) => x?.[k], d), val))),
    version: (col) => [...sql.exec('SELECT v FROM versions WHERE col = ?', col)][0]?.v ?? 0,
    tx: (fn) => inLine(async () => {
      const pending = new Map(), now = (p) => (pending.has(p) ? pending.get(p) : look(p));
      const result = await fn({
        get: async (p) => { if (pending.size) throw new Error(`Transaction read after write: ${p}`); return look(p); },
        set: (p, d) => pending.set(p, d), update: (p, d) => pending.set(p, merged(now(p), p, d)), del: (p) => pending.set(p, null),
      });
      write([...pending]); return result;
    }),
  };
  return store;
}

const toBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };

export function sqlFiles(storage) {
  const { sql } = storage;
  sql.exec('CREATE TABLE IF NOT EXISTS files (path TEXT NOT NULL, part INTEGER NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (path, part))');
  const url = (path) => (path.startsWith('public/') ? `/media/${path.slice(7)}` : null);
  const remove = (path) => { sql.exec('DELETE FROM files WHERE path = ?', path); };
  const save = (path, mime, bytes) => { storage.transactionSync(() => { remove(path); for (let i = 0, n = 0; i < bytes.length; i += CHUNK, n++) sql.exec('INSERT INTO files VALUES (?, ?, ?, ?)', path, n, mime, bytes.slice(i, i + CHUNK)); }); return url(path); };
  const open = (path) => {
    const parts = [...sql.exec('SELECT mime, bytes FROM files WHERE path = ? ORDER BY part', path)];
    if (!parts.length) return null;
    const bytes = new Uint8Array(parts.reduce((n, p) => n + p.bytes.byteLength, 0)); let at = 0;
    for (const p of parts) { bytes.set(new Uint8Array(p.bytes), at); at += p.bytes.byteLength; }
    return { mime: parts[0].mime, bytes };
  };
  const must = (path) => { const f = open(path); if (!f) throw new Error('File not found'); return f; };
  return {
    open, put: async (path, { b64, mime }) => save(path, mime, toBytes(b64)),
    read: async (path) => { const f = must(path); return `data:${f.mime};base64,${toB64(f.bytes)}`; },
    copy: async (from, to) => { const f = must(from); return save(to, f.mime, f.bytes); },
    remove: async (path) => remove(path), isOurs: (u) => /^\/media\/[a-z]+\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(u),
  };
}
