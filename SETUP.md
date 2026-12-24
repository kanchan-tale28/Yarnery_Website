# Setting up Yarnery on Firebase

**No budget?** Use `FREE-SETUP.md` instead. It costs nothing and needs no card.

You don't need to know how to code. Go in order, and don't skip step 8.

## 1. Try it on your computer first

1. Install **Node.js 24 (LTS)** from https://nodejs.org.
2. Unzip this folder. Open a terminal in it (Windows: right-click the folder, then Open in Terminal).
3. Type these, pressing Enter after each:

   ```
   npm install
   npm run practice
   ```
4. Open the address it shows, usually http://localhost:5173.

This is practice mode. Everything works, but orders stay in your browser. Open the owner dashboard from the dark bar at the top, save a UPI ID and a courier charge in Settings, add a product with a price, then buy your own product.

## 2. Create your Firebase project

1. Go to https://console.firebase.google.com and choose **Create a project**. Call it `yarnery`.
2. Upgrade it to the **Blaze** (pay as you go) plan. Firebase requires this for file storage and for the secure backend. You need a bank card. There is a free monthly allowance, and small shops often stay near it, but it isn't a promise.
3. **Set a budget alert** when it offers one. It emails you. It does not stop spending.

## 3. Switch on the three services

In the Firebase console, under Build:

1. **Firestore Database**: Create database, location **asia-south1 (Mumbai)**, production mode. The location can't be changed later, and the backend expects Mumbai.
2. **Storage**: Get started, production mode. To keep photos within Google's free allowance, choose **us-central1**, us-east1 or us-west1. Mumbai is closer, but photo storage there is charged from the first photo. The location can't be changed later.
3. **Authentication**: Get started, then Sign-in method, then switch on **Google**.

## 4. Connect the website

1. Click the gear, then **Project settings**. Under Your apps, click the `</>` icon and register a web app called `Yarnery`.
2. It shows a block of settings. In your folder, copy `.env.example` and name the copy `.env`. Paste each value after its `=`, without quotes. Put your site address in `VITE_SITE_URL`: it is used for the picture people see when you share the link.

These values are not passwords. The locks are in the rules and the backend.

## 5. Say who the owner is

1. In the `functions` folder, copy `.env.example` and name the copy `.env`.
2. Put your Gmail address after `OWNER_EMAILS=`. Only accounts listed here can open the dashboard.
3. Put `https://YOUR-PROJECT-ID.web.app` after `SITE_URL=`.
4. Turn on 2-Step Verification for this Google account.

## 6. Let the shop email you

This sends you an email for each new order, payment proof, request, message and review.

1. Go to https://myaccount.google.com/apppasswords and create an app password called `Yarnery`. Use the same account as the first one in `OWNER_EMAILS`.
2. Keep the 16 letters ready for the next step. If you don't want emails, type `none` instead. The dashboard still shows everything.

## 7. Publish

```
npm install -g firebase-tools
firebase login
firebase use --add
npm --prefix functions install
firebase functions:secrets:set GMAIL_APP_PASSWORD
npm run deploy
```

- `firebase use --add`: pick your project and type `default` as the alias.
- `secrets:set`: paste the 16 letters. They are stored in Google Secret Manager, never in the website.
- The first deploy can stop with a permissions message about Eventarc. Google is still preparing the project. Wait five minutes and run `npm run deploy` again.

At the end you get your site address, `https://YOUR-PROJECT-ID.web.app`.

### Using Netlify instead (optional)

Firebase Hosting is simpler, because the rest of the shop lives there. If you prefer Netlify for the website itself:

1. Publish only the backend with `firebase deploy --only functions,firestore,storage`.
2. Put the project in a private GitHub repository. `.gitignore` already keeps your `.env` files out of it.
3. In Netlify, choose Add new project, then Import from Git. `netlify.toml` already holds the build settings.
4. In Netlify's Environment variables, add every line from your `.env`.
5. In Firebase, Authentication, Settings, Authorised domains, add your `something.netlify.app` address.
6. Put that address in `SITE_URL` and `VITE_SITE_URL`, and deploy both again.

You still need the Firebase Blaze plan, because orders, uploads and the dashboard run there.

## 8. Check it before you share the link

1. Open `/admin` and sign in with Google. Then try with a different Google account. It must be refused.
2. In **Settings**, save your UPI ID and the name on that account. Read the ID letter by letter: money goes wherever it says. Set the courier charge too (0 for free). If you leave it empty, customers wait for you to add it to each order before they can pay.
3. Add one real product at a low price.
4. On your phone, buy it. Try Google Pay, PhonePe and Paytm, then the QR code.
5. Send the payment proof. Check that the email arrives and the order is **not** marked as paid.
6. Verify it in the dashboard. It becomes Confirmed. Add a courier name, mark it shipped, and download the invoice and receipt.
7. Record a refund and cancel the test order, so it doesn't count as a sale.

**If a UPI app refuses the payment link:** some apps block links to personal UPI IDs from websites. That's the app's safety rule, not a fault in the site. The QR code and Copy UPI ID are there for this. A free business account in a UPI app may work better.

Optional, for a developer: with Java installed, `npm run test:rules` tests the database and file locks.

## 9. Block bots (recommended)

1. In the Firebase console, open **App Check** and register your web app with **reCAPTCHA Enterprise**.
2. Put the site key in `.env` after `VITE_RECAPTCHA_ENTERPRISE_KEY=`.
3. Run `npm run deploy` and place a test order.
4. If it works, set `REQUIRE_APP_CHECK=true` in `functions/.env` and deploy again.

## 10. Connect Instagram and Facebook

**Instagram (@yarnery_loops):** Edit profile, Links, Add external link. Paste your site address and call it `Shop Yarnery`. You can also add a Link sticker to your stories.

**Facebook Page:** open your Page, go to Edit details or About, and add the address under Website. Then change the Page's action button to Shop now and paste the same address.

**Ads:** use the site address, or one product's address, as the website link.

**On the site:** Instagram is already linked. Add your Facebook Page link in the dashboard under Settings.

The menus in these apps move around, so the wording may differ a little. When you paste your link in a post or message, it shows the Yarnery picture from `public/share.jpg`.

## 11. Your own domain (optional)

Buy a domain, then use Hosting, Add custom domain, in the Firebase console. Afterwards:

- add the domain under Authentication, Settings, Authorised domains
- add it to your reCAPTCHA key if you did step 9
- change `SITE_URL` and `VITE_SITE_URL`, then deploy again

## Adding your products

Dashboard, Products, Add product:

1. **Photos.** Choose several at once. Drag them in on a computer. The first is the main photo, and Make main changes it. You can come back and add more whenever you like, up to 12.
2. **Name, description and category.**
3. **Selling price and availability.** A product can be ordered only when it has a price and is In stock or Made to order. Stock goes down by itself with each order, and comes back if you cancel one.
4. **Variants**, if it comes in different colours or sizes. Each can have its own price and stock.
5. **Featured** puts it on the home page. **Bestseller** adds a small label and a Bestsellers row. You choose bestsellers yourself. The dashboard's sales chart shows what really sells most.

Photos look best taken upright, in daylight, on a plain cream or beige background. The shop shows them in a 4:5 frame.

The products you add in the preview or in practice mode stay in that browser. Once Firebase is connected, add your real products in the dashboard of your live site: photos are saved in Firebase Storage, and everything else in Firestore.

### Your own photos on the other pages

- **Category cards, About page, Custom studio page:** Dashboard, Page photos, Add photo. A place without a photo keeps its drawing. "Use the drawing again" takes your photo off.
- **Gallery:** Dashboard, Reviews and messages, add a gallery photo.
- **Home page:** tick **Featured** or **Bestseller** on a product and it shows there by itself.

Until you add a product, customers see "New pieces are on the hook". Only you, while signed in, see the "Add your first product" reminder.

### Reviews on the home page

Customers can leave a review from their delivered order, and you approve it. For kind words sent on Instagram or WhatsApp: Dashboard, Reviews and messages, **Add a review you received**. Add only real reviews, and ask the customer first. The newest six show at the bottom of the home page.

## Everyday use

| When | Do this |
|---|---|
| A payment proof arrives | Payments: find the money in your own bank or UPI app first, then verify |
| You get an order on Instagram | Orders, New order. The customer opens My orders and enters their mobile number and PIN code |
| Someone sends a custom idea | Custom requests: agree a price, then Turn into an order |
| You post a parcel | Open the order, save courier and tracking, then Move to Shipped |
| You buy yarn | Expenses. Profit is only right if you add your costs |
| Each month | Overview, Export all records to Excel, and keep the file as a backup |

Every order needs 100% payment. Until you verify the full amount, it can't be confirmed, processed or shipped.

## Before you open

- **Policies.** Write your refund, cancellation, shipping and privacy terms. The site doesn't include them, because they are your decisions.
- **GST.** The invoice can show a GSTIN but doesn't calculate GST. Ask an accountant whether you need to register.
- **Photos.** Ask before you share a customer's photo.

## If something goes wrong

| You see | Try this |
|---|---|
| "The Firebase settings are missing" | Step 4: the file must be called `.env`, not `.env.txt`. Then deploy again |
| "Not a Yarnery owner account" | Check the spelling in `functions/.env`, then deploy again |
| Sign-in window closes at once | Add your address under Authentication, Settings, Authorised domains |
| No alert emails | Check spam, then set the secret again (step 7) and deploy |
| "Something went wrong (a1b2c3d4)" | Firebase console, Functions, Logs, and search for that code |

To remove an owner, delete their email from `functions/.env` and deploy. Then delete their account under Authentication, so they can't keep reading data.
