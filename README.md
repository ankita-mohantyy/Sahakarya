# Sahakarya

Neighbourhood item sharing, built with Next.js, TypeScript, Tailwind CSS, and Supabase.

## Running locally

1. Install Node.js 20 or newer and create a Supabase project.
2. In the Supabase dashboard, open **Project Settings > API** and copy the project URL, anon/public key, and service-role key into the root `.env.local` file. Add the Razorpay test keys if you use payment flows; Phase 1 does not call Razorpay.
3. In **SQL Editor**, run `supabase/migrations/001_init.sql`, then `supabase/migrations/002_public_read.sql`, then `supabase/seed.sql`.
4. From the repository root, run `npm install`, `npm run dev`, then open `http://localhost:3000`.
5. In **Authentication > Providers**, enable Email. Configure email confirmation according to the test setup; when enabled, confirm the signup email before logging in.

### Supabase setup and admin access

- Create a Supabase project and select the region appropriate for the team.
- Run the migration and seed scripts in the order above. The migrations create the schema, policies, triggers, and both storage buckets.
- Under **Storage**, confirm `listing-photos` is public and `condition-photos` is private.
- Public listing consumers should use `/api/items` and `/api/items/<id>`, which return active listings without the owner's ID. RLS permits public reads only for active items and their public photos, areas, categories, and date-only availability. Lender details come from the limited `public.public_profiles` view; the `public.users` table remains private.
- Sign up through `/signup` after the seed completes. To grant that account admin access, run this in the SQL Editor using the account's exact email:

  ```sql
  update public.users
  set is_admin = true
  where email = 'admin@example.com';
  ```

- Do not expose `SUPABASE_SERVICE_ROLE_KEY` to client code or commit `.env.local`.

### Database scripts

Run `supabase/migrations/001_init.sql`, `supabase/migrations/002_public_read.sql`, then `supabase/seed.sql`. Suggested category prices and all monetary values are integer paise. Seeded impact assumptions are estimates/placeholders; category assumptions are clearly marked and must be researched before being presented as factual.

### Local commands

- `npm run dev` - local development server
- `npm run typecheck` - TypeScript validation
- `npm run build` - production build

