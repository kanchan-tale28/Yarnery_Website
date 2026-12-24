// The free backend. Runs on Cloudflare's free plan, with no bank card.
// It uses the same shop rules as the Firebase version: everything in functions/core.
import { DurableObject } from 'cloudflare:workers';
import { runAdmin, runShop } from '../functions/core/index.js';
import { limit } from '../functions/core/shop.js';
import { AppError, fail } from '../functions/core/util.js';
import { sqlFiles, sqlStore } from './store.js';
import { sendMail } from './mail.js';

const COOKIE = '__Host-yarnery', DAYS = 7, MAX_BODY = 20_000_000;
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));

// What the browser may read. Anything not listed here can't be read at all.
const PUBLIC = {
  publicProducts: ['products', (r) => r.published === true], publicReviews: ['reviews', (r) => r.approved === true],
  gallery: ['gallery', () => true], settings: ['settings', (r) => r.id === 'public'],
};
const OWNER = { settings_private: ['settings', (r) => r.id === 'private'], ...Object.fromEntries(['orders', 'payments', 'products', 'customers', 'expenses', 'customRequests', 'reviews', 'messages', 'notifications'].map((c) => [c, [c, () => true]])) };

/** The pages themselves come from Cloudflare's free file hosting. Only /api and /media reach this code. */
export default {
  fetch: (req, env) => env.SHOP.get(env.SHOP.idFromName('yarnery'), { locationHint: 'apac' }).fetch(req),
};

export class Shop extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.store = sqlStore(state.storage, (note) => state.waitUntil(this.alert(note)));
    this.files = sqlFiles(state.storage);
  }

  async alert(n) {
    const { GMAIL_ADDRESS: to, GMAIL_APP_PASSWORD: pass } = this.env;
    if (!to || !pass) return;
    try { await sendMail({ to, pass, subject: n.title, text: `${n.title}.\n\nOpen it: ${this.site}/admin/${n.link}` }); } catch (e) { console.error('Alert email failed', e.message); }
  }

  async context(req, isAdmin) {
    let salt = (await this.store.get('secrets/salt'))?.value;
    if (!salt) { salt = random(); await this.store.set('secrets/salt', { value: salt }); }
    const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown', who = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
    return { store: this.store, files: this.files, now: () => new Date().toISOString(), ipKey: (await sha(salt + who)).slice(0, 24), isAdmin };
  }

  /** Signed in only while the session is known, in date, and made with the current password. */
  async session(req) {
    const token = req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-yarnery=([0-9a-f]{64})(?:;|$)/)?.[1];
    if (!token || !this.env.OWNER_PASSWORD) return null;
    const path = `sessions/${await sha(token)}`, s = await this.store.get(path);
    if (!s) return null;
    if (s.until < Date.now() || s.password !== await sha(s.salt + this.env.OWNER_PASSWORD)) { await this.store.del(path); return null; }
    return path;
  }

  async signIn(req, { password }) {
    const right = this.env.OWNER_PASSWORD ?? '';
    if (right.length < 12) fail('failed-precondition', 'The owner password is not set yet. Run "npm run free" on your computer to set one.');
    await limit(await this.context(req, false), 'signin', (await this.context(req, false)).ipKey, 8, 15);
    // Comparing scrambled copies takes the same time however close a guess is.
    const salt = random(), [a, b] = await Promise.all([sha(salt + String(password ?? '')), sha(salt + right)]);
    if (a !== b) fail('permission-denied', "That password isn't right.");
    for (const s of await this.store.list('sessions')) if (s.until < Date.now()) await this.store.del(`sessions/${s.id}`);
    const token = random();
    await this.store.set(`sessions/${await sha(token)}`, { until: Date.now() + DAYS * 864e5, salt, password: b });
    return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=${token}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict` });
  }

  read({ have = {} }, isOwner) {
    const out = {};
    for (const name of Object.keys(have).slice(0, 20)) {
      const rule = Object.hasOwn(PUBLIC, name) ? PUBLIC[name] : isOwner && Object.hasOwn(OWNER, name) ? OWNER[name] : null;
      if (!rule) { out[name] = { denied: true }; continue; }
      const v = this.store.version(rule[0]);
      if (have[name] !== v) out[name] = { v, rows: this.store.peek(rule[0]).filter(rule[1]) };
    }
    return out;
  }

  async fetch(req) {
    const url = new URL(req.url), path = url.pathname; this.site = url.origin;
    try {
      if (path.startsWith('/media/') && req.method === 'GET') {
        const file = this.files.open(`public/${path.slice(7)}`);
        return file ? new Response(file.bytes, { headers: { 'Content-Type': file.mime, 'Cache-Control': path.startsWith('/media/reviews/') ? 'public, max-age=300' : 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } }) : new Response('Not found', { status: 404 });
      }
      // Only this website's own pages may send anything here.
      const origin = req.headers.get('Origin');
      if (req.method !== 'POST' || (origin && origin !== url.origin) || !req.headers.get('Content-Type')?.startsWith('application/json')) return json({ code: 'permission-denied', message: 'Not allowed.' }, 403);
      if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BODY) fail('invalid-argument', 'Those pictures are too big together. Please send fewer.');
      let body; try { body = await req.json(); } catch { fail('invalid-argument', 'That could not be read. Please try again.'); }
      if (!body || typeof body !== 'object') fail('invalid-argument', 'Unknown request.');
      const session = await this.session(req);
      switch (path) {
        case '/api/shop': return json(await runShop(await this.context(req, false), body.action, body.input ?? {}) ?? null);
        case '/api/admin': return session ? json(await runAdmin(await this.context(req, true), body.action, body.input ?? {}) ?? null) : json({ code: 'unauthenticated', message: 'Please sign in again.' }, 401);
        case '/api/read': return json(this.read(body, !!session));
        case '/api/me': return json({ owner: !!session });
        case '/api/signin': return await this.signIn(req, body);
        case '/api/signout': if (session) await this.store.del(session); return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict` });
        default: return json({ code: 'not-found', message: 'Not found.' }, 404);
      }
    } catch (e) {
      if (e instanceof AppError) return json({ code: e.code, message: e.message }, 400);
      const ref = random().slice(0, 8); console.error(`Request failed ${ref}`, e.stack ?? e);
      return json({ code: 'internal', message: `Something went wrong (${ref}).` }, 500);
    }
  }
}
