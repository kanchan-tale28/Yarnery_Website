// Connects the shop rules in core/ to Firestore and Cloud Storage.
export function firestoreStore(db) {
  const ref = (path) => db.doc(path);
  return {
    get: async (path) => (await ref(path).get()).data() ?? null,
    set: (path, data) => ref(path).set(data), update: (path, data) => ref(path).update(data), del: (path) => ref(path).delete(),
    list: async (collection, where = []) => (await where.reduce((q, [f, op, v]) => q.where(f, op, v), db.collection(collection)).get()).docs.map((d) => ({ id: d.id, ...d.data() })),
    tx: (fn) => db.runTransaction((t) => fn({
      get: async (path) => (await t.get(ref(path))).data() ?? null,
      set: (path, data) => t.set(ref(path), data), update: (path, data) => t.update(ref(path), data), del: (path) => t.delete(ref(path)),
    })),
  };
}

export function storageFiles(bucket) {
  const base = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/`;
  const urlFor = (path) => `${base}${encodeURIComponent(path)}?alt=media`;
  const cache = (path) => (path.startsWith('public/') ? 'public, max-age=31536000, immutable' : 'private, no-store');
  return {
    async put(path, { b64, mime }) {
      await bucket.file(path).save(Buffer.from(b64, 'base64'), { resumable: false, contentType: mime, metadata: { cacheControl: cache(path) } });
      return path.startsWith('public/') ? urlFor(path) : null;
    },
    async read(path) { const f = bucket.file(path), [[bytes], [meta]] = await Promise.all([f.download(), f.getMetadata()]); return `data:${meta.contentType};base64,${bytes.toString('base64')}`; },
    async copy(from, to) { await bucket.file(from).copy(bucket.file(to), { metadata: { cacheControl: 'public, max-age=300' } }); return urlFor(to); },
    remove: (path) => bucket.file(path).delete({ ignoreNotFound: true }),
    isOurs: (url) => url.startsWith(`${base}public%2F`),
  };
}
