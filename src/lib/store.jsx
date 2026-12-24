import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { isOrderable, offer } from '@core/money.js';
import { watch } from './backend/index.js';

const Ctx = createContext(null);
export const useShop = () => useContext(Ctx);

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is off: the cart lasts for this visit */ } };

export function ShopProvider({ children }) {
  const [products, setProducts] = useState(null), [settings, setSettings] = useState({}), [offline, setOffline] = useState(false);
  const [cart, setCart] = useState(() => load('yarnery-cart', {})), [wishlist, setWishlist] = useState(() => load('yarnery-wishlist', []));
  const [toast, setToast] = useState('');
  useEffect(() => {
    const err = (e) => { console.error(e); setOffline(true); };
    const stops = [watch('publicProducts', (rows) => { setOffline(false); setProducts(rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt))); }, err), watch('settings', setSettings, err)];
    return () => stops.forEach((s) => s());
  }, []);
  useEffect(() => save('yarnery-cart', cart), [cart]);
  useEffect(() => save('yarnery-wishlist', wishlist), [wishlist]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);

  const value = useMemo(() => {
    const byId = new Map((products ?? []).map((p) => [p.id, p]));
    // A cart key is the product's id, plus ~ and the variant's id when it has variants.
    const lines = Object.entries(cart).map(([key, qty]) => {
      const [id, variantId = ''] = key.split('~'), product = byId.get(id), o = offer(product, variantId);
      return { key, id, variantId, qty, product, name: o?.label ? `${product.name} (${o.label})` : product?.name, price: o?.price, stock: o?.stock, ok: isOrderable(product, variantId) };
    });
    const good = lines.filter((l) => l.ok);
    const setQty = (id, qty) => setCart((c) => { const n = { ...c }; if (qty > 0) n[id] = Math.min(qty, 20); else delete n[id]; return n; });
    return {
      products, settings, offline, byId, wishlist, toast, lines, setQty, setToast,
      count: Object.values(cart).reduce((a, b) => a + b, 0),
      subtotal: good.reduce((s, l) => s + l.price * l.qty, 0),
      canCheckout: good.length > 0 && good.length === lines.length,
      add: (p, variantId = '') => { const key = variantId ? `${p.id}~${variantId}` : p.id, o = offer(p, variantId); setCart((c) => ({ ...c, [key]: Math.min((c[key] ?? 0) + 1, o.stock ?? 20, 20) })); setToast(`${p.name} is in your cart`); },
      clear: () => setCart({}),
      toggleWish: (p) => { const on = wishlist.includes(p.id); setWishlist(on ? wishlist.filter((x) => x !== p.id) : [...wishlist, p.id]); setToast(on ? `${p.name} removed from your wishlist` : `${p.name} saved to your wishlist`); },
    };
  }, [products, settings, offline, cart, wishlist, toast]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
