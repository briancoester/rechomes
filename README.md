# My.REC.Homes — AI-operated client portal

Real Estate Connection's client portal. Buy, sell, rent, list a rental, finance — each as its
own file, each with its own journey, documents, and thread. Operated by Claude end to end;
supervised by licensed humans where the license requires it.

## The one idea

**The framework is constant. The experience evolves.**

| Constant (config, versioned, human-approved) | Evolving (Claude, live) |
|---|---|
| Client database schema | Intake conversation and guidance |
| Intake fields and journeys | Next-step decisions per file |
| Journey stages and gates | Follow-up timing and wording |
| Compliance rules and disclaimers | Admin triage and prioritization |
| Consent and retention | Report narratives (agent signs) |
| | Proposals to change the constants |

Claude proposes changes to the left column. It never applies them. Every version is stored in
`framework_versions` with who approved it and when.

## Repo

Netlify builds from the repository root. Keep the unpacked application source here;
`rec-portal.zip` is a distribution archive, not a build input.

```
app/                   Next.js app — client portal + staff console
components/            Intake engine, thread, documents, appointments, admin panel
lib/                   Supabase clients, framework loader, event writer, auth, email
framework/
  journeys.json        5 journeys: 20 intake fields avg, 7-8 stages, 8 doc folders each
  compliance.json      hard limits, gates, consent, retention, auto-send allowlist
  agents/
    assistant.md       live client thread
    follow_up.md       hourly, decides who needs what today
    triage.md          the broker's work list, every 15 minutes
    report_drafter.md  CMA and rent analysis narrative, for agent signature
    evolution.md       weekly: reads the data, proposes framework diffs
db/
  schema.sql                     Postgres + RLS. events is append-only and is the spine.
  02-auth-and-triggers.sql       auth.users -> profiles, REC-0001 numbering, storage bucket
  03-staff-notes-appointments.sql invites, internal notes, appointments, staff roles
docs/
  architecture.md
RUNBOOK.md             Start here: database, Google sign-in, deploy, staff accounts
```

## Stack

- **Next.js on Vercel** — app + admin at my.rec.homes
- **Supabase** — Postgres, Google auth, private document storage, RLS
- **Anthropic API, server-side only** — every agent above
- **Resend + Twilio** — email and SMS for the follow-up agent
- **Vercel Cron** — hourly follow-up, 15-minute triage, weekly evolution
- **Dropbox Sign or DocuSign** — buyer and listing agreements

## Build order

1. **Auth + database.** Run `db/schema.sql`. Google sign-in. Profile creation with SMS consent
   captured (timestamp, IP, exact wording).
2. **Intake engine.** One renderer driven by `journeys.json`. Field types: text, number, money,
   select, multi, seg, grid, date, state, zip, textarea, with `showIf` and `req`. **The file is
   created after screen one** — this is the single highest-value behavior in the product.
3. **File view.** Next-step card, stages, documents, thread, tasks, readiness, activity.
4. **Events.** Every action writes a row. Nothing updates or deletes one.
5. **Admin console.** Triage list, file detail, assignment, report publishing, AI approval queue,
   framework version history.
6. **Agents.** Assistant first, then follow-up behind the approval queue, then triage, then
   evolution.
7. **Data feeds.** Bright MLS (IDX/VOW via RESO Web API) for comps and search; DPA program data;
   public records for property detail. Until then the agent enters values and the framework
   works unchanged.
8. **Zoho.** A worker reads `events where crm_synced_at is null` and pushes. Lead modules
   pre-conversion, Deals after. Nothing else in the app changes.

## The rule that keeps this safe

Nothing goes out under the brokerage's license without a licensed human in the loop until that
category has run clean in the approval queue for 60 days. See `compliance.auto_send_allowlist`.
An AI that tells a seller what their house is worth, or a renter they'll be approved, is not a
product defect — it is a licensing problem.

## Working prototype

The reference implementation of the client experience is the published artifact. It runs every
journey, the document vault, the thread, readiness, and the net sheet. Use it to settle
questions about behavior and copy before writing production code.
