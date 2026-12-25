# Padma & Pearl – Ajrakh Fashion E-commerce

Full-stack store: React + TypeScript storefront, Node/Express API, PostgreSQL, Razorpay payments, admin dashboard.
In production the API serves the built storefront, so there is **one deployable**.

## Quick start (local)

Requirements: Node 20+, PostgreSQL 14+.

```bash
cp .env.example .env          # then edit: DATABASE_URL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
createdb padma_pearl
npm install
npm run db:migrate            # creates tables
npm run db:seed               # settings, categories, SAMPLE products, first admin account
npm run dev:server            # API on :4000
npm run dev:client            # storefront on :5173 (proxies /api to :4000)
```

Sign in at `/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD` – admins are sent to `/admin`. **Change the password immediately** (Account → Profile).

## Launch checklist for real sales

1. In `.env` set `SEED_SAMPLES=false` **before the first `npm run db:seed`** so no demo products are created (if you already seeded, delete the "Sample" products in Admin → Products).
2. Four real garments (red embroidered shirt, peach waistcoat set, ivory palm & flamingo jacket, rust wrap top) are pre-loaded as **inactive drafts** with their photos. In Admin → Products open each, set price, sizes, stock, fabric and care, add more photos, then tick **Active**. The system will not activate a product priced at ₹0. Fabric and care are left blank on purpose – only state what you know.
3. Set your own admin email/password in `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, in quotes if it has `#` or spaces) and run `npm run db:seed` once.
4. Homepage artwork (hero banners, collection cards, story image, founder portrait, Instagram tiles) is still generated placeholder art. Replace it in Admin → Homepage Banners / Collections / Brand & Content, and fill in the founder name and story.
5. Store policy: in-stock items dispatch within **24 hours**; **free returns within 7 days**. Both are editable in Admin → Shipping & Payments and the wording is under Brand & Content → Policies (it assumes unworn items with tags and that you pay return shipping – adjust to what you actually offer). Custom/made-to-order items are excluded from returns.
6. Go through "Going live" below, switch Razorpay to **live keys**, and place a small real test order and refund before announcing.

## Going live

1. **Database & hosting** – any Node host with Postgres (Render, Railway, Fly, a VPS). Build: `npm install && npm run build`. Start: `npm run db:migrate && npm start`. Set `NODE_ENV=production`, `CLIENT_URL=https://your-domain`, a 32+ char `JWT_SECRET` (`openssl rand -hex 48`), and `DATABASE_URL`. Point your domain at the host and enable HTTPS (cookies are `secure` in production).
2. **Razorpay** – add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (test keys first). Keys exist only on the server; the browser receives just the public key id. In the Razorpay dashboard add a webhook to `https://your-domain/api/webhooks/razorpay` with events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`. Payment methods shown (UPI, cards, netbanking, wallets) are whatever your merchant account has enabled. Payments are verified server-side (HMAC signature) and by webhook; unpaid orders release stock after 30 minutes.
3. **Cash on Delivery** – Admin → Shipping & Payments (off by default; optional fee and max order value).
4. **Shipping** – flat rate, free-shipping threshold and delivery estimate are editable in the admin. Enter courier/tracking on each order (customers are emailed), or set `SHIPROCKET_EMAIL/PASSWORD` to enable the "Send to Shiprocket" button.
5. **Email** – set `SMTP_*` (e.g. Brevo, SES, Gmail app password). Without it, emails are only logged to the server console.
6. **Images** – default is local disk (`server/uploads`), which many hosts wipe on redeploy. For production set `IMAGE_STORAGE=cloudinary` and the `CLOUDINARY_*` values.
7. Submit `https://your-domain/sitemap.xml` to Google Search Console.

## What's included

Storefront: home (hero, collections, best sellers, Ajrakh story, philosophy, founder, Instagram, newsletter), shop with search/category/price/stock filters and sorting, product pages (gallery, sizes, colours, fabric, care, stock, quantity, Add to Cart, Buy Now, SEO + structured data), bag drawer and page, guest or account checkout, saved addresses, wishlist, order confirmation, order history, order tracking by order number + email, custom-design enquiry form, contact form, About/Founder/Heritage/Collections and policy pages.

Admin (`/admin`, role-protected on every API call): dashboard, products (CRUD, photo upload/reorder, price/discount, sizes/colours, stock, active toggle), orders (status, cancellation, shipping details, refunds via Razorpay or recorded manually), customers and their order history, sales reports with CSV export, homepage banners, collections, offers/promo codes, brand & content editing, shipping & payment settings, inbox and newsletter list.

Security: bcrypt passwords, httpOnly cookie sessions, zod validation on every input, server-side pricing and stock checks (client prices are never trusted), rate limiting, helmet CSP, parameterised SQL, image content sniffing on upload.

## Tests

`node scripts/api-smoke.mjs` runs 48 end-to-end API checks against a running server (set `RAZORPAY_KEY_SECRET` in the environment to include payment-signature tests). It temporarily changes COD settings and restores them.

## Not yet verified / your to-do list

- A live Razorpay payment and webhook, Shiprocket calls, SMTP delivery and Cloudinary uploads were **not** exercised (no credentials in the build environment). Signature verification logic is tested; test with Razorpay test keys before launch.
- Policy text (shipping, returns, privacy, terms) is a starter template – have it reviewed for GST, consumer-protection and data-privacy obligations. Prices are treated as tax-inclusive; no GST invoicing is generated.
- Sessions are 7-day cookies with no password-reset email flow yet; admin can't reset a customer's password from the UI.
