// UPI payment links. Each app has its own link type; upi:// asks the phone to choose.
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isPhone = () => /Android/i.test(navigator.userAgent) || ios();
export const UPI_APPS = [
  { id: 'gpay', name: 'Google Pay', base: () => (ios() ? 'gpay://upi/pay' : 'tez://upi/pay') },
  { id: 'phonepe', name: 'PhonePe', base: () => 'phonepe://pay' },
  { id: 'paytm', name: 'Paytm', base: () => 'paytmmp://pay' },
  { id: 'other', name: 'Another UPI app', base: () => 'upi://pay' },
];
export function upiLink({ upiId, upiName, amount, orderId }, base = 'upi://pay') {
  const q = { pa: upiId, pn: upiName || 'Yarnery', am: (amount / 100).toFixed(2), cu: 'INR', tn: `Yarnery ${orderId}` };
  return `${base}?${Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%40/g, '@')}`).join('&')}`;
}
