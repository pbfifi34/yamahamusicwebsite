# ACI Motors &mdash; Yamaha Music Dashboard

Zero-cost static dashboard for the Yamaha Music team at ACI Motors. It runs in
the browser and talks directly to Supabase Free Postgres/Auth. Static files are
hosted on Cloudflare Pages Free.

## Repository layout

- `web/` &mdash; deployable static site (HTML, CSS, ES modules, vendored libraries)
- `supabase/migrations/` &mdash; SQL migrations applied in the Supabase SQL editor
- `scripts/` &mdash; local Python helpers and first-admin bootstrap SQL
- `tests/` &mdash; static and live checks

## Stack

- Interface: plain HTML5/CSS3/JavaScript, no build step
- Database/login: Supabase Free (Postgres, Auth, Row Level Security, RPCs)
- Hosting: Cloudflare Pages Free, output directory `web`
- Spreadsheet import: SheetJS Community Edition, vendored in `web/vendor/`
- Local tooling: Python 3.13, `uv`, pytest, httpx, openpyxl

## Configuration

1. Copy `web/js/config.js` and replace the placeholders with your Supabase
   project URL and publishable key. Never add the secret/service-role key.
2. Apply `supabase/migrations/001_schema.sql` through `004_rls_and_grants.sql`
   in order using the Supabase SQL editor.
3. Create the first account through the public sign-up flow, then run
   `scripts/bootstrap_first_admin.sql` with that account's email address to make
   them an administrator.
4. In Supabase Auth, enable email/password, disable email confirmation, and set
   Site URL/redirect URLs to your Cloudflare Pages address.
5. Push the repository to Git and connect Cloudflare Pages with output directory
   `web`.

## Local development

```bash
uv sync
uv run python -m http.server 8000 --directory web
```

Open `http://localhost:8000`. Live tests require Supabase credentials in
environment variables:

```bash
uv run pytest
```

## Roles

- Employee: own tasks, own KPIs, record sales/purchases, view products.
- Manager: assign tasks, manage KPIs, approve accounts, delete records.
- Admin: manager rights plus role changes.
- Pending: sign-in only, no business data until approved.

## Import

The Products tab import screen accepts the stock file and product list. The stock
file supplies opening stock; the product list supplies MRP. Rows are merged by
uppercased product code. Invalid rows block the atomic import.
