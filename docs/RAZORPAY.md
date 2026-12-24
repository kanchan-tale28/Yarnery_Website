# Adding Razorpay later

The site is ready for it: every payment has a `provider`, and one function, `recordVerifiedPayment()` in `functions/core/shop.js`, is the only place that adds money to an order. Today your "Verify payment" button calls it. Later a Razorpay webhook calls it too, so invoices, receipts, statuses and the dashboard need no changes.

What a developer adds:

1. **Secrets.** Store `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` with `firebase functions:secrets:set`. Never put them in `.env` or anywhere under `src/`.
2. **`createRazorpayOrder`** in the `shop` function: find the order by number and phone, take the amount from `nextPayment(order)`, create the Razorpay order on the server, and save its ID.
3. **`razorpayWebhook`**, a new `onRequest` function:
   - Check the signature against the raw request body before reading anything else.
   - Use the Razorpay payment ID as the `payments` document ID and stop if it already exists, because webhooks can arrive more than once.
   - Call `recordVerifiedPayment()` in a transaction with the amount Razorpay reports.
4. **A button** in `Pay` in `src/pages/Track.jsx`. The browser's "success" message must never mark an order as paid. Only the webhook may.
5. **`providers.js`**: switch on the `razorpay` line.

Keep manual UPI as a second option while you test in Razorpay's test mode.
