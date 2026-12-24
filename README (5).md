# Yarnery

**The Little Loops of Love.** The online shop for Yarnery, a small handmade crochet business: keychains, plushies, flowers, hampers and home decor.

![The Yarnery home page](public/share.jpg)

Instagram: [@yarnery_loops](https://instagram.com/yarnery_loops)

## What it does

**For customers**

- Browse by category, search, and save a cart and wishlist without an account
- Choose colours and sizes, each with its own price and stock
- Send an idea with pictures to the Custom Crochet Studio
- Pay the full amount in advance by UPI: app buttons on phones, a QR code, or the UPI ID
- See every order in **My orders**, with tracking steps, invoice and receipts. On a new phone, a mobile number and delivery PIN code bring the orders back
- Leave a review after delivery

**For the owner** (`/admin`)

- Orders, payments to check, invoices and receipts, customers, expenses
- Products with several photos, variants, stock, Featured and Bestseller
- Reviews, messages, gallery, custom requests and page photos
- Sales, expenses and profit worked out only from real records, with Excel export

## Built with

React, Vite and React Router. The live shop runs on Cloudflare Workers with a small SQLite database, inside Cloudflare's free plan. A Firebase version is included too.

## Run it on your computer

You need [Node.js 24](https://nodejs.org).

```
npm install
npm run practice
```

Open the address it shows, usually `http://localhost:5173`. Practice mode keeps everything in your browser, and no real payment is taken.

## Put it online

```
npm install
npm run free
```

This builds the shop and puts it on Cloudflare. Run it again to update the live site: products and orders are kept. The full steps are in [FREE-SETUP.md](FREE-SETUP.md).

Pushing to GitHub does **not** update the live site.

| Command | What it does |
|---|---|
| `npm run practice` | Runs the whole shop on your computer |
| `npm run free` | Puts the shop online on Cloudflare, or updates it |
| `npm run free:password` | Changes the owner password |
| `npm test` | Checks prices, payments, stock, invoices and privacy rules |
| `npm run deploy` | Puts it online on Firebase instead. See [SETUP.md](SETUP.md) |

## How a payment becomes "paid"

1. The customer pays in their UPI app and uploads a screenshot.
2. The order shows **Payment Pending**. No money is counted yet.
3. The owner checks their own bank or UPI app, then presses **Verify payment**.
4. The order becomes **Confirmed**, and gets its invoice, only once the full amount is verified.

A screenshot alone never marks an order as paid.

## Where things are

| Folder | Contents |
|---|---|
| `src/pages` | Customer pages |
| `src/admin` | Owner dashboard |
| `src/components`, `src/styles.css` | Shared pieces, colours and fonts |
| `src/assets` | Logo, stickers, paper textures and photos |
| `functions/core` | The shop's rules: orders, payments, stock and figures |
| `free` | The Cloudflare backend |
| `functions`, `firestore.rules`, `storage.rules` | The Firebase backend and its locks |
| `tests` | Automatic checks |

## Keep it safe

- Never put passwords, app passwords or customer exports in this repository.
- The owner password is stored in Cloudflare, not in these files.
- Orders and customer details stay in the shop's database, so GitHub is not a backup of them. Export them to Excel from the dashboard every week.

## Ownership

The Yarnery name, logo, photos and artwork belong to Yarnery. Please don't reuse them without permission.
