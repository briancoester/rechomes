# Getting my.rec.homes live

Four stages. Nothing here needs a developer. Budget about two hours, most of it waiting on DNS.

---

## Stage 1 — Database (20 min)

1. **supabase.com** → New project. Pick the US East region. Save the database password somewhere safe.
2. **SQL Editor** → New query → paste each file and Run, **in this order**:
   - `db/schema.sql`
   - `db/02-auth-and-triggers.sql`
   - `db/03-staff-notes-appointments.sql`
3. **Project Settings → API** → copy three values:
   - Project URL
   - `anon` public key
   - `service_role` key ← secret, server only, never in a browser

---

## Stage 2 — Google sign-in (25 min)

**In Google Cloud Console** (console.cloud.google.com):

1. New project, name it `my-rec-homes`.
2. **APIs & Services → OAuth consent screen** → External.
   App name `My.REC.Homes`, your support email, your domain. Scopes: `email`, `profile`, `openid`.
   **Publish the app** — while it's in Testing, only emails you list can sign in.
3. **Credentials → Create credentials → OAuth client ID → Web application:**
   - Authorized JavaScript origins: `https://my.rec.homes` and `http://localhost:3000`
   - Authorized redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback`

   > That redirect is **Supabase's** URL, not yours. Pasting your own domain here is the single
   > most common reason sign-in fails with `redirect_uri_mismatch`.
4. Copy the client ID and client secret.

**In Supabase:**

- **Authentication → Providers → Google** → enable → paste ID and secret → Save.
- **Authentication → URL Configuration:**
  - Site URL: `https://my.rec.homes`
  - Redirect URLs: `https://my.rec.homes/auth/callback` and `http://localhost:3000/auth/callback`

Email sign-in is already on. The app uses a magic link, so there are no passwords anywhere —
for clients or for staff.

---

## Stage 3 — Deploy (30 min, plus DNS)

```bash
npm install
cp .env.example .env.local      # fill in the values from Stage 1
npm run dev                     # check http://localhost:3000 first
```

Then push the folder to a **private** GitHub repo and pick a host. Either works; the
environment variables are identical.

### These environment variables, on either host

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | your Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the `anon` key |
| `SUPABASE_SERVICE_ROLE_KEY` | the `service_role` key |
| `ANTHROPIC_API_KEY` | from console.anthropic.com |
| `NEXT_PUBLIC_SITE_URL` | `https://my.rec.homes` |
| `RESEND_API_KEY` | from resend.com — see below |
| `EMAIL_FROM` | `Real Estate Connection <team@my.rec.homes>` |

`NEXT_PUBLIC_SITE_URL` is used for links in invite and appointment emails. If it still
says `localhost` in production, those emails will carry dead links. Google and email
sign-in from the home page return to the host where sign-in started.

### Option A — Netlify

1. **app.netlify.com** → Add new project → Import from Git → pick the repo.
2. Netlify detects Next.js and installs its Next.js Runtime on build. `netlify.toml` in this
   repo already sets the build command, publish directory, Node version, and security headers,
   so leave the detected settings alone.
3. **Site configuration → Environment variables** → add the table above.
4. Deploy.
5. **Domain management → Add a domain** → `my.rec.homes`. Netlify gives you a CNAME to add at
   whatever host holds `rec.homes` DNS. SSL is automatic once it resolves.

**What to know about Netlify specifically:** `middleware.ts` runs as a Netlify Edge Function
rather than in the Next.js server. The auth gate works there — it reads and refreshes the
Supabase session cookie the same way — but if sign-in ever loops back to `/` instead of
landing on `/portal`, that middleware is the first place to look, not Supabase. Route
handlers under `app/api/` run as normal serverless functions.

For Deploy Previews, scope `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to
`deploy-preview` and allow the preview host's `/auth/callback` URL in the preview Supabase
project's redirect settings. Use the same preview URL to start and finish signing in.

### Option B — Vercel

1. **vercel.com** → Add New → Project → import the repo. Detects Next.js.
2. Add the same environment variables.
3. Deploy.
4. **Settings → Domains** → add `my.rec.homes` and create the CNAME it gives you.

Vercel is Next.js's own host, so it is the lower-friction path and middleware runs exactly as
it does locally. Netlify's advantage is if you already keep DNS, forms, or other sites there —
one dashboard beats two.

### Either way: email (resend.com, free tier is plenty to start)

Sign up, **Domains → Add Domain** → `my.rec.homes`, add the DKIM and SPF records it gives you
to your DNS, then create an API key. Until you do, invites still get created — the link prints
to the deploy logs instead of being emailed, and you can text it to the client.

## Stage 4 — Make yourself staff (2 min)

Sign in once at `https://my.rec.homes` with your Google account. That creates your profile. Then
in the Supabase **SQL Editor**:

```sql
update profiles set role = 'admin' where email = 'brian@coester.com';
```

Reload the site. You now land on `/admin` instead of the client portal.

**Add your team the same way.** Have each agent sign in once, then:

```sql
update profiles set role = 'agent' where email = 'agent@example.com';
```

Roles: `admin` and `staff` see every file and can invite clients and assign work. `agent` and
`loan_officer` see **only the files they're assigned to** — that's what keeps one agent out of
another's pipeline.

---

## Using it

### Staff sets a client up

`/admin` → **Set up a client** → name, email, phone, and optionally a journey and property
address. We create their account, open the file, seed its tasks, post a first message as you,
and email them a link.

The client clicks the link and they're in — no password, no form, and the address you entered is
already filled in. They can also sign in with Google later using the same email.

### Working a file

`/admin/file/[id]` gives you, in one screen:

- **Message the client** — lands in their thread as you
- **Internal notes** — staff only, RLS keeps clients out of this table entirely
- **Appointments** — schedule it, the client gets an email and confirms in their portal
- **Stage** — moving it posts a plain-language update in their thread
- **Assign** — an agent or loan officer, with an automatic introduction message
- **Add a task** for them
- **Publish a report** — your as-is/as-repaired or rent numbers, recorded against your name

### What the client sees

`/portal` lists their files. Each file shows one next step, their appointments, the thread,
their documents by folder, where they are in the journey, and their tasks. They can leave
mid-intake and come back; the file is created after screen one, so nothing is lost.

The thread has Claude answering immediately under the rules in
`framework/agents/assistant.md` — never a value for their property, never legal or tax advice,
never a promise about approval. Your agent follows up in the same thread.

---

## The admin list ranks itself

`/admin` sorts by what costs money if ignored: unassigned files first, then clients waiting on a
reply, then files that have gone quiet a week. Each row carries its own flags, so a glance tells
you where to spend the morning.

---

## Two things not to change

**Events are append-only and server-written.** There is no client insert policy on `events` on
purpose. An audit trail a browser can forge is not an audit trail, and yours has to satisfy
brokerage record retention.

**Files carry `journey_version`.** A file opened under 1.0.0 keeps rendering 1.0.0 after you
change the framework. You can reword intake next week and nobody loses answers mid-form.

---

## Next, in order

1. **TCPA consent** on the signup and invite-accept screens, writing `sms_consent` with
   timestamp and IP. Do this before you send a single text.
2. **E-signature** on buyer and listing agreements (Dropbox Sign or DocuSign), writing
   `signature_status` back to the document row. That status is what should gate the touring stage.
3. **Follow-up agent** — a Vercel Cron route hourly against `framework/agents/follow_up.md`,
   writing to `ai_actions` as `queued`. Nothing auto-sends until a category has run clean for 60
   days; see `compliance.auto_send_allowlist`.
4. **Google Calendar sync** for appointments — the `google_event_id` column is already there.
5. **Zoho**, when you want it: a worker reading `events where crm_synced_at is null`.
6. **Bright MLS** feed. File the broker participant application now — it's the longest lead item
   and nothing else is blocked waiting on it.
