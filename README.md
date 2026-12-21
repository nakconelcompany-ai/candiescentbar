# Candie Scent Bar

## Perfume launch waitlist setup

The waitlist uses Neon Postgres for private signup storage and the same `/api/*` routes on Vercel and Netlify.

1. In the Neon SQL Editor, run [`database/schema.sql`](./database/schema.sql) once.
2. Add these environment variables to both the Vercel and Netlify project settings:
   - `DATABASE_URL`: the Neon connection string. Keep it private.
   - `ADMIN_PASSWORD`: a new, unique password of at least 16 characters for the admin page.
   - `ADMIN_SESSION_SECRET`: a random secret of at least 32 characters. Use a different value from the admin password.
3. Redeploy both sites so the serverless functions receive the environment variables.
4. Open `/admin.html` on either deployed site, sign in, and set the discount text and number of early signups that qualify. The public signup page is `/waitlist.html`.

The public form collects name, email, phone number, and consent to receive launch updates. Email addresses are unique in the database. The admin page shows signups in registration order, marks the first configured number as eligible, can export the list as CSV, and can permanently delete individual signups. Deleting a signup may move later registrations into early-bird eligibility.

Waitlist settings, signup management, and review moderation are together in `/admin.html`. Its password is checked by the serverless API and must be configured as a deployment environment variable; do not add it to HTML or JavaScript.

For local development, install dependencies with `npm install`, create an untracked `.env` based on [`.env.example`](./.env.example), then use `vercel dev` or `netlify dev`. A static file server alone cannot run the API functions.
