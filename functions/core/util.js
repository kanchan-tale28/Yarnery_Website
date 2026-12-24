// Small helpers shared by the backend and the preview. No Firebase in here.
export class AppError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
export const fail = (code, message) => { throw new AppError(code, message); };

export function text(value, label, { max = 200, required = false } = {}) {
  const s = typeof value === 'string' ? value.replace(/\u0000/g, '').trim() : '';
  if (!s && required) fail('invalid-argument', `Please add ${label}.`);
  if (s.length > max) fail('invalid-argument', `${label[0].toUpperCase()}${label.slice(1)} is too long (${max} characters at most).`);
  return s;
}

export function phone(value) {
  const digits = String(value ?? '').replace(/\D/g, '').replace(/^(?:0091|91|0)(?=\d{10}$)/, '');
  if (!/^[6-9]\d{9}$/.test(digits)) fail('invalid-argument', 'Please enter a 10-digit Indian mobile number.');
  return digits;
}

export function email(value, required = false) {
  const s = text(value, 'an email address', { max: 120, required }).toLowerCase();
  if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) fail('invalid-argument', 'That email address does not look right.');
  return s;
}

/** Every amount is a whole number of paise, so there are no decimal rounding errors. */
export function money(value, label, { allowNull = false, min = 0 } = {}) {
  if (allowNull && (value === null || value === undefined || value === '')) return null;
  if (!Number.isInteger(value) || value < min || value > 1_000_000_00) fail('invalid-argument', `Please enter a valid amount for ${label}.`);
  return value;
}

export function int(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) fail('invalid-argument', `${label} must be a whole number from ${min} to ${max}.`);
  return value;
}

export function oneOf(value, allowed, label) {
  if (!allowed.includes(value)) fail('invalid-argument', `Please choose ${label}.`);
  return value;
}

export function id(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(value)) fail('invalid-argument', 'That link or number is not valid.');
  return value;
}

export function isoDate(value, label, required = false) {
  if (!value && !required) return '';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) fail('invalid-argument', `Please choose ${label}.`);
  return value;
}

export function httpsUrl(value, label) {
  const s = text(value, label, { max: 500 });
  if (s && !/^https:\/\/[^\s"'<>]+$/i.test(s)) fail('invalid-argument', `${label[0].toUpperCase()}${label.slice(1)} must start with https://`);
  return s;
}

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Checks the file's real contents, not just the name or type the browser claims. */
export function image(value, label, required = false) {
  if (!value?.data) { if (required) fail('invalid-argument', `Please add ${label}.`); return null; }
  const b64 = String(value.data).replace(/^data:[^,]*,/, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) fail('invalid-argument', 'That image could not be read. Please try another one.');
  if (b64.length * 0.75 > MAX_IMAGE_BYTES) fail('invalid-argument', 'That image is too big. Please keep it under 4 MB.');
  const head = atob(b64.slice(0, 24));
  const at = (i, ...bytes) => bytes.every((b, k) => head.charCodeAt(i + k) === b);
  let mime = '', ext = '';
  if (at(0, 0xff, 0xd8, 0xff)) [mime, ext] = ['image/jpeg', 'jpg'];
  else if (at(0, 0x89, 0x50, 0x4e, 0x47)) [mime, ext] = ['image/png', 'png'];
  else if (head.slice(0, 4) === 'RIFF' && head.slice(8, 12) === 'WEBP') [mime, ext] = ['image/webp', 'webp'];
  else fail('invalid-argument', 'Please upload a JPG, PNG or WebP image.');
  return { b64, mime, ext };
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I; 32 letters so no bias
/** A short mark that is the same for the same picture. Used to spot a screenshot sent twice. */
export function fingerprint(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(16)}${(a >>> 0).toString(16)}-${text.length}`;
}

export function randomCode(length) {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % 32]).join('');
}

const IST_MS = 5.5 * 3600 * 1000;
/** An ISO timestamp as it falls on the calendar in India: "2026-12-25". */
export const istDay = (iso) => new Date(Date.parse(iso) + IST_MS).toISOString().slice(0, 10);

export function financialYear(iso) {
  const [y, m] = istDay(iso).split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
}
