import { useCallback, useEffect, useRef, useState } from 'react';
import { formatINR } from '@core/money.js';
export { formatINR };

export const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');
/** "499.50" typed by a person becomes 49950 paise. Empty becomes null; nonsense becomes NaN, which the backend refuses. */
export const toPaise = (s) => { const t = String(s ?? '').replace(/[₹,\s]/g, ''); return t === '' ? null : /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : NaN; };
export const toRupees = (p) => (p === null || p === undefined ? '' : String(p / 100));

export function usePage(title) { useEffect(() => { document.title = title ? `${title} | Yarnery` : 'Yarnery, little loops of love'; }, [title]); }

/** Runs something that may fail, and keeps the button state and error message. */
export function useAction() {
  const [state, set] = useState({ busy: false, error: '' }), live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const run = useCallback(async (fn) => {
    set({ busy: true, error: '' });
    try { const r = await fn(); if (live.current) set({ busy: false, error: '' }); return r ?? true; } catch (e) { console.warn(e); if (live.current) set({ busy: false, error: e.message || 'Something went wrong. Please try again.' }); return null; }
  }, []);
  return { ...state, run };
}

/** Shrinks a phone photo before upload, so it is quick on mobile data. */
export async function readImage(file, max = 1600) {
  if (!file || !file.size) return null;
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('That file could not be opened as a picture. Please use a JPG, PNG or WebP image.'); }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return { data: c.toDataURL('image/jpeg', 0.85) };
}
export const formData = (e) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)); };
/** Saves a file. Inside a Claude preview, files go through the preview's own save prompt. */
export async function download(name, blob) {
  if (window.claude?.use) {
    const files = await window.claude.use('downloads'); if (!files) throw new Error('Downloads are not available in this preview.');
    try { await files.save({ filename: name, data: blob }); } catch (e) { if (e.code !== 'declined') throw new Error('The file could not be saved here. Please try again.'); } return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
