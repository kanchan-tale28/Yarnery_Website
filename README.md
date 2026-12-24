# Yarnery

Little loops of love. A shop, a custom studio and an owner dashboard, built with React and Firebase.

**New here? Open [SETUP.md](SETUP.md).** It goes step by step from an empty computer to a live site.

| Command | What it does |
|---|---|
| `npm run practice` | The whole shop on your computer, no Firebase needed |
| `npm test` | Checks prices, payments, stock, invoices and dashboard sums |
| `npm run dev` | The site on your computer, using your real Firebase |
| `npm run deploy` | Tests, builds and publishes |

## Where things are

| Folder | Contents |
|---|---|
| `src/pages` | Customer pages |
| `src/admin` | Owner dashboard |
| `src/components`, `src/styles.css` | Shared pieces, colours and fonts |
| `src/assets/art`, `scripts` | Original stickers. `scripts/make-art.mjs` and `scripts/render-art.py` paint them |
| `functions/core` | The shop's rules: orders, payments, stock, analytics |
| `functions/index.js` | The secure backend and the alert emails |
| `firestore.rules`, `storage.rules` | The locks on your data and files |
| `docs/RAZORPAY.md` | How to add Razorpay later |

## How a payment becomes "paid"

1. The customer pays in their UPI app and sends a screenshot. No reference number is asked for.
2. The order shows Payment Pending. No money is counted.
3. You check your own bank or UPI app, tick the box and press Verify payment.
4. The order becomes Confirmed, and gets its invoice, only when the full amount has been verified. There are no part payments: if someone sends less, the order keeps waiting for the rest.
