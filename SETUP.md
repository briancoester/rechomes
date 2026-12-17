# Setup (reference)

> **Getting live on my.rec.homes? Use `RUNBOOK.md`.** It covers the same ground plus
> staff accounts, invites, notes, and appointments. This file is kept for the per-step detail.

# Setup — from zero to a working portal

About 45 minutes. Nothing here needs a developer; the parts that do come after.

## 1. Supabase project

1. supabase.com → new project. Save the database password.
2. **SQL Editor** → paste `db/schema.sql` → Run.
3. **SQL Editor** → paste `db/02-auth-and-triggers.sql` → Run.
   This creates the `auth.users → profiles` trigger, the REC-0001 file numbering, the write
   policies, and the private `documents` storage bucket.
4. **Project Settings → API** → copy the Project URL, the `anon` key, and the `service_role` key.

## 2. Google sign-in

**Google Cloud Console** (console.cloud.google.com):
1. New project, or use an existing one.
2. **APIs & Services → OAuth consent screen**: External. App name `My.REC.Homes`, support email,
   your domain. Add scopes `email`, `profile`, `openid`. Publish the app (in testing mode only
   accounts you list can sign in).
3. **Credentials → Create credentials → OAuth client ID → Web application.**
   - Authorized JavaScript origins: `https://my.rec.homes` and `http://localhost:3000`
   - Authorized redirect URI: `https://<your-project>.supabase.co/auth/v1/callback`
     ← this is **Supabase's** URL, not yours. Getting this wrong is the #1 setup failure.
4. Copy the client ID and secret.

**Supabase → Authentication → Providers → Google:** enable, paste the client ID and secret, save.

**Supabase → Authentication → URL Configuration:**
- Site URL: `https://my.rec.homes`
- Redirect URLs: `https://my.rec.homes/auth/callback`, `http://localhost:3000/auth/callback`

Email sign-in is on by default — the app uses a magic link, so there are no passwords to store
or reset. Anyone without Gmail uses that path and lands in the same `profiles` table.

## 3. Run it

```bash
npm install
cp .env.example .env.local      # fill in the five values
npm run dev                     # http://localhost:3000
```

Sign in with Google. You should land on `/portal` and find a row in Supabase's `profiles` table
with your name and email, created by the trigger — not by application code.

## 4. Deploy

1. Push to GitHub, import the repo in Vercel.
2. Add the same five environment variables. Set `NEXT_PUBLIC_SITE_URL=https://my.rec.homes`.
3. Vercel → Settings → Domains → add `my.rec.homes`, then create the CNAME it gives you at your
   DNS host. SSL is automatic.

## What works the moment you deploy

- Google or email sign-in, creating a profile row in your database
- All five journeys rendering from `framework/journeys.json` — 99 fields, no hardcoded forms
- **The file is created after intake screen one**, so partial intakes are kept, not lost
- Save and finish later, resuming at the exact screen they stopped on
- File dashboard with next step, stages, tasks, and profile completeness
- Private document vault, folders by journey, signed URLs only
- Message thread with Claude replying under `framework/agents/assistant.md`
- Every action writing to `events`

## What to build next, in order

1. **Admin console** (`/admin`): triage list, file detail, assignment, report publishing, and the
   AI approval queue reading `ai_actions`.
2. **Follow-up agent**: a Vercel Cron route running hourly against `framework/agents/follow_up.md`,
   writing to `ai_actions` as `queued`. Nothing auto-sends until a category has run clean for 60
   days — see `compliance.auto_send_allowlist`.
3. **E-signature** on the buyer agreement and listing agreement, writing `signature_status` back
   onto the document row. That status is what unlocks the touring stage.
4. **SMS and email** via Twilio and Resend, with the TCPA consent record captured at signup.
5. **Zoho worker**: read `events where crm_synced_at is null`, push, stamp the row.
6. **Bright MLS** feed for comps and search. File the application now — it is the longest lead
   item and nothing else waits on it.

## Two things not to change

**Events are append-only and server-written.** There is deliberately no client insert policy on
`events`. An audit trail a browser can forge is not an audit trail.

**Files carry `journey_version`.** A file opened under 1.0.0 keeps rendering 1.0.0 after you ship
1.1.0. The framework can evolve weekly without a single client losing answers mid-intake.
