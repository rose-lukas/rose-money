# RoseHome

A mobile-first platform of household apps. The first app, **Money**, is a monthly budget and expense tracker built for a household to share.

## Stack

- **Next.js 16** (App Router, TypeScript, Turbopack)
- **Supabase** (Auth, PostgreSQL with RLS, Storage for receipts & avatars)
- **Tailwind CSS v4** + **shadcn/ui**
- **Recharts** for dashboard & history charts
- **Vercel** (free Hobby tier)

## Features

- Shared monthly budgets with income, fixed expenses, and discretionary spending
- Animated mobile dashboard with greeting, remaining budget, and spending stats
- Add expenses with category, store, who spent, notes, and receipt photo
- Negative expense amounts for returns/refunds
- Expense history with search, category trends, and monthly comparison charts
- Print-ready monthly recap with pie chart and breakdown tables
- Settings: manage categories, user profiles, avatars, and password changes
- Dark/light/system theme toggle
- iOS home screen app with custom icon

## Getting Started

### Prerequisites

- Node.js 22.x
- A Supabase project

### Setup

1. Clone the repo and install dependencies:
   ```bash
   git clone https://github.com/rose-lukas/rose-money.git
   cd rose-money
   npm install
   ```

2. Create `.env.local` with your Supabase credentials:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

3. Run the migrations in `supabase/migrations/` against your Supabase database.

4. Start the dev server:
   ```bash
   npm run dev
   ```

## Deployment

Deployed on Vercel. Push to `main` triggers automatic builds.

After deploying, set your Vercel URL as the **Site URL** and **Redirect URL** in Supabase → Authentication → URL Configuration.

## Vehicle app

**Vehicle** (`/vehicle`) tracks the household car(s): odometer, maintenance log, tire sets and rotations, service-interval status (no reminders), parts, expenses and totals, issues with trouble codes, and a searchable history. Money is CAD, distance is km, dates are Toronto dates.

- Migrations `006`–`011` in `supabase/migrations/` must be run, in order, in the Supabase SQL Editor (Postgres 15+).
- Tests cover the pure core in `src/lib/vehicle`: `npm test` (needs `/opt/homebrew/bin` on `PATH` on macOS Homebrew setups).
- Docs: [User guide](docs/vehicle-user-guide.md) · [Data model](docs/vehicle-data-model.md) · [Project context for AI agents](project-context.md).
- There is no backup or export in the app yet (Phase 2); back up your Supabase data yourself.
