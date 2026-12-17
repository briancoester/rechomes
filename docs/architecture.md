# Architecture

## Request path
Browser -> Next.js (Vercel) -> Supabase (RLS enforced) -> Anthropic API (server only).
No Anthropic key, prompt, or service-role key ever reaches the browser.

## The event spine
Everything writes to `events`. Append only.

    file.opened            profile.step_completed    document.uploaded
    message.sent           report.delivered          stage.changed
    assignment.created     consent.captured          ai.action_taken
    ai.escalated           compliance.flagged        framework.version_activated

That one table is four things at once: the client's activity view, the admin feed, the audit
trail brokerage retention rules require, and the Zoho sync queue. Because every event carries
`crm_synced_at`, connecting the CRM later is a worker, not a rewrite.

## The AI loop
    cron (hourly)  -> follow_up agent  -> ai_actions (queued)
                                       -> auto_sent if category is allowlisted
    cron (15 min)  -> triage agent     -> admin work list
    cron (weekly)  -> evolution agent  -> framework diff proposal -> human approves
                                       -> framework_versions row -> live next request

Files carry `journey_version`, so a file opened under v1.2 keeps rendering under v1.2 even
after v1.3 ships. No client ever loses answers to a config change.

## Approval queue
Every AI-drafted outbound lands in `ai_actions` with its reasoning. Staff approve, edit, or
reject in one click. Approvals and edits are training signal: the edits tell the evolution
agent exactly where the follow-up prompts are wrong. After 60 clean days a category graduates
to auto-send; anything on `always_queued` never graduates.

## Documents
Private bucket. Server issues short-lived signed URLs after `can_see_file()` passes. Signature
requests go out through the e-sign provider and write the status back onto the document row,
which is what satisfies the buyer-agreement gate before the touring stage opens.

## Data feeds (in order of lead time — start the MLS paperwork first)
1. **Bright MLS** IDX/VOW via RESO Web API — comps for CMA and rent analysis, property search.
   Broker participant application, licensing, and display-rule review take weeks.
2. **DPA programs** — state HFA and county program data, refreshed on a schedule, always shown
   with the "terms change without notice" disclaimer.
3. **Public records / parcel data** — beds, baths, sqft, year built to pre-fill seller intake
   from an address alone, which is what makes the one-screen start possible.
4. **Rent comps** — MLS rentals first, third-party later.

Until each lands, the human enters the value and the framework is unchanged. The system was
designed so that the feed replaces an input, not a workflow.

## What stays out of the AI's hands, permanently
Valuation of a specific property. Legal, tax, and contract interpretation. Approval decisions.
Screening criteria review. Anything on compliance.ai_hard_limits. These are license-bearing
judgments and they route to a person, forever, not just during the supervised period.
