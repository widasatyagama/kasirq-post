# Authentication and API Security Setup

KasirQ uses Supabase Auth for owner login. All application pages and API routes (except login/logout) are protected by `src/middleware.ts`.

## Required server environment

Set these variables in the deployment environment (and local `.env.local` for development):

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase publishable/anon key. This key is public by design and is not an authorization secret.
- `KASIRQ_OWNER_EMAIL`: exact email address of the one owner account permitted to sign in.
- `DATABASE_URL`: Prisma PostgreSQL connection string. Keep it server-only; never prefix it with `NEXT_PUBLIC_`.

Do not add a service-role key to client-side variables. The app does not require a service-role key for this password-login flow.

## Supabase Auth setup

1. In Supabase Dashboard, create/invite the owner account under Authentication > Users. Do not enable public self-registration for this single-owner POS.
2. Verify that the account email exactly matches `KASIRQ_OWNER_EMAIL`.
3. Set the environment variables above in the actual hosting project, then redeploy.
4. Visit `/login` and sign in with the owner account.
5. Confirm that an unauthenticated request to `/api/products` returns HTTP 401 and a signed-in owner can load the products page.

The access and refresh tokens are stored in HttpOnly, Secure-on-HTTPS, SameSite=Strict cookies. The middleware verifies the access token with Supabase Auth, refreshes an expired session when possible, checks the owner email, and rejects cross-origin state-changing API requests.

If `KASIRQ_OWNER_EMAIL` or Supabase configuration is absent, protected pages and APIs fail closed. There is no fallback public access.

## Database/RLS warning

The Supabase security advisor currently reports RLS disabled on the six legacy public tables:
- `tw_products`
- `tw_sales_history`
- `tw_customers`
- `tw_suppliers`
- `tw_debts`
- `tw_finances`

The Prisma connection was verified as database role `postgres` with `rolbypassrls = true`, so server-side Prisma queries can continue when RLS is enabled. The browser-side direct Supabase table access has been removed from the app pages. The additive migration enables RLS on the new `tw_categories`, `tw_stock_movements`, `tw_purchases`, and `tw_purchase_items` tables without public policies; the verified Prisma role can access them server-side. However, enabling RLS is a database security change and is intentionally not applied automatically in this branch. Review and approve this SQL before applying it:

```sql
ALTER TABLE public.tw_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tw_sales_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tw_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tw_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tw_debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tw_finances ENABLE ROW LEVEL SECURITY;
```

No policies should be added for `anon` or general `authenticated` access unless a deliberate multi-user access model is designed. Prisma's server connection uses the verified bypass-RLS database role; do not expose that connection string to the browser.

## Deployment status

The Vercel project/environment is not currently available to this workflow, so environment variables cannot be configured or the login flow tested against a deployed domain from here. No production migration, RLS change, or deployment has been performed.
