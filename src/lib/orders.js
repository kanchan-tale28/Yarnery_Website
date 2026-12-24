// "My orders" on this phone or computer. Only the order number and phone are kept here;
// the details always come fresh from the shop, which checks that both match.
const KEY = 'yarnery-orders', MOST = 30;
let memory = null; // used when the browser blocks storage

export function savedOrders() {
  if (memory) return memory;
  try { const list = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(list) ? list.filter((o) => o?.orderId && o?.phone) : []; } catch { return []; }
}
function keep(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); memory = null; } catch { memory = list; } }
try { const old = JSON.parse(sessionStorage.getItem('yarnery-order')); if (old?.orderId && old?.phone) queueMicrotask(() => { remember(old.orderId, old.phone); sessionStorage.removeItem('yarnery-order'); }); } catch { /* nothing to bring over */ }
export const remember = (orderId, phone) => { const list = savedOrders(); if (!list.some((o) => o.orderId === orderId)) keep([{ orderId, phone }, ...list].slice(0, MOST)); };
export const forget = (orderId) => keep(savedOrders().filter((o) => o.orderId !== orderId));
