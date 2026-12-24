# Put Yarnery online for free

This way costs ₹0 and needs no bank card. It runs on Cloudflare's free plan. If the shop ever gets more visits in a day than the free plan allows, it stops answering until the limit resets (5:30 am in India). It does not send you a bill.

You need a computer, an email address and about 20 minutes. You do **not** need Firebase for this. Ignore `SETUP.md` until you want it.

## Put it online

1. Install **Node.js 24 (LTS)** from https://nodejs.org.
2. Make a free account at https://dash.cloudflare.com/sign-up. Open the email they send and confirm your address. Don't add a card, and stay on the Free plan.
3. Unzip this folder and open it. Right-click an empty space and choose **Open in Terminal**.
4. Type these one at a time, pressing Enter after each. Skip `cmd` on a Mac.

   ```
   cmd
   npm install
   npm run free
   ```
5. Answer its questions:
   - Your browser opens. Sign in to Cloudflare and choose **Allow**.
   - It asks for a name for your address. Type something short, like `yarnery`. If it's taken, try `yarneryloops`.
   - Choose your **owner password**: at least 12 characters, used nowhere else. Never share it.
   - Email alerts are optional. Press Enter to skip.

At the end it shows your shop's address, like `https://shop.yarnery.workers.dev`. A new address can take a few minutes to work.

## Before you share it

1. Open your address with `/admin` at the end and sign in with your owner password.
2. **Settings:** save your UPI ID, the name on that account and the courier charge. Read the UPI ID letter by letter: money goes wherever it says.
3. **Products:** add your products.
4. Place one small real order from your phone. Check that the money arrives, then verify it in the dashboard.
5. Open the site on two different networks, such as Jio and Airtel.

Then follow step 10 in `SETUP.md` to add the address to Instagram and Facebook.

## Remove your test entries before you open

| Entry | Where to delete it |
|---|---|
| Orders, with their customer, payments, invoice and review | Orders, open the order, **Delete test order** at the bottom |
| Products | Products, Edit, Delete product |
| Expenses | Expenses, Delete |
| Messages, reviews you added, gallery photos | Reviews and messages |
| Custom requests | Custom requests, Delete request |

Deleting can't be undone. For a real order, use Cancel order and record the refund instead. When no invoices are left, numbering starts again from 1.

## Later

| You want to | Do this |
|---|---|
| Change products, prices, photos, orders | Use the dashboard. No computer needed |
| Put a new version of the website online | Export a backup, unzip the new version into a new folder, then `cmd`, `npm install` and `npm run free` there. Use the same Cloudflare account. Your address, orders and products are kept |
| Change or reset the owner password | `npm run free:password`. It signs out every device |
| Keep a backup | Dashboard, Overview, Export all records to Excel. Do it every week: the free plan keeps no backup for you to download |

Don't change `"name"` in `wrangler.jsonc` after your first order: that would start a new, empty shop.
