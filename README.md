# Candie Scent Bar

## Deploy and configure the storefront

The site includes a perfume storefront, Paystack-hosted checkout, a standalone booking page, the launch waitlist, and one authenticated admin dashboard. Neon Postgres stores products, shipping configuration, orders, waitlist entries, and waitlist settings.

1. In the Neon SQL Editor for the database used by your host, run the latest [`database/schema.sql`](./database/schema.sql). It is safe to run on an existing setup: it keeps existing waitlist data and creates the shop tables/settings, including product image storage.
2. Set these environment variables for the deployed site in Vercel or Netlify:
   - `DATABASE_URL`: the Neon connection string. Keep it private.
   - `ADMIN_PASSWORD`: a new, unique admin password of at least 16 characters.
   - `ADMIN_SESSION_SECRET`: a private random secret of at least 32 characters.
   - `PAYSTACK_SECRET_KEY`: your Paystack secret key. Start with a test key; store it only as a secret environment variable, never in the code, browser, or admin form.
   - `SITE_URL`: the full canonical HTTPS URL for that deployment, such as `https://your-site.vercel.app`. Set the correct host URL separately in Vercel and Netlify.
3. Redeploy after setting environment variables.
4. Sign in at `/admin`. The SQL setup seeds three clearly marked preview perfumes so the shop has example products; they cannot be purchased until edited. Replace their names, descriptions, prices, sizes, images, and stock counts in **Products**, or add your own. Use **Add multiple products** to prepare and save several listings together, with separate stock counts and photos for each product. Existing products begin with zero stock after the inventory migration, so enter the quantity you actually have before making each product available for purchase. Products automatically display **Sold out** when stock reaches zero. Publish products when ready. Set the store currency and shipping fee/destinations/notes in **Store settings**.
5. The checkout callback is generated from `SITE_URL`. Verify your Paystack merchant account supports the selected currency. Complete test transactions before switching to a live secret key.
6. Customers can browse `/shop` and submit orders for Paystack-hosted checkout. Payment is confirmed against Paystack on return before the order is marked paid. Manage paid order fulfillment in the admin dashboard.

Products accept up to 10 JPEG, PNG, or WebP photos. Photos are resized to a maximum 1600-pixel edge, shown without cropping, and compressed to 1.4 MB or less before being stored in Neon. Uploaded photos use Neon database storage, so account for their size in your database quota. Product stock is decremented after Paystack confirms payment; checkout is blocked when requested quantities exceed available stock.

Keep the Paystack secret and Neon connection string private. To enable payments, the merchant must provide and configure their own Paystack account credentials. Do not paste credentials into chat or commit them.

## Site pages

- `/`: redirects to `/home`, the recreated original-style homepage with the hero, past events, reviews, and booking form.
- `/index`: the current storefront homepage with featured products, events, and reviews.
- `/shop`: searchable product catalog, price sorting, favorites, and a quick shopping-bag preview.
- `/product?id=<product-id>`: full product details, photo gallery, quantity selection, and add-to-bag controls.
- `/cart`: full shopping bag, quantity controls, delivery totals, and secure checkout.
- `/booking`: the event booking request form.
- `/waitlist`: perfume launch signup form.
- `/admin`: products, orders, shipping/currency settings, waitlist, and reviews.
- `/payment-return`: secure checkout return and payment confirmation.

Waitlist signup is no longer linked from the public site. Existing registrations and offer settings remain available in Admin, where staff can manage the offer, export registrations to CSV, and delete individual signups.

For local development, install dependencies with `npm install`, create an untracked `.env` based on [`.env.example`](./.env.example), then use `vercel dev` or `netlify dev`. A static file server alone cannot run the API functions.
